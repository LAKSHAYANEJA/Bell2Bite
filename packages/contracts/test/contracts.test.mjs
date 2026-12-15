import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ApiErrorResponseSchema,
  CraveGraphInsightsResponseSchema,
  DiscoveryRestaurantsResponseSchema,
  FoodInteractionEventInputSchema,
  MealWindowsResponseSchema,
  MeResponseSchema,
  OpenTableDetailSchema,
  OpenTableListResponseSchema,
  PutTimetableRequestSchema,
  RankRecommendationsRequestSchema,
  RankRecommendationsResponseSchema,
  TimetableResponseSchema,
} from '../dist/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..');

function loadFixture(name) {
  return JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'fixtures', name), 'utf8')
  );
}

describe('Frozen Contract & Fixture Parity Tests', () => {
  it('validates all canonical JSON fixtures against Zod contracts', () => {
    assert.ok(MeResponseSchema.parse(loadFixture('me.json')));
    assert.ok(TimetableResponseSchema.parse(loadFixture('timetable.json')));
    assert.ok(MealWindowsResponseSchema.parse(loadFixture('meal-windows.json')));
    assert.ok(OpenTableListResponseSchema.parse(loadFixture('open-tables-list.json')));
    assert.ok(OpenTableDetailSchema.parse(loadFixture('open-table-detail.json')));
    assert.ok(
      CraveGraphInsightsResponseSchema.parse(loadFixture('cravegraph-insights.json'))
    );
    assert.ok(
      DiscoveryRestaurantsResponseSchema.parse(
        loadFixture('discovery-restaurants.json')
      )
    );
    assert.ok(
      RankRecommendationsRequestSchema.parse(
        loadFixture('recommendations-rank-request.json')
      )
    );
    assert.ok(
      RankRecommendationsResponseSchema.parse(
        loadFixture('recommendations-rank-response.json')
      )
    );
  });

  it('validates all canonical API error examples', () => {
    const errors = loadFixture('errors.json');
    for (const [key, payload] of Object.entries(errors)) {
      const parsed = ApiErrorResponseSchema.safeParse(payload);
      assert.equal(parsed.success, true, `Error fixture ${key} failed validation`);
    }
  });

  it('rejects unknown enums, naive timestamps, inverted timetable slots, and PII event fields', () => {
    const badTimetable = PutTimetableRequestSchema.safeParse({
      timezone: 'Asia/Kolkata',
      slots: [
        {
          weekday: 'mon',
          start_time: '14:00',
          end_time: '13:00',
          label: 'Inverted Class',
        },
      ],
    });
    assert.equal(badTimetable.success, false);

    const badEventWithPii = FoodInteractionEventInputSchema.safeParse({
      event_type: 'restaurant_clicked',
      coarse_area: 'north_quad',
      occurred_at: '2026-12-15T12:30:00', // Missing timezone offset!
      gps_lat: 28.5, // Forbidden extra field!
    });
    assert.equal(badEventWithPii.success, false);

    const badEnumEvent = FoodInteractionEventInputSchema.safeParse({
      event_type: 'unknown_event',
      coarse_area: 'north_quad',
    });
    assert.equal(badEnumEvent.success, false);
  });

  it('validates OpenAPI 3.1 contract files exist and parse cleanly', () => {
    for (const file of ['core-api.openapi.json', 'intelligence-api.openapi.json']) {
      const spec = JSON.parse(
        fs.readFileSync(
          path.join(repoRoot, 'packages', 'contracts', 'openapi', file),
          'utf8'
        )
      );
      assert.equal(spec.openapi, '3.1.0');
      assert.ok(Object.keys(spec.paths).length >= 3);
    }
  });
});
