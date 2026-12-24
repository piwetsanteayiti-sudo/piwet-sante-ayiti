import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { MFA_REQUIRED_MESSAGE } from '../../auth/roles.guard.js';
import type { AdminContext } from '../../common/request-context.js';
import { SUPABASE_CLIENT } from '../../database/supabase.provider.js';
import { AuditService } from '../audit/audit.service.js';
import { PRIVATE_SCHEMA } from './admin.constants.js';

/** Nombre de codes de secours par génération. */
export const RECOVERY_CODE_COUNT = 10;
/**
 * Alphabet des codes : 31 symboles, sans 0/O ni 1/I/L ambigus à la lecture.
 * 16 symboles tirés avec randomInt (sans biais) : environ 79 bits par code,
 * hors de portée d'une recherche exhaustive, même sur l'empreinte SHA-256.
 */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 16;

const INVALID_CODE = 'Code de secours invalide ou déjà utilisé';
const NO_TOTP = "Activez d'abord la double authentification";
const UNKNOWN_FACTOR = 'Clé de double authentification introuvable';

export interface MfaStatus {
  totp: { enabled: boolean; enrolledAt: string | null };
  recoveryCodes: { remaining: number; generatedAt: string | null };
}

interface TotpFactor {
  id: string;
  status: string;
  createdAt: string;
}

/**
 * Double authentification du compte connecté (page « Mon compte ») :
 * état, codes de secours (générés ici, stockés hachés dans
 * private.mfa_recovery_codes, 0017), utilisation d'un code et régénération
 * de la clé TOTP. Les facteurs sont lus et retirés avec l'API
 * d'administration de Supabase Auth (clé service_role, côté serveur).
 * Chaque action est inscrite au journal d'audit, sans code ni secret.
 */
