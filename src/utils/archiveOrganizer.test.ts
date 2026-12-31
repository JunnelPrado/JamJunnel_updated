import test from 'node:test';
import assert from 'node:assert/strict';
import type { Album, Memory } from '../types';
import {
  buildKeepsakeChapters,
  countMemoriesNeedingPolish,
  generateFallbackCaptionSuggestions,
  generateFallbackMemoryCopy,
  generateFallbackTitleSuggestions,
  getMemoryPolishStatus,
  isRawFilenameTitle,
  suggestAlbumsFromMemories,
} from './archiveOrganizer';

function makeMemory(overrides: Partial<Memory>): Memory {
  return {
    id: 'm-1',
    title: '36183',
    caption: '',
    mediaType: 'photo',
    mimeType: 'image/jpeg',
    capturedAt: '2026-12-28',
    location: '',
    mood: '',
    albumId: null,
    tags: [],
    personIds: [],
    faces: [],
    isFavorite: false,
    durationSec: 0,
    sizeBytes: 1024,
    width: 1200,
    height: 900,
    cloudSynced: true,
    checksum: 'chk-1',
    createdAtMs: Date.parse('2026-12-28'),
    updatedAtMs: Date.parse('2026-12-28'),
    ...overrides,
  };
}

test('isRawFilenameTitle flags camera filenames and numeric titles', () => {
  assert.equal(isRawFilenameTitle('36183'), true);
  assert.equal(isRawFilenameTitle('IMG_20261228'), true);
  assert.equal(isRawFilenameTitle('DSC_0421.JPG'), true);
  assert.equal(isRawFilenameTitle(''), true);
  assert.equal(isRawFilenameTitle('Sunset by the river'), false);
  assert.equal(isRawFilenameTitle('Our Anniversary Dinner'), false);
});

test('getMemoryPolishStatus and countMemoriesNeedingPolish detect unpolished items', () => {
  const raw = makeMemory({ id: '1', title: '36179', caption: '', tags: [] });
  const polished = makeMemory({
    id: '2',
    title: 'Riverbank Smile',
    caption: 'Peaceful afternoon together.',
    tags: ['nature', 'together'],
    albumId: 'alb-1',
  });
  assert.equal(getMemoryPolishStatus(raw).needsPolish, true);
  assert.equal(getMemoryPolishStatus(polished).needsPolish, false);
  assert.equal(countMemoriesNeedingPolish([raw, polished]), 1);
});

test('generateFallbackMemoryCopy returns warm readable copy and normalized tags', () => {
  const mem = makeMemory({
    id: 'v1',
    title: '36183',
    mediaType: 'video',
    location: 'Tanay, Rizal',
    capturedAt: '2026-12-28',
  });
  const copy = generateFallbackMemoryCopy(mem, 0);
  assert.equal(isRawFilenameTitle(copy.title), false);
  assert.match(copy.caption, /Tanay, Rizal/);
  assert.ok(copy.tags.includes('reel'));
  assert.ok(copy.tags.includes('together'));
  assert.ok(copy.tags.includes('2026'));
  assert.ok(copy.tags.includes('tanay'));
});

test('suggestAlbumsFromMemories groups unassigned memories by location, media type, and month', () => {
  const items = [
    makeMemory({ id: '1', location: 'Baguio', capturedAt: '2026-12-28', mediaType: 'photo' }),
    makeMemory({ id: '2', location: 'Baguio', capturedAt: '2026-12-28', mediaType: 'video' }),
    makeMemory({ id: '3', location: '', capturedAt: '2026-12-28', mediaType: 'video' }),
  ];
  const existing: Album[] = [];
  const groups = suggestAlbumsFromMemories(items, existing);
  assert.ok(groups.some((g) => g.title === 'Baguio Chapter' && g.memoryIds.length === 2));
  assert.ok(groups.some((g) => g.title === 'Motion Reels & Laughter' && g.memoryIds.length === 2));
  assert.ok(groups.some((g) => g.title === 'December 2026 Highlights' && g.memoryIds.length === 3));
});

test('buildKeepsakeChapters respects album scope, favorites, and chronological full archive', () => {
  const albums: Album[] = [
    {
      id: 'a1',
      title: 'Mountain Trip',
      description: 'Cold mornings and warm coffee.',
      category: 'travel',
      coverMemoryId: null,
      createdAtMs: Date.parse('2026-12-01'),
      updatedAtMs: Date.parse('2026-12-01'),
    },
  ];
  const items = [
    makeMemory({ id: '1', title: 'Early View', capturedAt: '2026-12-20', albumId: 'a1', isFavorite: true }),
    makeMemory({ id: '2', title: 'Later View', capturedAt: '2026-12-28', albumId: null, isFavorite: false }),
  ];
  const all = buildKeepsakeChapters(items, albums, 'all');
  assert.equal(all.length, 2);
  assert.equal(all[0].title, 'Mountain Trip');
  assert.equal(all[1].title, 'December 2026');

  const favOnly = buildKeepsakeChapters(items, albums, 'favorites');
  assert.equal(favOnly.length, 1);
  assert.equal(favOnly[0].memories.length, 1);
  assert.equal(favOnly[0].memories[0].id, '1');
});

test('generateFallbackTitleSuggestions and generateFallbackCaptionSuggestions return fresh options and honor avoid list', () => {
  const firstTitles = generateFallbackTitleSuggestions({
    mediaType: 'video',
    location: 'Cebu City, PH',
    mood: 'Warm',
    capturedAt: '2026-12-30',
    count: 3,
  });
  assert.equal(firstTitles.length, 3);
  assert.ok(firstTitles.some((t) => t.includes('Cebu City')));

  const secondTitles = generateFallbackTitleSuggestions({
    mediaType: 'video',
    location: 'Cebu City, PH',
    mood: 'Warm',
    capturedAt: '2026-12-30',
    avoid: firstTitles,
    count: 3,
  });
  assert.equal(secondTitles.length, 3);
  assert.ok(secondTitles.every((t) => !firstTitles.includes(t)));

  const captions = generateFallbackCaptionSuggestions({
    mediaType: 'photo',
    location: 'Tagaytay',
    mood: 'Cozy',
    existingTitle: 'Coffee Morning',
    count: 3,
  });
  assert.equal(captions.length, 3);
  assert.ok(captions.every((c) => c.includes('Tagaytay')));
});
