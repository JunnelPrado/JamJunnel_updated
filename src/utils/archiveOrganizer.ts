import type { Album, AlbumCategory, Memory } from '../types';

export interface SuggestedAlbumGroup {
  id: string;
  title: string;
  description: string;
  category: AlbumCategory;
  reason: string;
  memoryIds: string[];
  memories: Memory[];
}

export interface MemoryCopySuggestion {
  memoryId: string;
  title: string;
  caption: string;
  tags: string[];
  selected: boolean;
  source: 'ai' | 'smart-fallback';
}

export interface KeepsakeChapter {
  id: string;
  title: string;
  subtitle: string;
  memories: Memory[];
}

const RAW_FILENAME_PATTERN =
  /^(?:\d{3,}|(?:img|dsc|pxl|vid|mov|dji|mvimg|screenshot|photo|image|video|snap|wa)[_\-\s]?\d[\w\-]*|[0-9a-f]{8}-[0-9a-f]{4}-|[a-z]{0,3}\d{6,})(?:\.[a-z0-9]{2,4})?$/i;

export function isRawFilenameTitle(title: string): boolean {
  const trimmed = title.trim();
  if (!trimmed) return true;
  if (trimmed.length <= 2) return true;
  return RAW_FILENAME_PATTERN.test(trimmed);
}

export interface MemoryPolishStatus {
  needsTitle: boolean;
  needsCaption: boolean;
  needsTags: boolean;
  needsAlbum: boolean;
  needsPolish: boolean;
}

export function getMemoryPolishStatus(memory: Memory): MemoryPolishStatus {
  const needsTitle = isRawFilenameTitle(memory.title);
  const needsCaption = !memory.caption || !memory.caption.trim();
  const needsTags = !memory.tags || memory.tags.length === 0;
  const needsAlbum = !memory.albumId;
  return {
    needsTitle,
    needsCaption,
    needsTags,
    needsAlbum,
    needsPolish: needsTitle || needsCaption || needsTags,
  };
}

export function countMemoriesNeedingPolish(memories: Memory[]): number {
  return memories.reduce((count, m) => count + (getMemoryPolishStatus(m).needsPolish ? 1 : 0), 0);
}

