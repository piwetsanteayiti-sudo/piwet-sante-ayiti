import { Transform } from 'class-transformer';
import { IsString, IsUUID, Matches, MaxLength } from 'class-validator';

/**
 * POST /admin/me/mfa/recovery : un code de secours (16 caractères, tirets ou
 * espaces facultatifs entre les groupes de 4). La casse est ignorée.
 */
export class RecoveryCodeDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(19)
  @Matches(/^[A-Za-z0-9]{4}(?:[- ]?[A-Za-z0-9]{4}){3}$/, { message: 'Code de secours invalide' })
  code!: string;
}

/**
 * POST /admin/me/mfa/totp/rotate : facteur TOTP à conserver, celui que le
 * navigateur vient d'activer et de vérifier avec un code de la nouvelle clé.
 */
export class RotateTotpDto {
  @IsUUID()
  factorId!: string;
}
