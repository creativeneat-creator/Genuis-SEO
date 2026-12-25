import nodemailer, { type Transporter } from 'nodemailer';
import type { Lang } from '../shared/types.js';
import type { OtpPurpose } from './otpAuthService.js';

export interface EmailProviderStatus {
  configured: boolean;
  provider: 'resend' | 'brevo' | 'smtp' | 'none';
  fromAddress: string;
}

let cachedSmtp: { key: string; transporter: Transporter } | null = null;

export function getEmailProviderStatus(): EmailProviderStatus {
  const resendKey = String(process.env.RESEND_API_KEY || '').trim();
  const brevoKey = String(process.env.BREVO_API_KEY || '').trim();
  const smtpHost = String(process.env.SMTP_HOST || '').trim();
  const smtpUser = String(process.env.SMTP_USER || '').trim();
  const smtpPass = String(process.env.SMTP_PASS || '').trim();
  const defaultFrom = String(process.env.SMTP_FROM || smtpUser || 'no-reply@genuis-seo.com').trim();

  if (resendKey) {
    return { configured: true, provider: 'resend', fromAddress: defaultFrom };
  }
  if (brevoKey) {
    return { configured: true, provider: 'brevo', fromAddress: defaultFrom };
  }
  if (smtpHost && smtpUser && smtpPass) {
    return { configured: true, provider: 'smtp', fromAddress: defaultFrom };
  }
  return { configured: false, provider: 'none', fromAddress: defaultFrom };
}

function buildOtpEmailContent(params: {
  code: string;
  purpose: OtpPurpose;
  lang: Lang;
  brandName: string;
  expiresMinutes: number;
}): { subject: string; html: string; text: string } {
  const isFr = params.lang === 'fr';
  const purposeLabel =
    params.purpose === 'signup'
      ? isFr
        ? 'Confirmez votre inscription'
        : 'Confirm your registration'
      : params.purpose === 'password_reset'
        ? isFr
          ? 'Réinitialisation de votre mot de passe'
          : 'Reset your password'
        : isFr
          ? 'Vérification de connexion sécurisée'
          : 'Secure sign-in verification';

  const subject = isFr
    ? `[${params.brandName}] Code de vérification : ${params.code}`
    : `[${params.brandName}] Verification code: ${params.code}`;

  const text = isFr
    ? `${purposeLabel}\n\nVotre code à usage unique à 6 chiffres : ${params.code}\n\nCe code expire dans ${params.expiresMinutes} minutes et est strictement personnel. Ne le partagez jamais.`
    : `${purposeLabel}\n\nYour 6-digit one-time verification code: ${params.code}\n\nThis code expires in ${params.expiresMinutes} minutes. Never share it with anyone.`;

  const escapedBrand = params.brandName.replace(/[<>&"']/g, '');
  const html = `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="padding:28px 28px 18px;border-bottom:1px solid #f1f5f9;">
        <p style="margin:0;font-size:13px;font-weight:700;color:#0d9488;letter-spacing:0.04em;text-transform:uppercase;">${escapedBrand}</p>
        <h1 style="margin:8px 0 0;font-size:20px;line-height:1.3;color:#0f172a;">${purposeLabel}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;">
        <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#475569;">
          ${isFr
            ? 'Saisissez ce code de sécurité à 6 chiffres pour valider votre demande. Il expirera automatiquement dans quelques minutes.'
            : 'Enter this 6-digit security code to verify your request. It will expire automatically in a few minutes.'}
        </p>
        <div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:12px;padding:18px;text-align:center;margin:0 0 20px;">
          <span style="font-family:'JetBrains Mono',ui-monospace,monospace;font-size:32px;font-weight:700;letter-spacing:10px;color:#0f172a;">${params.code}</span>
        </div>
        <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">
          ${isFr
            ? `Validité : ${params.expiresMinutes} minutes · Usage unique · Si vous n’êtes pas à l’origine de cette action, ignorez cet e-mail.`
            : `Valid for ${params.expiresMinutes} minutes · Single-use · If you did not request this, safely ignore this message.`}
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}

export function isOtpSandboxAllowed(): boolean {
  return process.env.NODE_ENV !== 'production' && String(process.env.ALLOW_OTP_SANDBOX || '').toLowerCase() !== 'false';
}

export async function sendOtpEmail(params: {
  to: string;
  code: string;
  purpose: OtpPurpose;
  lang?: Lang;
  brandName?: string;
  expiresMinutes?: number;
}): Promise<{ ok: true; provider: string; sandboxCode?: string } | { ok: false; error: string }> {
  const status = getEmailProviderStatus();
  if (!status.configured) {
    if (!isOtpSandboxAllowed()) {
      return { ok: false, error: 'email_provider_not_configured' };
    }
    // Non-production preview mode only: lets testers complete the 6-digit OTP flow without SMTP/Resend
    console.log(
      `[GENIUS SEO OTP PREVIEW] Verification code for ${params.to} (${params.purpose}, expires in ${params.expiresMinutes || 5} min)`
    );
    return { ok: true, provider: 'sandbox_simulation', sandboxCode: params.code };
  }

  const content = buildOtpEmailContent({
    code: params.code,
    purpose: params.purpose,
    lang: params.lang || 'fr',
    brandName: params.brandName || 'Genuis SEO',
    expiresMinutes: params.expiresMinutes || 5,
  });

  if (status.provider === 'resend') {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: status.fromAddress,
        to: [params.to],
        subject: content.subject,
        html: content.html,
        text: content.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => 'resend_error');
      return { ok: false, error: `email_delivery_failed:${res.status}:${errText.slice(0, 120)}` };
    }
    return { ok: true, provider: 'resend' };
  }

  if (status.provider === 'brevo') {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': String(process.env.BREVO_API_KEY || ''),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: params.brandName || 'Genuis SEO', email: status.fromAddress.replace(/^.*<([^>]+)>$/, '$1') },
        to: [{ email: params.to }],
        subject: content.subject,
        htmlContent: content.html,
        textContent: content.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => 'brevo_error');
      return { ok: false, error: `email_delivery_failed:${res.status}:${errText.slice(0, 120)}` };
    }
    return { ok: true, provider: 'brevo' };
  }

  // Standard SMTP via pooled Nodemailer transporter
  const host = String(process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').trim();
  const cacheKey = `${host}:${port}:${secure}:${user}`;
  if (!cachedSmtp || cachedSmtp.key !== cacheKey) {
    cachedSmtp = {
      key: cacheKey,
      transporter: nodemailer.createTransport({
        pool: true,
        maxConnections: 3,
        host,
        port,
        secure,
        auth: { user, pass },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
      }),
    };
  }

  try {
    await cachedSmtp.transporter.sendMail({
      from: status.fromAddress,
      to: params.to,
      subject: content.subject,
      text: content.text,
      html: content.html,
    });
    return { ok: true, provider: 'smtp' };
  } catch (err) {
    return {
      ok: false,
      error: `smtp_send_failed:${err instanceof Error ? err.message.slice(0, 120) : 'unknown'}`,
    };
  }
}