function formatMonthYear(isoDate?: string): string {
  if (!isoDate) return '';
  const dt = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function formatFriendlyDay(isoDate?: string): string {
  if (!isoDate) return 'Our Day';
  const dt = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return 'Our Day';
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const PHOTO_TITLE_TEMPLATES = [
  'Quiet Moment Together',
  'Warm Light & Smiles',
  'A Little Piece of Us',
  'Golden Hour Pause',
  'Sweet Everyday Magic',
  'Right Where We Belong',
  'Soft Laughter, Good Days',
  'Held Close in Memory',
];

const VIDEO_TITLE_TEMPLATES = [
  'A Moment in Motion',
  'Laughter Caught on Tape',
  'Living This Day Again',
  'Little Reel of Joy',
];

const PHOTO_CAPTION_TEMPLATES = [
  'One of those calm, happy moments we never want to forget.',
  'Saved for the days we want to smile and remember how warm this felt.',
  'No grand plans needed—just good company and a memory worth keeping.',
  'A gentle snapshot from a chapter we will always hold close.',
];

const VIDEO_CAPTION_TEMPLATES = [
  'A short clip that brings the sound, laughter, and warmth right back.',
  'Press play whenever we want to step back into this happy moment.',
];

export function generateFallbackMemoryCopy(memory: Memory, index = 0): {
  title: string;
  caption: string;
  tags: string[];
} {
  const isVideo = memory.mediaType === 'video';
  const dayLabel = formatFriendlyDay(memory.capturedAt);
  const place = (memory.location || '').trim();
  const baseTitles = isVideo ? VIDEO_TITLE_TEMPLATES : PHOTO_TITLE_TEMPLATES;
  const baseCaptions = isVideo ? VIDEO_CAPTION_TEMPLATES : PHOTO_CAPTION_TEMPLATES;

  const pickedTitle = place
    ? `${baseTitles[index % baseTitles.length]} · ${place.split(',')[0].trim()}`
    : `${baseTitles[index % baseTitles.length]} (${dayLabel})`;

  const pickedCaption = place
    ? `${baseCaptions[index % baseCaptions.length]} Captured in ${place}.`
    : baseCaptions[index % baseCaptions.length];

  const tags = new Set<string>(memory.tags || []);
  tags.add('together');
  tags.add(isVideo ? 'reel' : 'snapshot');
  if (memory.capturedAt && memory.capturedAt.length >= 4) {
    tags.add(memory.capturedAt.slice(0, 4));
  }
  if (place) {
    const slug = place
      .split(',')[0]
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (slug && slug.length >= 2) tags.add(slug);
  }
  if (memory.mood) {
    tags.add(memory.mood.toLowerCase().replace(/[^a-z0-9]+/g, ''));
  }

  return {
    title: pickedTitle.slice(0, 80),
    caption: pickedCaption.slice(0, 260),
    tags: Array.from(tags).filter(Boolean).slice(0, 6),
  };
}

export interface LocalCopySuggestionInput {
  mediaType?: 'photo' | 'video';
  location?: string;
  mood?: string;
  capturedAt?: string;
  existingTitle?: string;
  avoid?: string[];
  count?: number;
}

export function generateFallbackTitleSuggestions(input: LocalCopySuggestionInput): string[] {
  const isVideo = input.mediaType === 'video';
  const placeShort = (input.location || '').split(',')[0].trim();
  const moodClean = (input.mood || '').trim();
  const dayLabel = formatFriendlyDay(input.capturedAt);
  const avoidSet = new Set((input.avoid || []).map((s) => s.trim().toLowerCase()));
  const count = Math.max(1, Math.min(6, input.count ?? 4));

  const pool: string[] = isVideo
    ? [
        ...VIDEO_TITLE_TEMPLATES,
        'Motion & Warm Memories',
        'Captured in Good Company',
        'Unfiltered Joy on Film',
        'A Day Worth Replaying',
      ]
    : [
        ...PHOTO_TITLE_TEMPLATES,
        'Simple Joy, Kept Forever',
        'Little Chapter of Grace',
        'Side by Side Today',
        'Sunlight & Familiar Smiles',
      ];

  const decorated = pool.flatMap((base) => {
    const variants: string[] = [];
    if (placeShort) variants.push(`${base} · ${placeShort}`);
    if (moodClean && placeShort) variants.push(`${moodClean} Afternoon in ${placeShort}`);
    else if (moodClean) variants.push(`${moodClean} Day · ${base}`);
    variants.push(`${base} (${dayLabel})`);
    variants.push(base);
    return variants;
  });

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const item of decorated) {
    const clean = item.trim().slice(0, 80);
    const key = clean.toLowerCase();
    if (!clean || seen.has(key) || avoidSet.has(key)) continue;
    seen.add(key);
    unique.push(clean);
    if (unique.length >= count) break;
  }

  if (unique.length === 0) {
    return pool.slice(0, count);
  }
  return unique;
}

export function generateFallbackCaptionSuggestions(input: LocalCopySuggestionInput): string[] {
  const isVideo = input.mediaType === 'video';
  const place = (input.location || '').trim();
  const moodClean = (input.mood || '').trim().toLowerCase();
  const titleClean = (input.existingTitle || '').trim();
  const usableTitle = titleClean && !isRawFilenameTitle(titleClean) ? titleClean : '';
  const avoidSet = new Set((input.avoid || []).map((s) => s.trim().toLowerCase()));
  const count = Math.max(1, Math.min(5, input.count ?? 3));

  const bases = isVideo
    ? [
        ...VIDEO_CAPTION_TEMPLATES,
        'Keeping the rhythm, smiles, and little sounds of this day close.',
        'Some memories are meant to stay in motion—grateful we caught this one.',
      ]
    : [
        ...PHOTO_CAPTION_TEMPLATES,
        'Little moments like this turn ordinary days into favorite stories.',
        'Tucked away safely here so we can always smile back on this feeling.',
      ];

  const candidates = bases.map((line) => {
    const parts = [line];
    if (place) parts.push(`Captured in ${place}.`);
    else if (usableTitle) parts.push(`Remembering "${usableTitle}".`);
    if (moodClean && !line.toLowerCase().includes(moodClean)) {
      parts.push(`A ${moodClean} chapter worth keeping.`);
    }
    return parts.join(' ').trim().slice(0, 260);
  });

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    const key = c.toLowerCase();
    if (seen.has(key) || avoidSet.has(key)) continue;
    seen.add(key);
    unique.push(c);
    if (unique.length >= count) break;
  }

  return unique.length > 0 ? unique : candidates.slice(0, count);
}

