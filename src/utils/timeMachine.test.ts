import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTimeMachineSnapshot,
  filterTimeMachineMemories,
  formatAnniversaryLabel,
  getMonthCalendarGrid,
  getTimeMachineFilterCounts,
  mergeDefaultWidgets,
  parseMemoryDate,
} from './timeMachine.ts';
import type { Memory, WidgetConfig } from '../types.ts';

function makeMemory(overrides: Partial<Memory> & { id: string; capturedAt: string }): Memory {
  return {
    title: overrides.id,
    caption: '',
    mediaType: 'photo',
    mimeType: 'image/jpeg',
    location: '',
    mood: 'Warm',
    albumId: null,
    tags: [],
    personIds: [],
    faces: [],
    isFavorite: false,
    durationSec: 0,
    sizeBytes: 1_000_000,
    width: 1600,
    height: 1200,
    cloudSynced: true,
    checksum: 'abc',
    createdAtMs: 1_700_000_000_000,
    updatedAtMs: 1_700_000_000_000,
    ...overrides,
  };
}

describe('Time Machine date helpers', () => {
  it('parses valid calendar dates without timezone drift and rejects invalid dates', () => {
    assert.deepEqual(parseMemoryDate('2024-02-29'), {
      year: 2024,
      month: 2,
      day: 29,
      mmdd: '02-29',
      iso: '2024-02-29',
    });
    assert.equal(parseMemoryDate('2025-02-29'), null);
    assert.equal(parseMemoryDate('2026-13-01'), null);
    assert.equal(parseMemoryDate('not-a-date'), null);
    assert.equal(parseMemoryDate(''), null);
  });

  it('builds a properly padded 7-column calendar grid for any month', () => {
    const grid = getMonthCalendarGrid(2026, 12); // Dec 1, 2026 is Tuesday (index 2)
    assert.equal(grid.length % 7, 0);
    assert.equal(grid[0].day, null);
    assert.equal(grid[1].day, null);
    assert.equal(grid[2].day, 1);
    assert.equal(grid[2].dateIso, '2026-12-01');
    const lastDay = grid.filter((c) => c.day !== null).at(-1);
    assert.equal(lastDay?.day, 31);
  });

  it('formats anniversary labels cleanly', () => {
    assert.equal(formatAnniversaryLabel(0, 0), 'Today');
    assert.equal(formatAnniversaryLabel(1, 0), '1 year ago today');
    assert.equal(formatAnniversaryLabel(3, 0), '3 years ago today');
    assert.equal(formatAnniversaryLabel(2, 1), 'Tomorrow');
    assert.equal(formatAnniversaryLabel(2, 12), 'In 12 days');
  });
});

