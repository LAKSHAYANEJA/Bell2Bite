import {
  UpdateConsentRequestSchema,
  UpdatePreferencesRequestSchema,
  type MeResponse,
  type UpdateConsentRequest,
  type UpdatePreferencesRequest,
} from '@bell2bite/contracts';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import { notFoundError } from '../../errors.js';

interface MeRow {
  id: string;
  display_name: string;
  email: string | null;
  email_verified: boolean;
  onboarding_completed: boolean;
  campus_name: string | null;
  campus_persona?: MeResponse['user']['campus_persona'];
  primary_college_id?: string | null;
  selected_locations?: MeResponse['user']['selected_locations'];
  managed_college_id?: string | null;
  department_or_batch: string | null;
  phone: string | null;
  campus_zone_id: string | null;
  role: MeResponse['user']['role'];
  status: MeResponse['user']['status'];
  created_at: Date;
  cuisine_preferences: string[];
  budget_band: MeResponse['preferences']['budget_band'];
  max_budget_minor: number | null;
  currency: 'INR';
  dietary_preferences: string[];
  default_safety_buffer_minutes: number;
  default_min_window_minutes: number;
  analytics_consent: boolean;
  analytics_consent_updated_at: Date | null;
  social_visibility_opt_in: boolean;
  ai_assist_consent: boolean;
  consent_version: string;
}

function mapMeRow(row: MeRow): MeResponse {
  return {
    user: {
      id: row.id,
      display_name: row.display_name,
      email: row.email ?? null,
      email_verified: row.email_verified,
      onboarding_completed: row.onboarding_completed,
      campus_name: row.campus_name ?? null,
      campus_persona: row.campus_persona ?? 'student',
      primary_college_id: row.primary_college_id ?? null,
      selected_locations: Array.isArray(row.selected_locations) ? row.selected_locations : [],
      managed_college_id: row.managed_college_id ?? null,
      department_or_batch: row.department_or_batch ?? null,
      phone: row.phone ?? null,
      campus_zone_id: row.campus_zone_id as MeResponse['user']['campus_zone_id'],
      role: row.role,
      status: row.status,
      created_at: row.created_at.toISOString(),
    },
    preferences: {
      cuisine_preferences: row.cuisine_preferences ?? [],
      budget_band: row.budget_band,
      max_budget_minor: row.max_budget_minor,
      currency: 'INR',
      dietary_preferences: row.dietary_preferences ?? [],
      default_safety_buffer_minutes: row.default_safety_buffer_minutes,
      default_min_window_minutes: row.default_min_window_minutes,
    },
    consent: {
      analytics_consent: row.analytics_consent,
      analytics_consent_updated_at: row.analytics_consent_updated_at
        ? row.analytics_consent_updated_at.toISOString()
        : null,
      social_visibility_opt_in: row.social_visibility_opt_in,
      ai_assist_consent: row.ai_assist_consent,
      consent_version: row.consent_version,
    },
  };
}

export async function getMe(db: DbHandle, userId: string): Promise<MeResponse> {
  const res = await db.query<MeRow>(
    `
    SELECT
      u.id, u.display_name, u.email, u.email_verified, u.onboarding_completed,
      u.campus_name, u.campus_persona, u.primary_college_id, u.selected_locations, u.managed_college_id,
      u.department_or_batch, u.phone,
      u.campus_zone_id, u.role, u.status, u.created_at,
      p.cuisine_preferences, p.budget_band, p.max_budget_minor, p.currency,
      p.dietary_preferences, p.default_safety_buffer_minutes, p.default_min_window_minutes,
      p.analytics_consent, p.analytics_consent_updated_at,
      p.social_visibility_opt_in, p.ai_assist_consent, p.consent_version
    FROM users u
    JOIN user_preferences p ON p.user_id = u.id
    WHERE u.id = $1
  `,
    [userId]
  );
  if (!res.rows[0]) {
    throw notFoundError('User profile not found.');
  }
  return mapMeRow(res.rows[0]);
}

