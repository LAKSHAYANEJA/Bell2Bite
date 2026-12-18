import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../../dist/config.js';
import { resolvePgSslOption } from '../../dist/db.js';
import { signJwt, verifyJwt } from '../../dist/auth.js';
import { deterministicFallbackInterpret, deterministicFallbackRank } from '../../dist/domains/discovery/client.js';

describe('Auth JWT & Bounded Discovery Fallback', () => {
  const config = loadConfig({
    NODE_ENV: 'test',
    JWT_SECRET: 'unit-test-secret-key-at-least-32-chars',
  });

  it('signs and verifies HS256 JWTs and rejects tampered or expired tokens', () => {
    const token = signJwt(
      { sub: '11111111-1111-4111-8111-111111111101', role: 'student' },
      config,
      3600
    );
    const claims = verifyJwt(token, config);
    assert.equal(claims.sub, '11111111-1111-4111-8111-111111111101');
    assert.equal(claims.role, 'student');

    const tampered = `${token.slice(0, -4)}xxxx`;
    assert.throws(() => verifyJwt(tampered, config));

    const expired = signJwt(
      { sub: '11111111-1111-4111-8111-111111111101', role: 'student' },
      config,
      -10
    );
    assert.throws(() => verifyJwt(expired, config));
  });

  it('ranks candidates deterministically with reason codes when Intelligence fallback activates', () => {
    const ranked = deterministicFallbackRank({
      mealWindow: {
        id: 'win_1',
        start: '12:40',
        end: '13:15',
        start_at: '2026-12-15T12:40:00+05:30',
        end_at: '2026-12-15T13:15:00+05:30',
        available_minutes: 35,
        next_class_at: '13:30',
        next_class_start_at: '2026-12-15T13:30:00+05:30',
        next_class_label: 'MA204',
        safety_buffer_minutes: 15,
        calculation_version: '1.0',
      },
      filters: {
        budget_band: '100_200',
        max_budget_minor: 18000,
        cuisines: ['south_indian'],
        dietary_tags: ['veg'],
        area_id: 'south_gate',
      },
      candidates: [
        {
          candidate_id: 'slow_overbudget',
          name: 'Slow Place',
          cuisines: ['pizza'],
          dietary_tags: ['veg'],
          estimated_price_minor: 36000,
          currency: 'INR',
          budget_band: '350_plus',
          estimated_total_minutes: 45,
          area_id: 'hostel_zone',
          is_available: true,
          freshness: 'demo_fixture',
          provider_updated_at: null,
          provider_url: null,
        },
        {
          candidate_id: 'fast_fit',
          name: 'Udupi Express',
          cuisines: ['south_indian'],
          dietary_tags: ['veg'],
          estimated_price_minor: 9000,
          currency: 'INR',
          budget_band: 'under_100',
          estimated_total_minutes: 20,
          area_id: 'south_gate',
          is_available: true,
          freshness: 'demo_fixture',
          provider_updated_at: null,
          provider_url: null,
        },
      ],
    });

    assert.equal(ranked.fallback_used, true);
    assert.equal(ranked.ranked_candidates[0].candidate_id, 'fast_fit');
    assert.equal(ranked.ranked_candidates[0].score_band, 'high');
    assert.ok(ranked.ranked_candidates[0].reason_codes.includes('fits_time_window'));
    assert.ok(ranked.ranked_candidates[0].reason_codes.includes('within_budget'));
  });

  it('supports Cloud Run PORT fallback, Redis opt-out, and SSL auto-detection', () => {
    const cloudConfig = loadConfig({
      NODE_ENV: 'production',
      PORT: '8080',
      JWT_SECRET: 'cloud-run-prod-secret-at-least-32-chars',
      REDIS_ENABLED: 'false',
      DB_SSL: 'auto',
    });
    assert.equal(cloudConfig.CORE_API_PORT, 8080);
    assert.equal(cloudConfig.REDIS_ENABLED, false);
    assert.deepEqual(
      resolvePgSslOption('postgresql://u:p@ep-cool-123.us-east-2.aws.neon.tech/neondb?sslmode=require', 'auto'),
      { rejectUnauthorized: true }
    );
    assert.equal(resolvePgSslOption('postgresql://u:p@localhost:5432/bell2bite', 'disable'), false);
    assert.equal(resolvePgSslOption('postgresql://u:p@localhost:5432/bell2bite', 'auto'), undefined);
  });

  it('safely extracts discovery filters and rejects transaction prompts in assistant fallback', () => {
    const blocked = deterministicFallbackInterpret({
      user_text: 'place order now and pay with upi',
      allowed_context: { available_minutes: 35, campus_zone: 'south_gate' },
      allowed_intents: ['filter_cuisine', 'filter_budget', 'filter_dietary', 'clarify_time_window', 'unsupported'],
    });
    assert.equal(blocked.intent, 'unsupported');

    const ok = deterministicFallbackInterpret({
      user_text: 'veg dosa under 100 near south gate',
      allowed_context: { available_minutes: 35, campus_zone: 'north_quad' },
      allowed_intents: ['filter_cuisine', 'filter_budget', 'filter_dietary', 'clarify_time_window', 'unsupported'],
    });
    assert.equal(ok.intent, 'filter_budget');
    assert.equal(ok.structured_filters.budget_band, 'under_100');
    assert.equal(ok.structured_filters.max_budget_minor, 10000);
    assert.deepEqual(ok.structured_filters.cuisines, ['south_indian']);
    assert.deepEqual(ok.structured_filters.dietary_tags, ['veg']);
    assert.equal(ok.structured_filters.area_id, 'south_gate');
  });
});