describe('buildTimeMachineSnapshot', () => {
  const sample: Memory[] = [
    makeMemory({ id: 'm_2026_today', capturedAt: '2026-12-30', isFavorite: true }),
    makeMemory({ id: 'm_2026_dec_28', capturedAt: '2026-12-28', mediaType: 'video' }),
    makeMemory({ id: 'm_2025_anniv', capturedAt: '2025-12-30', title: 'First NYE Eve' }),
    makeMemory({ id: 'm_2023_anniv', capturedAt: '2023-12-30', title: 'Three Years Ago' }),
    makeMemory({ id: 'm_2024_jan_5', capturedAt: '2024-01-05', title: 'Upcoming Jan Anniversary' }),
    makeMemory({ id: 'm_2025_dec_12', capturedAt: '2025-12-12', title: 'Same Month Last Year' }),
  ];

  it('groups memories by exact year descending with monthly density buckets', () => {
    const snap = buildTimeMachineSnapshot(sample, '2026-12-30');
    assert.deepEqual(snap.years.map((y) => y.year), [2026, 2025, 2024, 2023]);
    assert.equal(snap.spanLabel, '2023 – 2026');
    assert.equal(snap.totalMemories, 6);
    assert.equal(snap.totalActiveDays, 6);

    const y2026 = snap.years[0];
    assert.equal(y2026.count, 2);
    assert.equal(y2026.photoCount, 1);
    assert.equal(y2026.videoCount, 1);
    assert.equal(y2026.months[11].count, 2);
    assert.equal(y2026.coverMemory?.id, 'm_2026_today');
    assert.equal(y2026.daysMap['12-30']?.length, 1);
  });

  it('identifies exact On This Day anniversaries, today memories, and year-boundary upcoming anniversaries', () => {
    const snap = buildTimeMachineSnapshot(sample, '2026-12-30');
    assert.deepEqual(snap.todayMemories.map((m) => m.id), ['m_2026_today']);
    assert.deepEqual(snap.onThisDay.map((g) => [g.year, g.yearsAgo]), [
      [2025, 1],
      [2023, 3],
    ]);
    // 2024-01-05 crosses the year boundary into 2027-01-05 (6 days after 2026-12-30)
    assert.equal(snap.upcomingAnniversaries.length, 1);
    assert.equal(snap.upcomingAnniversaries[0].memory.id, 'm_2024_jan_5');
    assert.equal(snap.upcomingAnniversaries[0].daysAway, 6);
    assert.equal(snap.upcomingAnniversaries[0].yearsAgo, 3);
    assert.equal(snap.upcomingAnniversaries[0].nextDateIso, '2027-01-05');
  });

  it('handles leap-day anniversaries safely in non-leap years', () => {
    const leapSnap = buildTimeMachineSnapshot(
      [makeMemory({ id: 'leap', capturedAt: '2024-02-29' })],
      '2026-02-20'
    );
    assert.equal(leapSnap.upcomingAnniversaries.length, 1);
    assert.equal(leapSnap.upcomingAnniversaries[0].nextDateIso, '2026-02-28');
    assert.equal(leapSnap.upcomingAnniversaries[0].daysAway, 8);
  });
});

describe('mergeDefaultWidgets', () => {
  const defaults: WidgetConfig[] = [
    { id: 'w_velocity', type: 'upload_velocity', title: 'Archive Velocity', visible: true, size: 'wide', order: 0 },
    { id: 'w_time_machine', type: 'time_machine', title: 'Time Machine', visible: true, size: 'wide', order: 1 },
    { id: 'w_media_mix', type: 'media_mix', title: 'Media Composition', visible: true, size: 'compact', order: 2 },
  ];

  it('inserts newly added default widgets into saved layouts without losing customizations', () => {
    const saved: WidgetConfig[] = [
      { id: 'w_velocity', type: 'upload_velocity', title: 'Archive Velocity', visible: false, size: 'compact', order: 0 },
      { id: 'w_media_mix', type: 'media_mix', title: 'Media Composition', visible: true, size: 'compact', order: 1 },
    ];
    const merged = mergeDefaultWidgets(saved, defaults);
    assert.equal(merged.length, 3);
    assert.equal(merged[0].id, 'w_velocity');
    assert.equal(merged[0].visible, false);
    assert.equal(merged[1].id, 'w_time_machine');
    assert.equal(merged[2].id, 'w_media_mix');
    assert.deepEqual(merged.map((w) => w.order), [0, 1, 2]);
  });
});

describe('Time Machine quick filters', () => {
  const sample: Memory[] = [
    makeMemory({ id: 'p1', capturedAt: '2026-12-28', mediaType: 'photo', isFavorite: true }),
    makeMemory({ id: 'p2', capturedAt: '2026-12-29', mediaType: 'photo', isFavorite: false }),
    makeMemory({ id: 'v1', capturedAt: '2026-12-30', mediaType: 'video', isFavorite: true }),
    makeMemory({ id: 'bad', capturedAt: '', mediaType: 'photo', isFavorite: true }),
  ];

  it('filters photos, videos, and starred favorites accurately', () => {
    assert.equal(filterTimeMachineMemories(sample, 'all').length, 4);
    assert.deepEqual(filterTimeMachineMemories(sample, 'photo').map((m) => m.id), ['p1', 'p2', 'bad']);
    assert.deepEqual(filterTimeMachineMemories(sample, 'video').map((m) => m.id), ['v1']);
    assert.deepEqual(filterTimeMachineMemories(sample, 'favorites').map((m) => m.id), ['p1', 'v1', 'bad']);
  });

  it('computes pill counts from dated memories only', () => {
    assert.deepEqual(getTimeMachineFilterCounts(sample), {
      all: 3,
      photo: 2,
      video: 1,
      favorites: 2,
    });
  });
});