export async function updatePreferences(
  db: DbHandle,
  cache: CacheHandle,
  userId: string,
  rawInput: unknown
): Promise<MeResponse> {
  const input: UpdatePreferencesRequest = UpdatePreferencesRequestSchema.parse(rawInput);

  await db.withTransaction(async (client) => {
    if (
      input.display_name !== undefined ||
      input.campus_zone_id !== undefined ||
      input.campus_name !== undefined ||
      input.campus_persona !== undefined ||
      input.department_or_batch !== undefined ||
      input.primary_college_id !== undefined ||
      input.selected_locations !== undefined
    ) {
      await client.query(
        `
        UPDATE users
        SET
          display_name = COALESCE($2, display_name),
          campus_zone_id = CASE WHEN $3::boolean THEN $4 ELSE campus_zone_id END,
          campus_name = CASE WHEN $5::boolean THEN $6 ELSE campus_name END,
          campus_persona = COALESCE($7, campus_persona),
          department_or_batch = CASE WHEN $8::boolean THEN $9 ELSE department_or_batch END,
          primary_college_id = CASE WHEN $10::boolean THEN $11::uuid ELSE primary_college_id END,
          selected_locations = CASE WHEN $12::boolean THEN $13::jsonb ELSE selected_locations END,
          updated_at = now()
        WHERE id = $1
      `,
        [
          userId,
          input.display_name ?? null,
          input.campus_zone_id !== undefined,
          input.campus_zone_id ?? null,
          input.campus_name !== undefined,
          input.campus_name ?? null,
          input.campus_persona ?? null,
          input.department_or_batch !== undefined,
          input.department_or_batch ?? null,
          input.primary_college_id !== undefined,
          input.primary_college_id ?? null,
          input.selected_locations !== undefined,
          JSON.stringify(input.selected_locations ?? []),
        ]
      );
    }

    await client.query(
      `
      UPDATE user_preferences
      SET
        cuisine_preferences = COALESCE($2, cuisine_preferences),
        budget_band = COALESCE($3, budget_band),
        max_budget_minor = CASE WHEN $4::boolean THEN $5 ELSE max_budget_minor END,
        dietary_preferences = COALESCE($6, dietary_preferences),
        default_safety_buffer_minutes = COALESCE($7, default_safety_buffer_minutes),
        default_min_window_minutes = COALESCE($8, default_min_window_minutes),
        updated_at = now()
      WHERE user_id = $1
    `,
      [
        userId,
        input.cuisine_preferences ?? null,
        input.budget_band ?? null,
        input.max_budget_minor !== undefined,
        input.max_budget_minor ?? null,
        input.dietary_preferences ?? null,
        input.default_safety_buffer_minutes ?? null,
        input.default_min_window_minutes ?? null,
      ]
    );
  });

  await cache.del(`auth:user:${userId}`);
  await cache.delPrefix(`meal_windows:${userId}:`);
  return getMe(db, userId);
}

export async function updateConsent(
  db: DbHandle,
  userId: string,
  rawInput: unknown
): Promise<MeResponse> {
  const input: UpdateConsentRequest = UpdateConsentRequestSchema.parse(rawInput);

  await db.withTransaction(async (client) => {
    await client.query(
      `
      UPDATE user_preferences
      SET
        analytics_consent = COALESCE($2, analytics_consent),
        analytics_consent_updated_at = CASE WHEN $2 IS NOT NULL THEN now() ELSE analytics_consent_updated_at END,
        social_visibility_opt_in = COALESCE($3, social_visibility_opt_in),
        ai_assist_consent = COALESCE($4, ai_assist_consent),
        updated_at = now()
      WHERE user_id = $1
    `,
      [
        userId,
        input.analytics_consent ?? null,
        input.social_visibility_opt_in ?? null,
        input.ai_assist_consent ?? null,
      ]
    );

    const consentTypes: Array<['analytics_consent' | 'social_visibility_opt_in' | 'ai_assist_consent', boolean | undefined]> = [
      ['analytics_consent', input.analytics_consent],
      ['social_visibility_opt_in', input.social_visibility_opt_in],
      ['ai_assist_consent', input.ai_assist_consent],
    ];

    for (const [ctype, val] of consentTypes) {
      if (val !== undefined) {
        await client.query(
          `
          INSERT INTO consent_audit_log (user_id, consent_type, granted, consent_version)
          VALUES ($1, $2, $3, 'v1')
        `,
          [userId, ctype, val]
        );
      }
    }
  });

  return getMe(db, userId);
}

export async function deleteUserAccount(
  db: DbHandle,
  cache: CacheHandle,
  userId: string
): Promise<{ deleted: boolean; user_id: string; message: string }> {
  await db.withTransaction(async (client) => {
    await client.query(`DELETE FROM swiggy_mcp_oauth_states WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM swiggy_mcp_connections WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM email_otp_tokens WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM notifications WHERE recipient_user_id = $1`, [userId]);
    await client.query(`DELETE FROM open_table_join_requests WHERE requester_id = $1`, [userId]);
    await client.query(`DELETE FROM open_tables WHERE host_user_id = $1`, [userId]);
    await client.query(`DELETE FROM timetable_slots WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM user_preferences WHERE user_id = $1`, [userId]);
    await client.query(
      `UPDATE users
       SET
         display_name = 'Deleted User',
         email = NULL,
         password_hash = NULL,
         phone = NULL,
         department_or_batch = NULL,
         campus_name = NULL,
         primary_college_id = NULL,
         selected_locations = '[]'::jsonb,
         status = 'deleted',
         auth_subject = 'deleted:' || id::text
       WHERE id = $1`,
      [userId]
    );
  });

  await cache.del(`auth:user:${userId}`);
  await cache.delPrefix(`meal_windows:${userId}:`);

  return {
    deleted: true,
    user_id: userId,
    message: 'Your account and personal details have been permanently removed.',
  };
}
