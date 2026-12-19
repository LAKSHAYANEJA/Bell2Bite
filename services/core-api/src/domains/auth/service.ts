import crypto from 'node:crypto';
import {
  CompleteOnboardingRequestSchema,
  ForgotPasswordRequestSchema,
  LoginPasswordRequestSchema,
  RegisterAccountRequestSchema,
  ResendOtpRequestSchema,
  ResetPasswordWithOtpRequestSchema,
  VerifyEmailOtpRequestSchema,
  type AuthSessionResponse,
  type MeResponse,
  type RegisterAccountResponse,
  type UserRole,
} from '@bell2bite/contracts';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import { signJwt } from '../../auth.js';
import {
  AppError,
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from '../../errors.js';
import { deliverOtpEmail, type OtpEmailPurpose } from '../../mailer.js';
import { getMe } from '../users/service.js';

interface UserAuthRow {
  id: string;
  display_name: string;
  email: string | null;
  password_hash: string | null;
  email_verified: boolean;
  onboarding_completed: boolean;
  campus_name: string | null;
  campus_persona?: 'student' | 'teacher' | 'staff';
  primary_college_id?: string | null;
  selected_locations?: AuthSessionResponse['user']['selected_locations'];
  managed_college_id?: string | null;
  department_or_batch: string | null;
  phone: string | null;
  campus_zone_id: string | null;
  role: UserRole;
  status: 'active' | 'suspended' | 'deleted';
  created_at: Date;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function hashOtp(email: string, purpose: OtpEmailPurpose, otp: string, config: AppConfig): string {
  return crypto
    .createHmac('sha256', config.JWT_SECRET)
    .update(`${email.toLowerCase()}:${purpose}:${otp}`)
    .digest('hex');
}

function mapUserProfile(row: UserAuthRow) {
  return {
    id: row.id,
    display_name: row.display_name,
    email: row.email,
    email_verified: row.email_verified,
    onboarding_completed: row.onboarding_completed,
    campus_name: row.campus_name,
    campus_persona: row.campus_persona ?? 'student',
    primary_college_id: row.primary_college_id ?? null,
    selected_locations: Array.isArray(row.selected_locations) ? row.selected_locations : [],
    managed_college_id: row.managed_college_id ?? null,
    department_or_batch: row.department_or_batch,
    phone: row.phone,
    campus_zone_id: row.campus_zone_id as AuthSessionResponse['user']['campus_zone_id'],
    role: row.role,
    status: row.status,
    created_at: row.created_at.toISOString(),
  };
}

async function issueOtpForUser(params: {
  db: DbHandle;
  config: AppConfig;
  userId: string;
  email: string;
  displayName: string;
  purpose: OtpEmailPurpose;
}): Promise<{ channel: 'smtp' | 'preview_fallback'; previewOtp?: string }> {
  const otp = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashOtp(params.email, params.purpose, otp, params.config);
  const expiresAt = new Date(Date.now() + params.config.OTP_TTL_MINUTES * 60_000);

  await params.db.withTransaction(async (client) => {
    await client.query(
      `UPDATE email_otp_tokens
       SET consumed_at = COALESCE(consumed_at, now())
       WHERE lower(email) = lower($1) AND purpose = $2 AND consumed_at IS NULL`,
      [params.email, params.purpose]
    );

    await client.query(
      `INSERT INTO email_otp_tokens (user_id, email, purpose, code_hash, expires_at)
       VALUES ($1, lower($2), $3, $4, $5::timestamptz)`,
      [params.userId, params.email, params.purpose, codeHash, expiresAt.toISOString()]
    );
  });

  return deliverOtpEmail({
    config: params.config,
    toEmail: params.email,
    displayName: params.displayName,
    otp,
    purpose: params.purpose,
  });
}

export async function registerAccount(
  db: DbHandle,
  config: AppConfig,
  rawInput: unknown
): Promise<RegisterAccountResponse> {
  const input = RegisterAccountRequestSchema.parse(rawInput);
  const normalizedEmail = input.email.trim().toLowerCase();
  const isPartnerAccount =
    input.account_type === 'vendor' || input.account_type === 'university_admin';
  const targetRole: UserRole = isPartnerAccount ? 'admin' : 'student';
  const persona: 'student' | 'teacher' | 'staff' =
    input.account_type === 'teacher'
      ? 'teacher'
      : input.account_type === 'staff'
      ? 'staff'
      : 'student';
  const otpPurpose: OtpEmailPurpose = isPartnerAccount ? 'vendor_verify' : 'signup_verify';
  const pwHash = hashPassword(input.password);

  const user = await db.withTransaction(async (client) => {
    const existingRes = await client.query<UserAuthRow>(
      `SELECT id, display_name, email, password_hash, email_verified, onboarding_completed,
              campus_name, campus_persona, primary_college_id, selected_locations, managed_college_id,
              department_or_batch, phone, campus_zone_id, role, status, created_at
       FROM users
       WHERE lower(email) = $1 OR auth_subject = $2
       LIMIT 1`,
      [normalizedEmail, `email:${normalizedEmail}`]
    );

    const existing = existingRes.rows[0];
    if (existing && existing.email_verified) {
      throw conflictError('An account already exists with this email. Please sign in instead.');
    }

    if (existing) {
      const updated = await client.query<{ id: string; display_name: string }>(
        `UPDATE users
         SET display_name = $2,
             email = $3,
             password_hash = $4,
             role = $5::user_role,
             campus_persona = $6,
             is_demo = false,
             updated_at = now()
         WHERE id = $1
         RETURNING id, display_name`,
        [existing.id, input.display_name, normalizedEmail, pwHash, targetRole, persona]
      );
      return updated.rows[0];
    }

    const inserted = await client.query<{ id: string; display_name: string }>(
      `INSERT INTO users (
         auth_subject, display_name, email, password_hash,
         email_verified, onboarding_completed, role, campus_persona, status, is_demo
       )
       VALUES ($1, $2, $3, $4, false, false, $5::user_role, $6, 'active', false)
       RETURNING id, display_name`,
      [`email:${normalizedEmail}`, input.display_name, normalizedEmail, pwHash, targetRole, persona]
    );

    const userId = inserted.rows[0].id;
    await client.query(
      `INSERT INTO user_preferences (
         user_id, cuisine_preferences, budget_band, currency, dietary_preferences,
         default_safety_buffer_minutes, default_min_window_minutes,
         analytics_consent, social_visibility_opt_in, ai_assist_consent, consent_version
       ) VALUES ($1, '{}', '100_200', 'INR', '{}', 15, 15, false, false, false, 'v1')
       ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );

    await client.query(
      `INSERT INTO user_timetables (user_id, timezone, safety_buffer_minutes, min_window_minutes, version)
       VALUES ($1, $2, 15, 15, 1)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId, config.DEFAULT_TIMEZONE]
    );

    return inserted.rows[0];
  });

  const delivery = await issueOtpForUser({
    db,
    config,
    userId: user.id,
    email: normalizedEmail,
    displayName: user.display_name,
    purpose: otpPurpose,
  });

  return {
    status: 'verification_sent',
    email: normalizedEmail,
    delivery_channel: delivery.channel,
    ...(delivery.previewOtp ? { preview_otp: delivery.previewOtp } : {}),
    message:
      delivery.channel === 'smtp'
        ? 'We sent a 6-digit verification code to your email.'
        : 'Verification code prepared. Check your email or enter the preview code shown below.',
  };
}

export async function resendOtpCode(
  db: DbHandle,
  config: AppConfig,
  rawInput: unknown
): Promise<RegisterAccountResponse> {
  const input = ResendOtpRequestSchema.parse(rawInput);
  const email = input.email.trim().toLowerCase();

  const userRes = await db.query<{ id: string; display_name: string; email_verified: boolean }>(
    `SELECT id, display_name, email_verified
     FROM users
     WHERE lower(email) = $1 AND status = 'active'
     LIMIT 1`,
    [email]
  );
  const user = userRes.rows[0];
  if (!user) {
    throw notFoundError('No account was found with that email address.');
  }

  const delivery = await issueOtpForUser({
    db,
    config,
    userId: user.id,
    email,
    displayName: user.display_name,
    purpose: input.purpose,
  });

  return {
    status: 'verification_sent',
    email,
    delivery_channel: delivery.channel,
    ...(delivery.previewOtp ? { preview_otp: delivery.previewOtp } : {}),
    message:
      delivery.channel === 'smtp'
        ? 'A fresh 6-digit code was sent to your email.'
        : 'A fresh verification code was generated.',
  };
}

export async function verifyEmailOtp(
  db: DbHandle,
  config: AppConfig,
  cache: CacheHandle,
  rawInput: unknown
): Promise<AuthSessionResponse> {
  const input = VerifyEmailOtpRequestSchema.parse(rawInput);
  const email = input.email.trim().toLowerCase();
  const purposes: OtpEmailPurpose[] =
    input.account_type === 'vendor' || input.account_type === 'university_admin'
      ? ['vendor_verify', 'signup_verify']
      : ['signup_verify', 'vendor_verify'];

  const tokenRes = await db.query<{
    id: string;
    user_id: string | null;
    purpose: OtpEmailPurpose;
    code_hash: string;
    expires_at: Date;
    attempts: number;
  }>(
    `SELECT id, user_id, purpose, code_hash, expires_at, attempts
     FROM email_otp_tokens
     WHERE lower(email) = $1
       AND purpose = ANY($2::text[])
       AND consumed_at IS NULL
     ORDER BY created_at DESC
     LIMIT 1`,
    [email, purposes]
  );

  const tokenRow = tokenRes.rows[0];
  if (!tokenRow) {
    throw validationError('No active verification code found. Please request a new code.');
  }
  if (tokenRow.expires_at.getTime() <= Date.now()) {
    throw validationError('Verification code has expired. Please request a fresh code.');
  }
  if (tokenRow.attempts >= 5) {
    throw validationError('Too many incorrect attempts. Please request a new code.');
  }

  const expectedHash = hashOtp(email, tokenRow.purpose, input.otp, config);
  if (
    tokenRow.code_hash.length !== expectedHash.length ||
    !crypto.timingSafeEqual(Buffer.from(tokenRow.code_hash), Buffer.from(expectedHash))
  ) {
    await db.query(`UPDATE email_otp_tokens SET attempts = attempts + 1 WHERE id = $1`, [
      tokenRow.id,
    ]);
    throw validationError('Incorrect 6-digit verification code. Please check your inbox and try again.');
  }

  const updatedUser = await db.withTransaction(async (client) => {
    await client.query(`UPDATE email_otp_tokens SET consumed_at = now() WHERE id = $1`, [
      tokenRow.id,
    ]);
    const userRes = await client.query<UserAuthRow>(
      `UPDATE users
       SET email_verified = true,
           email_verified_at = COALESCE(email_verified_at, now()),
           updated_at = now()
       WHERE lower(email) = $1
       RETURNING id, display_name, email, password_hash, email_verified, onboarding_completed,
                 campus_name, campus_persona, primary_college_id, selected_locations, managed_college_id,
                 department_or_batch, phone, campus_zone_id, role, status, created_at`,
      [email]
    );
    return userRes.rows[0];
  });

  if (!updatedUser) {
    throw notFoundError('Account could not be found.');
  }

  await cache.del(`auth:user:${updatedUser.id}`);
  const ttl = 86400;
  const accessToken = signJwt({ sub: updatedUser.id, role: updatedUser.role }, config, ttl);

  return {
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in_seconds: ttl,
    user: mapUserProfile(updatedUser),
  };
}

export async function loginWithPassword(
  db: DbHandle,
  config: AppConfig,
  rawInput: unknown
): Promise<AuthSessionResponse> {
  const input = LoginPasswordRequestSchema.parse(rawInput);
  const email = input.email.trim().toLowerCase();

  const userRes = await db.query<UserAuthRow>(
    `SELECT id, display_name, email, password_hash, email_verified, onboarding_completed,
            campus_name, campus_persona, primary_college_id, selected_locations, managed_college_id,
            department_or_batch, phone, campus_zone_id, role, status, created_at
     FROM users
     WHERE lower(email) = $1
     LIMIT 1`,
    [email]
  );

  const user = userRes.rows[0];
  if (!user || !verifyPassword(input.password, user.password_hash)) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Incorrect email or password.');
  }
  if (user.status !== 'active') {
    throw forbiddenError('This account has been deactivated.');
  }

  if (input.portal === 'vendor' && user.role !== 'admin' && user.role !== 'partner_viewer') {
    throw forbiddenError(
      'This login is exclusively for Shop, Canteen, Restaurant & Food Booth partners. Students can sign in on the main Sign In screen.'
    );
  }
  if (input.portal === 'student' && (user.role === 'admin' || user.role === 'partner_viewer')) {
    throw forbiddenError(
      'Partner accounts sign in through the Partner Portal Login button.'
    );
  }

  if (!user.email_verified) {
    await issueOtpForUser({
      db,
      config,
      userId: user.id,
      email,
      displayName: user.display_name,
      purpose: user.role === 'admin' ? 'vendor_verify' : 'signup_verify',
    });
    throw new AppError(
      403,
      'FORBIDDEN',
      'Please verify your email address first. We sent a fresh 6-digit code to your inbox.',
      [{ field: 'email_verified', issue: 'email_verification_required' }]
    );
  }

  const ttl = 86400;
  const accessToken = signJwt({ sub: user.id, role: user.role }, config, ttl);

  return {
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in_seconds: ttl,
    user: mapUserProfile(user),
  };
}

