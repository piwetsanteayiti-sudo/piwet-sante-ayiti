import { html, type MailSendOptions } from '@nestjs/mail';
import type { Locale } from '../../../common/locale.js';
import { CONFIRM_LINK_HOURS } from '../newsletter.config.js';

interface ConfirmationTexts {
  subject: string;
  intro: string;
  button: string;
  expiry: string;
  ignore: string;
  unsubscribe: string;
}

/**
 * Textes de l'e-mail de confirmation. FR : texte de référence ; HT, ES et
 * EN : propositions de l'équipe, à relire par des locuteurs natifs
 * (docs/04-design-ux-ui/traductions-a-fournir.md).
 */
const TEXTS: Record<Locale, ConfirmationTexts> = {
  fr: {
    subject: 'Confirmez votre inscription à l’infolettre de PIWÈT SANTE AYITI',
    intro: 'Merci de votre intérêt. Pour recevoir notre infolettre, confirmez votre inscription :',
    button: 'Confirmer mon inscription',
    expiry: `Ce lien est valable ${CONFIRM_LINK_HOURS} heures.`,
    ignore: 'Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : vous ne serez pas inscrit.',
    unsubscribe: 'Vous pouvez aussi refuser tout envoi à cette adresse :',
  },
  ht: {
    subject: 'Konfime enskripsyon ou nan bilten PIWÈT SANTE AYITI',
    intro: 'Mèsi pou enterè ou. Pou w resevwa bilten nou an, konfime enskripsyon ou :',
    button: 'Konfime enskripsyon mwen',
    expiry: `Lyen sa a valab pandan ${CONFIRM_LINK_HOURS} èdtan.`,
    ignore: 'Si se pa ou ki te fè demann sa a, pa okipe mesaj sa a : ou p ap enskri.',
    unsubscribe: 'Ou kapab refize tout mesaj nan adrès sa a tou :',
  },
  es: {
    subject: 'Confirme su suscripción al boletín de PIWÈT SANTE AYITI',
    intro: 'Gracias por su interés. Para recibir nuestro boletín, confirme su suscripción:',
    button: 'Confirmar mi suscripción',
    expiry: `Este enlace es válido durante ${CONFIRM_LINK_HOURS} horas.`,
    ignore: 'Si usted no hizo esta solicitud, ignore este mensaje: no quedará suscrito.',
    unsubscribe: 'También puede rechazar todo envío a esta dirección:',
  },
  en: {
    subject: 'Confirm your subscription to the PIWÈT SANTE AYITI newsletter',
    intro: 'Thank you for your interest. To receive our newsletter, please confirm your subscription:',
    button: 'Confirm my subscription',
    expiry: `This link is valid for ${CONFIRM_LINK_HOURS} hours.`,
    ignore: 'If you did not make this request, please ignore this message: you will not be subscribed.',
    unsubscribe: 'You can also refuse any mail to this address:',
  },
};

/**
 * E-mail de confirmation (double confirmation, M8) : HTML construit avec le
 * gabarit `html` de @nestjs/mail, qui échappe toute valeur insérée ; texte
 * brut équivalent. Les liens sont construits par l'API (adresse du site et
 * jeton base64url) : aucune donnée saisie par le visiteur n'y figure.
 */
export function confirmationMail(
  to: string,
  locale: Locale,
  links: { confirm: string; unsubscribe: string },
): MailSendOptions {
  const t = TEXTS[locale];
  return {
    to,
    locale,
    subject: t.subject,
    html: html`<!doctype html>
<html lang="${locale}">
  <body style="margin:0;padding:24px;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
    <table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border-top:4px solid #087a3e;border-radius:8px">
      <tr><td style="padding:24px">
        <p style="margin:0 0 4px;font-size:20px;font-weight:bold;color:#055a2d">PIWÈT SANTE AYITI</p>
        <p style="margin:16px 0">${t.intro}</p>
        <p style="margin:24px 0">
          <a href="${links.confirm}" style="display:inline-block;padding:12px 20px;background:#087a3e;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold">${t.button}</a>
        </p>
        <p style="margin:0 0 16px;font-size:14px">${t.expiry}</p>
        <p style="margin:0 0 16px;font-size:14px">${t.ignore}</p>
        <p style="margin:0;font-size:13px;color:#4b5563">${t.unsubscribe} <a href="${links.unsubscribe}" style="color:#055a2d">${links.unsubscribe}</a></p>
      </td></tr>
    </table>
  </body>
</html>`,
    text: [
      'PIWÈT SANTE AYITI',
      '',
      t.intro,
      links.confirm,
      '',
      t.expiry,
      t.ignore,
      '',
      t.unsubscribe,
      links.unsubscribe,
    ].join('\n'),
  };
}
