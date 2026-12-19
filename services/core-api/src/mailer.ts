import nodemailer from 'nodemailer';
import type { AppConfig } from './config.js';

export type OtpEmailPurpose = 'signup_verify' | 'password_reset' | 'vendor_verify';

export interface OtpDeliveryResult {
  channel: 'smtp' | 'preview_fallback';
  previewOtp?: string;
}

function buildEmailCopy(purpose: OtpEmailPurpose, displayName: string, otp: string, ttlMinutes: number) {
  const safeName = displayName.trim() || 'there';
  if (purpose === 'password_reset') {
    return {
      subject: `${otp} is your Bell2Bite password reset code`,
      headline: 'Reset your password',
      lead: `Hi ${safeName}, enter this 6-digit code to set a new Bell2Bite password. It stays valid for ${ttlMinutes} minutes.`,
    };
  }
  if (purpose === 'vendor_verify') {
    return {
      subject: `${otp} — Verify your Bell2Bite Partner Account`,
      headline: 'Verify your store email',
      lead: `Welcome aboard, ${safeName}! Use this 6-digit code to activate your Bell2Bite Shop & Canteen Partner account (valid for ${ttlMinutes} minutes).`,
    };
  }
  return {
    subject: `${otp} is your Bell2Bite verification code`,
    headline: 'Welcome to Bell2Bite',
    lead: `Hi ${safeName}, enter this 6-digit code to verify your email and unlock class-break meals and AfterClass tables (valid for ${ttlMinutes} minutes).`,
  };
}

export async function deliverOtpEmail(params: {
  config: AppConfig;
  toEmail: string;
  displayName: string;
  otp: string;
  purpose: OtpEmailPurpose;
}): Promise<OtpDeliveryResult> {
  const { config, toEmail, displayName, otp, purpose } = params;
  const smtpUser = config.SMTP_USER.trim();
  const smtpPass = config.SMTP_APP_PASSWORD.trim();

  if (!smtpUser || !smtpPass) {
    return {
      channel: 'preview_fallback',
      previewOtp: config.ALLOW_OTP_PREVIEW_FALLBACK ? otp : undefined,
    };
  }

  const copy = buildEmailCopy(purpose, displayName, otp, config.OTP_TTL_MINUTES);

  const transporter = nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_PORT === 465,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  const html = `
  <div style="font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #faf7f2; border-radius: 20px;">
    <div style="background: linear-gradient(135deg, #160b3b 0%, #2a1263 100%); color: #ffffff; padding: 22px 24px; border-radius: 16px;">
      <div style="font-size: 12px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: #b6f542;">Bell2Bite Campus</div>
      <h1 style="margin: 8px 0 0; font-size: 22px; font-weight: 800;">${copy.headline}</h1>
    </div>
    <div style="background: #ffffff; margin-top: 16px; padding: 24px; border-radius: 16px; border: 1px solid #ece7df;">
      <p style="margin: 0 0 18px; color: #334155; font-size: 15px; line-height: 1.55;">${copy.lead}</p>
      <div style="text-align: center; background: #fff0e8; border: 1px dashed #ff5a1f; border-radius: 14px; padding: 16px;">
        <span style="font-size: 32px; font-weight: 800; letter-spacing: 0.25em; color: #ff5a1f;">${otp}</span>
      </div>
      <p style="margin: 18px 0 0; color: #64748b; font-size: 12px;">If you did not request this code, you can safely ignore this message.</p>
    </div>
  </div>`;

  const text = `${copy.headline}\n\n${copy.lead}\n\nCode: ${otp}\n\nExpires in ${config.OTP_TTL_MINUTES} minutes.`;

  await transporter.sendMail({
    from: `"${config.SMTP_FROM_NAME}" <${smtpUser}>`,
    to: toEmail,
    subject: copy.subject,
    text,
    html,
  });

  return { channel: 'smtp' };
}
