import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateMealWindows } from '../../dist/domains/timetable/calculator.js';

describe('BELL2BITE Meal-Window Domain Engine', () => {
  it('merges overlapping classes, excludes short break below buffer, and matches blueprint example math', () => {
    const res = calculateMealWindows({
      date: '2026-12-15', // Tuesday
      timezone: 'Asia/Kolkata',
      timetableExists: true,
      timetableVersion: 2,
      safetyBufferMinutes: 15,
      minWindowMinutes: 15,
      slots: [
        {
          id: '1',
          weekday: 'tue',
          start_time: '09:00',
          end_time: '11:00',
          label: 'CS201 Algorithms Lecture',
          course_code: 'CS201',
          campus_zone: 'engineering_block',
          is_active: true,
        },
        {
          id: '2',
          weekday: 'tue',
          start_time: '10:30',
          end_time: '12:40',
          label: 'CS201L Lab Overflow',
          course_code: 'CS201L',
          campus_zone: 'engineering_block',
          is_active: true,
        },
        {
          id: '3',
          weekday: 'tue',
          start_time: '13:30',
          end_time: '15:00',
          label: 'MA204 Probability',
          course_code: 'MA204',
          campus_zone: 'north_quad',
          is_active: true,
        },
        {
          id: '4',
          weekday: 'tue',
          start_time: '15:10',
          end_time: '16:30',
          label: 'HS102 Design Ethics',
          course_code: 'HS102',
          campus_zone: 'library_plaza',
          is_active: true,
        },
      ],
    });

    assert.equal(res.status, 'calculated');
    assert.equal(res.weekday, 'tue');
    assert.equal(res.windows.length, 3);

    const lunch = res.windows[1];
    assert.equal(lunch.start, '12:40');
    assert.equal(lunch.end, '13:15');
    assert.equal(lunch.available_minutes, 35);
    assert.equal(lunch.next_class_at, '13:30');
    assert.equal(lunch.safety_buffer_minutes, 15);
    assert.equal(lunch.start_at, '2026-12-15T12:40:00+05:30');
    assert.equal(lunch.end_at, '2026-12-15T13:15:00+05:30');

    assert.equal(res.short_gaps.length, 1);
    assert.equal(res.short_gaps[0].raw_minutes, 10);
    assert.equal(res.short_gaps[0].reason, 'below_safety_buffer');
  });

  it('classifies usable gap smaller than minWindowMinutes as too_short_for_meal', () => {
    const res = calculateMealWindows({
      date: '2026-12-15',
      timezone: 'Asia/Kolkata',
      timetableExists: true,
      timetableVersion: 1,
      safetyBufferMinutes: 15,
      minWindowMinutes: 20,
      slots: [
        {
          id: '1',
          weekday: 'tue',
          start_time: '09:00',
          end_time: '12:00',
          label: 'Morning Block',
          course_code: null,
          campus_zone: null,
          is_active: true,
        },
        {
          id: '2',
          weekday: 'tue',
          start_time: '12:25',
          end_time: '14:00',
          label: 'Afternoon Block',
          course_code: null,
          campus_zone: null,
          is_active: true,
        },
      ],
    });

    assert.equal(res.short_gaps.length, 1);
    assert.equal(res.short_gaps[0].raw_minutes, 25);
    assert.equal(res.short_gaps[0].usable_minutes, 10);
    assert.equal(res.short_gaps[0].reason, 'too_short_for_meal');
  });

  it('handles missing timetable and free days cleanly', () => {
    const missing = calculateMealWindows({
      date: '2026-12-15',
      timezone: 'Asia/Kolkata',
      timetableExists: false,
      timetableVersion: 0,
      safetyBufferMinutes: 15,
      minWindowMinutes: 15,
      slots: [],
    });
    assert.equal(missing.status, 'no_timetable');
    assert.equal(missing.windows.length, 0);

    const freeDay = calculateMealWindows({
      date: '2026-12-20', // Sunday
      timezone: 'Asia/Kolkata',
      timetableExists: true,
      timetableVersion: 1,
      safetyBufferMinutes: 15,
      minWindowMinutes: 15,
      slots: [
        {
          id: '1',
          weekday: 'mon',
          start_time: '09:00',
          end_time: '11:00',
          label: 'Monday Class',
          course_code: null,
          campus_zone: null,
          is_active: true,
        },
      ],
    });
    assert.equal(freeDay.status, 'free_day');
    assert.equal(freeDay.weekday, 'sun');
    assert.equal(freeDay.windows.length, 1);
    assert.equal(freeDay.windows[0].available_minutes, 900);
    assert.equal(freeDay.windows[0].next_class_at, null);
  });

  it('resolves DST timezone offsets accurately across America/New_York spring/winter dates', () => {
    const winter = calculateMealWindows({
      date: '2026-12-15',
      timezone: 'America/New_York',
      timetableExists: true,
      timetableVersion: 1,
      safetyBufferMinutes: 15,
      minWindowMinutes: 15,
      slots: [
        {
          id: '1',
          weekday: 'tue',
          start_time: '10:00',
          end_time: '12:00',
          label: 'Lecture',
          course_code: null,
          campus_zone: null,
          is_active: true,
        },
      ],
    });
    assert.ok(winter.windows[0].start_at.endsWith('-05:00'));

    const summer = calculateMealWindows({
      date: '2026-07-14',
      timezone: 'America/New_York',
      timetableExists: true,
      timetableVersion: 1,
      safetyBufferMinutes: 15,
      minWindowMinutes: 15,
      slots: [
        {
          id: '1',
          weekday: 'tue',
          start_time: '10:00',
          end_time: '12:00',
          label: 'Lecture',
          course_code: null,
          campus_zone: null,
          is_active: true,
        },
      ],
    });
    assert.ok(summer.windows[0].start_at.endsWith('-04:00'));
  });

  it('rejects invalid calendar dates and invalid timezones', () => {
    assert.throws(() =>
      calculateMealWindows({
        date: '2026-02-30',
        timezone: 'Asia/Kolkata',
        timetableExists: true,
        timetableVersion: 1,
        safetyBufferMinutes: 15,
        minWindowMinutes: 15,
        slots: [],
      })
    );

    assert.throws(() =>
      calculateMealWindows({
        date: '2026-12-15',
        timezone: 'Mars/Phobos',
        timetableExists: true,
        timetableVersion: 1,
        safetyBufferMinutes: 15,
        minWindowMinutes: 15,
        slots: [],
      })
    );
  });

  it('meets timetable calculation performance target (p95 < 50ms) across 200 runs', () => {
    const durations = [];
    const slots = Array.from({ length: 12 }, (_, i) => ({
      id: String(i),
      weekday: 'tue',
      start_time: `${String(8 + i).padStart(2, '0')}:00`,
      end_time: `${String(8 + i).padStart(2, '0')}:45`,
      label: `Class ${i}`,
      course_code: `C${i}`,
      campus_zone: 'north_quad',
      is_active: true,
    }));

    for (let i = 0; i < 200; i += 1) {
      const start = process.hrtime.bigint();
      calculateMealWindows({
        date: '2026-12-15',
        timezone: 'Asia/Kolkata',
        timetableExists: true,
        timetableVersion: 1,
        safetyBufferMinutes: 15,
        minWindowMinutes: 15,
        slots,
      });
      durations.push(Number(process.hrtime.bigint() - start) / 1_000_000);
    }

    durations.sort((a, b) => a - b);
    const p95 = durations[Math.floor(durations.length * 0.95)];
    assert.ok(p95 < 50, `Expected p95 < 50ms, got ${p95.toFixed(3)}ms`);
  });
});
