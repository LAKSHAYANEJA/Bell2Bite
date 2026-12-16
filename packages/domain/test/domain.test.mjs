import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIsoTimestampWithTimezone,
  describeClientCacheState,
  findOverlappingSlotIds,
  formatPaiseToInr,
  getProviderFreshnessPresentation,
  parseRupeesToPaise,
  validateApiBaseUrl,
} from '../dist/index.js';
import { IsoTimestampWithOffsetSchema } from '@bell2bite/contracts';

describe('@bell2bite/domain', () => {
  it('formats paise to INR and parses rupee inputs cleanly', () => {
    assert.equal(formatPaiseToInr(15000), '₹150');
    assert.equal(formatPaiseToInr(9050), '₹90.50');
    assert.equal(parseRupeesToPaise('180'), 18000);
    assert.equal(parseRupeesToPaise('99.50'), 9950);
    assert.equal(parseRupeesToPaise('abc'), null);
  });

  it('builds valid ISO timestamps with explicit timezone offset', () => {
    const ist = buildIsoTimestampWithTimezone('2026-12-15', '12:45', 'Asia/Kolkata');
    assert.equal(ist, '2026-12-15T12:45:00+05:30');
    assert.ok(IsoTimestampWithOffsetSchema.safeParse(ist).success);

    const ny = buildIsoTimestampWithTimezone('2026-12-15', '12:45', 'America/New_York');
    assert.equal(ny, '2026-12-15T12:45:00-05:00');
    assert.ok(IsoTimestampWithOffsetSchema.safeParse(ny).success);
  });

  it('flags overlapping active timetable slots on a weekday', () => {
    const overlapping = findOverlappingSlotIds(
      [
        { id: 'a', weekday: 'tue', start_time: '09:00', end_time: '11:00', is_active: true },
        { id: 'b', weekday: 'tue', start_time: '10:30', end_time: '12:40', is_active: true },
        { id: 'c', weekday: 'tue', start_time: '13:30', end_time: '15:00', is_active: true },
        { id: 'd', weekday: 'mon', start_time: '10:30', end_time: '12:40', is_active: true },
      ],
      'tue'
    );
    assert.deepEqual([...overlapping].sort(), ['a', 'b']);
  });

  it('labels offline/stale cache honestly and rejects localhost in production', () => {
    const offline = describeClientCacheState({
      isConnected: false,
      dataUpdatedAtMs: Date.now() - 60_000,
    });
    assert.equal(offline.isOfflineOrStale, true);
    assert.match(offline.label, /Offline/i);

    const demo = getProviderFreshnessPresentation('demo_fixture', true);
    assert.equal(demo.tone, 'info');

    assert.equal(validateApiBaseUrl('http://localhost:4000', 'production').valid, false);
    assert.equal(validateApiBaseUrl('http://api.bell2bite.example', 'production').valid, false);
    assert.equal(validateApiBaseUrl('https://api.bell2bite.example', 'production').valid, true);
    assert.equal(validateApiBaseUrl('http://localhost:4000', 'development').valid, true);
  });
});