export function suggestAlbumsFromMemories(
  memories: Memory[],
  existingAlbums: Album[]
): SuggestedAlbumGroup[] {
  const existingTitles = new Set(existingAlbums.map((a) => a.title.trim().toLowerCase()));
  const unassigned = memories.filter((m) => !m.albumId);
  if (unassigned.length === 0) return [];

  const suggestions: SuggestedAlbumGroup[] = [];

  // 1. Group by shared location (2+ unassigned items)
  const byLocation = new Map<string, Memory[]>();
  for (const m of unassigned) {
    const loc = (m.location || '').trim();
    if (!loc) continue;
    const key = loc.toLowerCase();
    const list = byLocation.get(key) || [];
    list.push(m);
    byLocation.set(key, list);
  }
  for (const [, group] of byLocation) {
    if (group.length < 2) continue;
    const label = group[0].location.trim();
    const title = `${label} Chapter`;
    if (existingTitles.has(title.toLowerCase())) continue;
    suggestions.push({
      id: `loc-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      title,
      description: `All ${group.length} treasured moments captured around ${label}.`,
      category: 'travel',
      reason: `Grouped by location (${label})`,
      memoryIds: group.map((m) => m.id),
      memories: group,
    });
  }

  // 2. Group videos & reels (2+ unassigned videos)
  const unassignedVideos = unassigned.filter((m) => m.mediaType === 'video');
  if (unassignedVideos.length >= 2 && !existingTitles.has('motion reels & laughter')) {
    suggestions.push({
      id: 'media-videos',
      title: 'Motion Reels & Laughter',
      description: `A warm collection of ${unassignedVideos.length} short clips and moving memories.`,
      category: 'video-reels',
      reason: 'Grouped by videos & reels',
      memoryIds: unassignedVideos.map((m) => m.id),
      memories: unassignedVideos,
    });
  }

  // 3. Group by month & year chapter (2+ unassigned items)
  const byMonth = new Map<string, Memory[]>();
  for (const m of unassigned) {
    const monthLabel = formatMonthYear(m.capturedAt);
    if (!monthLabel) continue;
    const list = byMonth.get(monthLabel) || [];
    list.push(m);
    byMonth.set(monthLabel, list);
  }
  for (const [monthLabel, group] of byMonth) {
    if (group.length < 2) continue;
    const title = `${monthLabel} Highlights`;
    if (existingTitles.has(title.toLowerCase())) continue;
    suggestions.push({
      id: `month-${monthLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      title,
      description: `${group.length} photos and clips from ${monthLabel}, gathered together as one chapter.`,
      category: 'everyday',
      reason: `Grouped by date (${monthLabel})`,
      memoryIds: group.map((m) => m.id),
      memories: group,
    });
  }

  // 4. Group starred favorites if unassigned (2+ favorites)
  const unassignedFavs = unassigned.filter((m) => m.isFavorite);
  if (unassignedFavs.length >= 2 && !existingTitles.has('our favorites')) {
    suggestions.push({
      id: 'favorites',
      title: 'Our Favorites',
      description: `Our ${unassignedFavs.length} most-loved snapshots gathered in one keepsake album.`,
      category: 'milestones',
      reason: 'Grouped by starred favorites',
      memoryIds: unassignedFavs.map((m) => m.id),
      memories: unassignedFavs,
    });
  }

  return suggestions.slice(0, 4);
}

export type KeepsakeScope = 'all' | 'favorites' | string;

export function buildKeepsakeChapters(
  memories: Memory[],
  albums: Album[],
  scope: KeepsakeScope
): KeepsakeChapter[] {
  const sortChrono = (list: Memory[]) =>
    [...list].sort((a, b) => (a.capturedAt || '').localeCompare(b.capturedAt || ''));

  const onlyPhotosAndPosters = memories.filter(
    (m) => m.mediaType === 'photo' || Boolean(m.hasCloudThumb || m.assetKey)
  );
  const pool = onlyPhotosAndPosters.length > 0 ? onlyPhotosAndPosters : memories;

  if (scope === 'favorites') {
    const favs = sortChrono(pool.filter((m) => m.isFavorite));
    if (favs.length === 0) return [];
    return [
      {
        id: 'favorites',
        title: 'Starred Favorites',
        subtitle: `${favs.length} treasured ${favs.length === 1 ? 'moment' : 'moments'} we love most`,
        memories: favs,
      },
    ];
  }

  if (scope !== 'all') {
    const album = albums.find((a) => a.id === scope);
    if (!album) return [];
    const items = sortChrono(pool.filter((m) => m.albumId === album.id));
    if (items.length === 0) return [];
    return [
      {
        id: album.id,
        title: album.title,
        subtitle: album.description || `${items.length} memories from this chapter`,
        memories: items,
      },
    ];
  }

  // Full archive: group by album first, then remaining by month/year
  const chapters: KeepsakeChapter[] = [];
  const usedIds = new Set<string>();

  for (const album of albums) {
    const items = sortChrono(pool.filter((m) => m.albumId === album.id));
    if (items.length === 0) continue;
    items.forEach((m) => usedIds.add(m.id));
    chapters.push({
      id: album.id,
      title: album.title,
      subtitle: album.description || `${items.length} saved memories`,
      memories: items,
    });
  }

  const remaining = sortChrono(pool.filter((m) => !usedIds.has(m.id)));
  if (remaining.length > 0) {
    const byMonth = new Map<string, Memory[]>();
    for (const m of remaining) {
      const label = formatMonthYear(m.capturedAt) || 'Collected Moments';
      const list = byMonth.get(label) || [];
      list.push(m);
      byMonth.set(label, list);
    }
    for (const [label, items] of byMonth) {
      chapters.push({
        id: `chapter-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        title: label,
        subtitle: `${items.length} cherished ${items.length === 1 ? 'memory' : 'memories'}`,
        memories: items,
      });
    }
  }

  return chapters;
}