export async function forgotPassword(
  db: DbHandle,
  config: AppConfig,
  rawInput: unknown
): Promise<RegisterAccountResponse> {
  const input = ForgotPasswordRequestSchema.parse(rawInput);
  const email = input.email.trim().toLowerCase();

  const userRes = await db.query<{ id: string; display_name: string; status: string }>(
    `SELECT id, display_name, status
     FROM users
     WHERE lower(email) = $1
     LIMIT 1`,
    [email]
  );

  const user = userRes.rows[0];
  if (!user) {
    // Do not disclose account existence needlessly if unknown, yet keep UX helpful when SMTP not active
    return {
      status: 'verification_sent',
      email,
      delivery_channel: config.SMTP_USER.trim() ? 'smtp' : 'preview_fallback',
      message: 'If an account matches this email, a 6-digit password reset code has been sent.',
    };
  }

  const delivery = await issueOtpForUser({
    db,
    config,
    userId: user.id,
    email,
    displayName: user.display_name,
    purpose: 'password_reset',
  });

  return {
    status: 'verification_sent',
    email,
    delivery_channel: delivery.channel,
    ...(delivery.previewOtp ? { preview_otp: delivery.previewOtp } : {}),
    message:
      delivery.channel === 'smtp'
        ? 'A 6-digit password reset code was sent to your email.'
        : 'Password reset code ready.',
  };
}

