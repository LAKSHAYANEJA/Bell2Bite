#!/usr/bin/env node
import { computeActorBucketHash, createPgPool, loadDotEnv } from './db-env.mjs';
import { runCraveGraphAggregation } from './aggregate-cravegraph.mjs';

export const DEMO_IDS = {
  users: {
    maya: '11111111-1111-4111-8111-111111111101',
    arjun: '11111111-1111-4111-8111-111111111102',
    rohan: '11111111-1111-4111-8111-111111111103',
    canteen_partner: '11111111-1111-4111-8111-111111111104',
  },
  openTables: {
    mayaDosa: '33333333-3333-4333-8333-333333333301',
    arjunThali: '33333333-3333-4333-8333-333333333302',
    rohanBowls: '33333333-3333-4333-8333-333333333303',
  },
  joinRequests: {
    rohanOnArjun: '44444444-4444-4444-8444-444444444401',
  },
};

export async function runSeeds(externalPool) {
  loadDotEnv();
  const pool = externalPool ?? (await createPgPool());
  const ownsPool = !externalPool;
  const salt =
    process.env.CRAVEGRAPH_AGGREGATION_SALT ||
    'change-me-cohort-hmac-salt-min-32-chars';

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Seed named demo users
    const demoUsers = [
      {
        id: DEMO_IDS.users.maya,
        auth_subject: 'demo:maya',
        display_name: 'Maya K.',
        campus_zone_id: 'north_quad',
        role: 'student',
        cuisine_preferences: ['south_indian', 'north_indian', 'bowls'],
        budget_band: '100_200',
        max_budget_minor: 18000,
        dietary_preferences: ['veg'],
        analytics_consent: true,
        social_visibility_opt_in: true,
        ai_assist_consent: false,
      },
      {
        id: DEMO_IDS.users.arjun,
        auth_subject: 'demo:arjun',
        display_name: 'Arjun R.',
        campus_zone_id: 'hostel_zone',
        role: 'student',
        cuisine_preferences: ['north_indian', 'rolls'],
        budget_band: '100_200',
        max_budget_minor: 20000,
        dietary_preferences: ['eggetarian'],
        analytics_consent: true,
        social_visibility_opt_in: true,
        ai_assist_consent: false,
      },
      {
        id: DEMO_IDS.users.rohan,
        auth_subject: 'demo:rohan',
        display_name: 'Rohan S.',
        campus_zone_id: 'engineering_block',
        role: 'student',
        cuisine_preferences: ['bowls', 'south_indian'],
        budget_band: 'under_100',
        max_budget_minor: 10000,
        dietary_preferences: [],
        analytics_consent: false, // Demonstrates non-consented student can still use core features
        social_visibility_opt_in: true,
        ai_assist_consent: false,
      },
      {
        id: DEMO_IDS.users.canteen_partner,
        auth_subject: 'demo:canteen_partner',
        display_name: 'Campus Dining Insights',
        campus_zone_id: 'central_canteen',
        role: 'partner_viewer',
        cuisine_preferences: [],
        budget_band: '100_200',
        max_budget_minor: null,
        dietary_preferences: [],
        analytics_consent: false,
        social_visibility_opt_in: false,
        ai_assist_consent: false,
      },
    ];

    for (const u of demoUsers) {
      await client.query(
        `
        INSERT INTO users (id, auth_subject, display_name, campus_zone_id, role, status)
        VALUES ($1, $2, $3, $4, $5, 'active')
        ON CONFLICT (id) DO UPDATE SET
          display_name = EXCLUDED.display_name,
          campus_zone_id = EXCLUDED.campus_zone_id,
          role = EXCLUDED.role,
          status = 'active',
          updated_at = now()
      `,
        [u.id, u.auth_subject, u.display_name, u.campus_zone_id, u.role]
      );

      await client.query(
        `
        INSERT INTO user_preferences (
          user_id, cuisine_preferences, budget_band, max_budget_minor, currency,
          dietary_preferences, default_safety_buffer_minutes, default_min_window_minutes,
          analytics_consent, analytics_consent_updated_at, social_visibility_opt_in, ai_assist_consent, consent_version
        ) VALUES (
          $1, $2, $3, $4, 'INR',
          $5, 15, 15,
          $6, CASE WHEN $6 THEN now() ELSE NULL END, $7, $8, 'v1'
        )
        ON CONFLICT (user_id) DO UPDATE SET
          cuisine_preferences = EXCLUDED.cuisine_preferences,
          budget_band = EXCLUDED.budget_band,
          max_budget_minor = EXCLUDED.max_budget_minor,
          dietary_preferences = EXCLUDED.dietary_preferences,
          analytics_consent = EXCLUDED.analytics_consent,
          social_visibility_opt_in = EXCLUDED.social_visibility_opt_in,
          ai_assist_consent = EXCLUDED.ai_assist_consent,
          updated_at = now()
      `,
        [
          u.id,
          u.cuisine_preferences,
          u.budget_band,
          u.max_budget_minor,
          u.dietary_preferences,
          u.analytics_consent,
          u.social_visibility_opt_in,
          u.ai_assist_consent,
        ]
      );
    }

    // 2. Seed Maya's timetable (including overlapping Tuesday classes & short break matching blueprint example)
    await client.query(
      `
      INSERT INTO user_timetables (user_id, timezone, safety_buffer_minutes, min_window_minutes, version)
      VALUES ($1, 'Asia/Kolkata', 15, 15, 2)
      ON CONFLICT (user_id) DO UPDATE SET
        timezone = 'Asia/Kolkata',
        safety_buffer_minutes = 15,
        min_window_minutes = 15,
        version = 2,
        updated_at = now()
    `,
      [DEMO_IDS.users.maya]
    );

    await client.query('DELETE FROM timetable_slots WHERE user_id = $1', [
      DEMO_IDS.users.maya,
    ]);

    const mayaSlots = [
      ['22222222-2222-4222-8222-222222222201', 'tue', '09:00', '11:00', 'CS201 Algorithms Lecture', 'CS201', 'engineering_block'],
      ['22222222-2222-4222-8222-222222222202', 'tue', '10:30', '12:40', 'CS201L Lab Overflow', 'CS201L', 'engineering_block'],
      ['22222222-2222-4222-8222-222222222203', 'tue', '13:30', '15:00', 'MA204 Probability', 'MA204', 'north_quad'],
      ['22222222-2222-4222-8222-222222222204', 'tue', '15:10', '16:30', 'HS102 Design Ethics', 'HS102', 'library_plaza'],
      ['22222222-2222-4222-8222-222222222205', 'mon', '09:00', '10:30', 'CS201 Algorithms Lecture', 'CS201', 'engineering_block'],
      ['22222222-2222-4222-8222-222222222206', 'mon', '11:30', '13:00', 'EE210 Systems Lab', 'EE210', 'engineering_block'],
      ['22222222-2222-4222-8222-222222222207', 'wed', '10:00', '12:00', 'MA204 Tutorial', 'MA204', 'north_quad'],
      ['22222222-2222-4222-8222-222222222208', 'thu', '09:30', '11:30', 'CS205 Databases', 'CS205', 'engineering_block'],
      ['22222222-2222-4222-8222-222222222209', 'fri', '10:00', '12:30', 'CS205 Lab', 'CS205L', 'engineering_block'],
    ];

    for (const s of mayaSlots) {
      await client.query(
        `
        INSERT INTO timetable_slots (id, user_id, weekday, start_time, end_time, label, course_code, campus_zone)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `,
        [s[0], DEMO_IDS.users.maya, s[1], s[2], s[3], s[4], s[5], s[6]]
      );
    }

    // Seed Arjun's timetable
    await client.query(
      `
      INSERT INTO user_timetables (user_id, timezone, safety_buffer_minutes, min_window_minutes, version)
      VALUES ($1, 'Asia/Kolkata', 15, 15, 1)
      ON CONFLICT (user_id) DO NOTHING
    `,
      [DEMO_IDS.users.arjun]
    );
    await client.query('DELETE FROM timetable_slots WHERE user_id = $1', [
      DEMO_IDS.users.arjun,
    ]);
    await client.query(
      `
      INSERT INTO timetable_slots (id, user_id, weekday, start_time, end_time, label, course_code, campus_zone)
      VALUES
        ('22222222-2222-4222-8222-222222222301', $1, 'tue', '10:00', '12:30', 'ME302 Thermodynamics', 'ME302', 'engineering_block'),
        ('22222222-2222-4222-8222-222222222302', $1, 'tue', '14:00', '16:00', 'ME304 CAD Studio', 'ME304', 'engineering_block')
    `,
      [DEMO_IDS.users.arjun]
    );

    // 3. Seed Open Tables (future-dated relative to demo window + upcoming 7 days so discovery works smoothly)
    const now = new Date();
    const plusHours = (h) => new Date(now.getTime() + h * 3600 * 1000).toISOString();

    await client.query('DELETE FROM join_requests');
    await client.query('DELETE FROM open_tables');

    await client.query(
      `
      INSERT INTO open_tables (
        id, host_user_id, title, start_at, end_at, expires_at, area_id, area_label,
        cuisine, budget_band, capacity, accepted_guest_count, visibility, house_rules, venue_note, status
      ) VALUES
        (
          $1, $4, 'Quick Masala Dosa at South Gate',
          $7::timestamptz, $8::timestamptz, $9::timestamptz,
          'south_gate', 'South Gate', 'south_indian', 'under_100',
          4, 0, 'campus_opt_in',
          'Prompt meetup before afternoon class; split bills cleanly.',
          'Meet at Udupi Corner counter #2 under the green awning.',
          'open'
        ),
        (
          $2, $5, 'Evening Thali near Hostel Zone',
          $10::timestamptz, $11::timestamptz, $12::timestamptz,
          'hostel_zone', 'Hostel Zone', 'north_indian', '100_200',
          3, 1, 'campus_opt_in',
          'Veg-friendly table; meet outside Hostel Gate 2.',
          'Table near the corner window at Apna Dhaba.',
          'open'
        ),
        (
          $3, $6, 'Healthy Grain Bowls at Central Canteen',
          $13::timestamptz, $14::timestamptz, $15::timestamptz,
          'central_canteen', 'Central Canteen', 'bowls', '100_200',
          2, 0, 'campus_opt_in',
          'Quick 25-minute lunch between lectures.',
          'Central Canteen East Wing Pickup Counter.',
          'open'
        )
    `,
      [
        DEMO_IDS.openTables.mayaDosa,
        DEMO_IDS.openTables.arjunThali,
        DEMO_IDS.openTables.rohanBowls,
        DEMO_IDS.users.maya,
        DEMO_IDS.users.arjun,
        DEMO_IDS.users.rohan,
        plusHours(2),
        plusHours(2.75),
        plusHours(4),
        plusHours(5),
        plusHours(6),
        plusHours(7),
        plusHours(24),
        plusHours(24.75),
        plusHours(26),
      ]
    );

    await client.query(
      `
      INSERT INTO join_requests (id, open_table_id, requester_id, status, note, decided_at, decided_by)
      VALUES ($1, $2, $3, 'accepted', 'Count me in for thali!', now(), $4)
    `,
      [
        DEMO_IDS.joinRequests.rohanOnArjun,
        DEMO_IDS.openTables.arjunThali,
        DEMO_IDS.users.rohan,
        DEMO_IDS.users.arjun,
      ]
    );

    // 4. Seed synthetic CRAVEGRAPH events:
    //    - Cohort A (south_gate / south_indian / lunch_12_14 / under_100): 14 distinct actors, 26 events -> VISIBLE ('25-49')
    //    - Cohort B (central_canteen / bowls / lunch_12_14 / 100_200): 12 distinct actors, 15 events -> VISIBLE ('10-24')
    //    - Cohort C (hostel_zone / pizza / dinner_19_22 / 350_plus): 4 distinct actors, 12 events -> SUPPRESSED (actors < 10!)
    //    - Cohort D (library_plaza / coffee / afternoon_14_16 / under_100): 6 distinct actors, 6 events -> SUPPRESSED (both < 10!)
    await client.query(
      `DELETE FROM food_interaction_events WHERE source = 'synthetic_demo'`
    );

    const syntheticBatches = [
      {
        area: 'south_gate',
        cuisine: 'south_indian',
        bucket: 'lunch_12_14',
        budget: 'under_100',
        actors: 14,
        eventsPerActor: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1], // 26 total
      },
      {
        area: 'central_canteen',
        cuisine: 'bowls',
        bucket: 'lunch_12_14',
        budget: '100_200',
        actors: 12,
        eventsPerActor: [2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1], // 15 total
      },
      {
        area: 'hostel_zone',
        cuisine: 'pizza',
        bucket: 'dinner_19_22',
        budget: '350_plus',
        actors: 4,
        eventsPerActor: [3, 3, 3, 3], // 12 events, ONLY 4 actors -> proves distinct-actor k-anonymity!
      },
      {
        area: 'library_plaza',
        cuisine: 'beverages',
        bucket: 'afternoon_14_16',
        budget: 'under_100',
        actors: 6,
        eventsPerActor: [1, 1, 1, 1, 1, 1], // 6 events, 6 actors -> suppressed!
      },
    ];

    const eventDate = '2026-12-15';
    for (const batch of syntheticBatches) {
      for (let a = 0; a < batch.actors; a++) {
        const actorHash = computeActorBucketHash(
          `synthetic:${batch.area}:${batch.cuisine}:actor_${a}`,
          eventDate,
          salt
        );
        const count = batch.eventsPerActor[a] ?? 1;
        for (let k = 0; k < count; k++) {
          await client.query(
            `
            INSERT INTO food_interaction_events (
              event_type, coarse_area, time_bucket, event_date, cuisine, budget_band,
              actor_bucket_hash, consent_scope, is_synthetic, source, expires_at
            ) VALUES (
              'recommendation_viewed', $1, $2, $3::date, $4, $5,
              $6, 'synthetic_demo', true, 'synthetic_demo', now() + interval '30 days'
            )
          `,
            [
              batch.area,
              batch.bucket,
              eventDate,
              batch.cuisine,
              batch.budget,
              actorHash,
            ]
          );
        }
      }
    }

    await client.query('COMMIT');

    const aggResult = await runCraveGraphAggregation(pool, {
      period: '2026-W51',
      periodStart: '2026-12-14',
      periodEnd: '2026-12-20',
    });

    return { usersSeeded: demoUsers.length, aggResult };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    if (ownsPool) {
      await pool.end();
    }
  }
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith('seed.mjs')
) {
  runSeeds()
    .then((res) => {
      console.log('[db:seed] Seeded synthetic demo data:', JSON.stringify(res));
    })
    .catch((err) => {
      console.error('[db:seed] Failed:', err);
      process.exit(1);
    });
}
