import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { InMemoryMailTransport, MailModule } from '@nestjs/mail';
import { Test } from '@nestjs/testing';
import { hashToken, newToken } from '../newsletter-tokens.js';
import { TOKEN_PATTERN } from '../newsletter.config.js';
import { confirmationMail } from './confirmation-mail.js';
import { DisabledMailTransport } from './disabled.transport.js';
import { NewsletterMailer } from './newsletter-mailer.service.js';

async function setup(transport: InMemoryMailTransport | DisabledMailTransport) {
  const moduleRef = await Test.createTestingModule({
    imports: [MailModule.forRoot({ transport, from: 'PIWÈT SANTE AYITI <infolettre@exemple.org>', retry: false })],
    providers: [NewsletterMailer, { provide: ConfigService, useValue: new ConfigService({ CORS_ORIGINS: 'https://piwet.org,https://www.piwet.org' }) }],
  }).compile();
  return moduleRef.get(NewsletterMailer);
}

describe('jetons de l’infolettre', () => {
  it('jeton aléatoire base64url de 43 caractères, empreinte SHA-256 hexadécimale', () => {
    const a = newToken();
    expect(a).toMatch(TOKEN_PATTERN);
    expect(newToken()).not.toBe(a);
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('NewsletterMailer', () => {
  it('envoie la confirmation dans la langue de l’inscription, jetons dans le fragment des liens', async () => {
    const transport = new InMemoryMailTransport();
    const mailer = await setup(transport);
    const ok = await mailer.sendConfirmation('marie@exemple.org', 'ht', { confirm: 'C'.repeat(43), unsubscribe: 'U'.repeat(43) });
    expect(ok).toBe(true);
    const mail = transport.assertSent({ to: 'marie@exemple.org' });
    expect(mail.subject).toBe('Konfime enskripsyon ou nan bilten PIWÈT SANTE AYITI');
    expect(mail.locale).toBe('ht');
    expect(mail.from.address).toBe('infolettre@exemple.org');
    expect(mail.link('confirmation').href).toBe(`https://piwet.org/ht/infolettre/confirmation#jeton=${'C'.repeat(43)}`);
    expect(mail.link('desabonnement').href).toBe(`https://piwet.org/ht/infolettre/desabonnement#jeton=${'U'.repeat(43)}`);
    expect(mail.text).toContain('48');
  });

  it('échec d’envoi : false, sans lever d’erreur', async () => {
    const transport = new InMemoryMailTransport();
    transport.failNext(new Error('SMTP indisponible'));
    const mailer = await setup(transport);
    await expect(mailer.sendConfirmation('marie@exemple.org', 'fr', { confirm: 'C'.repeat(43), unsubscribe: 'U'.repeat(43) })).resolves.toBe(false);
  });

  it('infolettre désactivée : aucun envoi possible', async () => {
    const mailer = await setup(new DisabledMailTransport());
    await expect(mailer.sendConfirmation('marie@exemple.org', 'fr', { confirm: 'C'.repeat(43), unsubscribe: 'U'.repeat(43) })).resolves.toBe(false);
  });
});

describe('confirmationMail', () => {
  const links = { confirm: 'https://piwet.org/fr/infolettre/confirmation#jeton=abc', unsubscribe: 'https://piwet.org/fr/infolettre/desabonnement#jeton=def' };

  it.each(['ht', 'fr', 'es', 'en'] as const)('texte et HTML complets en %s', (locale) => {
    const mail = confirmationMail('a@b.org', locale, links);
    expect(mail.subject).toContain('PIWÈT SANTE AYITI');
    expect(String(mail.html)).toContain(`lang="${locale}"`);
    expect(String(mail.html)).toContain('href="https://piwet.org/fr/infolettre/confirmation#jeton=abc"');
    expect(mail.text).toContain(links.unsubscribe);
  });

  it('échappe toute valeur insérée dans le HTML', () => {
    const mail = confirmationMail('a@b.org', 'fr', { confirm: 'https://x.org/"><script>alert(1)</script>', unsubscribe: links.unsubscribe });
    expect(String(mail.html)).not.toContain('<script>');
    expect(String(mail.html)).toContain('&lt;script&gt;');
  });
});