@Injectable()
export class AdminMfaService {
  private readonly logger = new Logger(AdminMfaService.name);

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly audit: AuditService,
  ) {}

  async status(admin: AdminContext): Promise<MfaStatus> {
    const verified = (await this.totpFactors(admin.userId)).filter((f) => f.status === 'verified');
    const { data, error } = await this.codes()
      .select('created_at')
      .eq('profile_id', admin.profileId)
      .is('used_at', null)
      .order('created_at', { ascending: false });
    if (error) throw this.failure('Lecture des codes de secours impossible');
    const rows = (data ?? []) as { created_at: string }[];
    return {
      totp: {
        enabled: verified.length > 0,
        enrolledAt: verified.map((f) => f.createdAt).sort((x, y) => x.localeCompare(y)).at(-1) ?? null,
      },
      recoveryCodes: { remaining: rows.length, generatedAt: rows[0]?.created_at ?? null },
    };
  }

  /**
   * Nouveau lot de codes : renvoyé en clair UNE seule fois. Le lot précédent
   * est supprimé seulement après l'insertion du nouveau.
   */
  async generate(admin: AdminContext): Promise<{ codes: string[]; generatedAt: string }> {
    assertAal2(admin);
    const factors = await this.totpFactors(admin.userId);
    if (!factors.some((f) => f.status === 'verified')) throw new ConflictException(NO_TOTP);

    const batchId = randomUUID();
    const generatedAt = new Date().toISOString();
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, newRecoveryCode);
    const { error } = await this.codes().insert(
      codes.map((code) => ({
        profile_id: admin.profileId,
        batch_id: batchId,
        code_hash: hashRecoveryCode(code),
        created_at: generatedAt,
      })),
    );
    if (error) throw this.failure('Enregistrement des codes de secours impossible');

    const { error: deleteError } = await this.codes()
      .delete()
      .eq('profile_id', admin.profileId)
      .neq('batch_id', batchId);
    if (deleteError) throw this.failure('Suppression des anciens codes de secours impossible');

    await this.audit.record(admin, 'mfa.recovery_codes.generate', 'admin_profiles', admin.profileId, {
      count: codes.length,
    });
    return { codes: codes.map(formatRecoveryCode), generatedAt };
  }

  /**
   * Téléphone perdu : un code valide est consommé (une seule fois, mise à
   * jour conditionnelle) et les facteurs TOTP du compte sont retirés. La
   * session reste en aal1 ; le compte doit activer une nouvelle clé.
   */
  async recover(admin: AdminContext, rawCode: string): Promise<{ remaining: number }> {
    const usedAt = new Date().toISOString();
    const { data, error } = await this.codes()
      .update({ used_at: usedAt })
      .eq('profile_id', admin.profileId)
      .eq('code_hash', hashRecoveryCode(rawCode))
      .is('used_at', null)
      .select('id');
    if (error) throw this.failure('Vérification du code de secours impossible');
    const consumed = (data ?? []) as { id: string }[];
    if (consumed.length === 0) throw new BadRequestException(INVALID_CODE);

    try {
      for (const factor of await this.totpFactors(admin.userId)) await this.deleteFactor(admin.userId, factor.id);
    } catch (failure) {
      // Le code reste utilisable : la personne n'a rien obtenu en échange.
      await this.codes().update({ used_at: null }).eq('id', consumed[0].id);
      throw failure;
    }

    const remaining = (await this.status(admin)).recoveryCodes.remaining;
    await this.audit.record(admin, 'mfa.recovery_code.use', 'admin_profiles', admin.profileId, { count: remaining });
    return { remaining };
  }

  /**
   * Régénération de la clé TOTP : le navigateur a activé et vérifié un
   * nouveau facteur (session aal2) ; les autres facteurs TOTP sont retirés.
   */
  async rotateTotp(admin: AdminContext, keepFactorId: string): Promise<MfaStatus> {
    assertAal2(admin);
    const factors = await this.totpFactors(admin.userId);
    const keep = factors.find((f) => f.id === keepFactorId && f.status === 'verified');
    if (!keep) throw new BadRequestException(UNKNOWN_FACTOR);
    const others = factors.filter((f) => f.id !== keep.id);
    for (const factor of others) await this.deleteFactor(admin.userId, factor.id);

    await this.audit.record(admin, 'mfa.totp.rotate', 'admin_profiles', admin.profileId, { count: others.length });
    return this.status(admin);
  }

  private codes() {
    return this.supabase.schema(PRIVATE_SCHEMA).from('mfa_recovery_codes');
  }

  private async totpFactors(userId: string): Promise<TotpFactor[]> {
    const { data, error } = await this.supabase.auth.admin.mfa.listFactors({ userId });
    if (error) throw this.failure('Lecture des facteurs de double authentification impossible');
    return (data?.factors ?? [])
      .filter((f) => f.factor_type === 'totp')
      .map((f) => ({ id: f.id, status: f.status, createdAt: f.created_at }));
  }

  private async deleteFactor(userId: string, id: string): Promise<void> {
    const { error } = await this.supabase.auth.admin.mfa.deleteFactor({ userId, id });
    if (error) throw this.failure('Retrait du facteur de double authentification impossible');
  }

  /** Erreur 500 générique ; le détail ne part ni au client ni dans les journaux. */
  private failure(message: string): Error {
    this.logger.error(message);
    return new Error(message);
  }
}

/** Les actions qui modifient la double authentification exigent une session aal2. */
function assertAal2(admin: AdminContext): void {
  if (admin.aal !== 'aal2') throw new ForbiddenException(MFA_REQUIRED_MESSAGE);
}

export function newRecoveryCode(): string {
  return Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}

/** « ABCD-EFGH-JKMN-PQRS » : lisible, recopiable. */
export function formatRecoveryCode(code: string): string {
  return code.match(/.{4}/g)!.join('-');
}

/** Empreinte SHA-256 du code normalisé (casse, tirets et espaces ignorés). */
export function hashRecoveryCode(raw: string): string {
  const normalized = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return createHash('sha256').update(normalized).digest('hex');
}