export async function resetPasswordWithOtp(
  db: DbHandle,
  config: AppConfig,
  cache: CacheHandle,
  rawInput: unknown
): Promise<AuthSessionResponse> {
  const input = ResetPasswordWithOtpRequestSchema.parse(rawInput);
  const email = input.email.trim().toLowerCase();

  const tokenRes = await db.query<{
    id: string;
    code_hash: string;
    expires_at: Date;
    attempts: number;
  }>(
    `SELECT id, code_hash, expires_at, attempts
     FROM email_otp_tokens
     WHERE lower(email) = $1
       AND purpose = 'password_reset'
       AND consumed_at IS NULL
     ORDER BY created_at DESC
     LIMIT 1`,
    [email]
  );

  const tokenRow = tokenRes.rows[0];
  if (!tokenRow) {
    throw validationError('No active password reset code found. Request a fresh code.');
  }
  if (tokenRow.expires_at.getTime() <= Date.now()) {
    throw validationError('Reset code expired. Please request a new one.');
  }
  if (tokenRow.attempts >= 5) {
    throw validationError('Too many wrong attempts. Please request a fresh reset code.');
  }

  const expectedHash = hashOtp(email, 'password_reset', input.otp, config);
  if (
    tokenRow.code_hash.length !== expectedHash.length ||
    !crypto.timingSafeEqual(Buffer.from(tokenRow.code_hash), Buffer.from(expectedHash))
  ) {
    await db.query(`UPDATE email_otp_tokens SET attempts = attempts + 1 WHERE id = $1`, [
      tokenRow.id,
    ]);
    throw validationError('Incorrect reset code. Please check your email and try again.');
  }

  const pwHash = hashPassword(input.new_password);
  const updatedUser = await db.withTransaction(async (client) => {
    await client.query(`UPDATE email_otp_tokens SET consumed_at = now() WHERE id = $1`, [
      tokenRow.id,
    ]);
    const userRes = await client.query<UserAuthRow>(
      `UPDATE users
       SET password_hash = $2,
           email_verified = true,
           email_verified_at = COALESCE(email_verified_at, now()),
           updated_at = now()
       WHERE lower(email) = $1
       RETURNING id, display_name, email, password_hash, email_verified, onboarding_completed,
                 campus_name, campus_persona, primary_college_id, selected_locations, managed_college_id,
                 department_or_batch, phone, campus_zone_id, role, status, created_at`,
      [email, pwHash]
    );
    return userRes.rows[0];
  });

  if (!updatedUser) {
    throw notFoundError('Account could not be found.');
  }

  await cache.del(`auth:user:${updatedUser.id}`);
  const ttl = 86400;
  const accessToken = signJwt({ sub: updatedUser.id, role: updatedUser.role }, config, ttl);

  return {
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in_seconds: ttl,
    user: mapUserProfile(updatedUser),
  };
}

