import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDailyActorHash,
  isCohortSafe,
  mapTimestampToTimeBucket,
  quantizeCountBand,
} from '../../dist/domains/cravegraph/privacy.js';

describe('CRAVEGRAPH Privacy & Cohort Suppression Rules', () => {
  it('maps timestamps into coarse campus time buckets using campus timezone', () => {
    assert.equal(
      mapTimestampToTimeBucket('2026-12-15T07:15:00Z', 'Asia/Kolkata').timeBucket,
      'lunch_12_14'
    );
    assert.equal(
      mapTimestampToTimeBucket('2026-12-15T09:30:00+05:30', 'Asia/Kolkata').timeBucket,
      'breakfast_08_10'
    );
    assert.equal(
      mapTimestampToTimeBucket('2026-12-15T20:15:00+05:30', 'Asia/Kolkata').timeBucket,
      'dinner_19_22'
    );
  });

  it('hashes actors deterministically per day without exposing user ID', () => {
    const salt = 'test-salt-min-16-chars';
    const userId = '11111111-1111-4111-8111-111111111101';
    const h1 = computeDailyActorHash(userId, '2026-12-15', salt);
    const h2 = computeDailyActorHash(userId, '2026-12-15', salt);
    const hNextDay = computeDailyActorHash(userId, '2026-12-16', salt);

    assert.equal(h1, h2);
    assert.notEqual(h1, hNextDay);
    assert.equal(h1.includes(userId), false);
  });

  it('suppresses small cohorts below threshold 10 on BOTH distinct actors and event count', () => {
    assert.equal(quantizeCountBand(9, 10), 'suppressed');
    assert.equal(quantizeCountBand(10, 10), '10-24');
    assert.equal(quantizeCountBand(25, 10), '25-49');
    assert.equal(quantizeCountBand(55, 10), '50-99');
    assert.equal(quantizeCountBand(120, 10), '100+');

    // 15 events from only 4 actors -> MUST BE SUPPRESSED!
    assert.equal(
      isCohortSafe(
        { raw_event_count: 15, distinct_actor_count: 4, is_suppressed: false },
        10
      ),
      false
    );

    // 10 distinct actors & 10 events -> safe!
    assert.equal(
      isCohortSafe(
        { raw_event_count: 10, distinct_actor_count: 10, is_suppressed: false },
        10
      ),
      true
    );
  });
});