export async function completeOnboarding(
  db: DbHandle,
  cache: CacheHandle,
  userId: string,
  rawInput: unknown
): Promise<MeResponse> {
  const input = CompleteOnboardingRequestSchema.parse(rawInput);

  await db.withTransaction(async (client) => {
    await client.query(
      `UPDATE users
       SET campus_name = $2,
           campus_persona = $3,
           primary_college_id = $4::uuid,
           selected_locations = $5::jsonb,
           campus_zone_id = $6,
           department_or_batch = $7,
           phone = $8,
           onboarding_completed = true,
           updated_at = now()
       WHERE id = $1`,
      [
        userId,
        input.campus_name,
        input.campus_persona ?? 'student',
        input.primary_college_id ?? null,
        JSON.stringify(input.selected_locations ?? []),
        input.campus_zone_id,
        input.department_or_batch ?? null,
        input.phone ?? null,
      ]
    );

    await client.query(
      `UPDATE user_preferences
       SET budget_band = $2::budget_band,
           max_budget_minor = $3,
           dietary_preferences = $4,
           cuisine_preferences = $5,
           default_safety_buffer_minutes = $6,
           default_min_window_minutes = $7,
           social_visibility_opt_in = $8,
           analytics_consent = $9,
           analytics_consent_updated_at = CASE WHEN $9 THEN now() ELSE analytics_consent_updated_at END,
           ai_assist_consent = $10,
           updated_at = now()
       WHERE user_id = $1`,
      [
        userId,
        input.budget_band,
        input.max_budget_minor ?? null,
        input.dietary_preferences,
        input.cuisine_preferences,
        input.default_safety_buffer_minutes,
        input.default_min_window_minutes,
        input.social_visibility_opt_in,
        input.analytics_consent,
        input.ai_assist_consent,
      ]
    );

    await client.query(
      `UPDATE user_timetables
       SET safety_buffer_minutes = $2,
           min_window_minutes = $3,
           updated_at = now()
       WHERE user_id = $1`,
      [userId, input.default_safety_buffer_minutes, input.default_min_window_minutes]
    );

    const auditPairs: Array<['analytics_consent' | 'social_visibility_opt_in' | 'ai_assist_consent', boolean]> = [
      ['analytics_consent', input.analytics_consent],
      ['social_visibility_opt_in', input.social_visibility_opt_in],
      ['ai_assist_consent', input.ai_assist_consent],
    ];
    for (const [ctype, granted] of auditPairs) {
      await client.query(
        `INSERT INTO consent_audit_log (user_id, consent_type, granted, consent_version)
         VALUES ($1, $2, $3, 'v1')`,
        [userId, ctype, granted]
      );
    }
  });

  await cache.del(`auth:user:${userId}`);
  await cache.delPrefix(`meal_windows:${userId}:`);
  return getMe(db, userId);
}
