import type { Album, AlbumCategory } from '../types';
import { makeId } from '../utils/archive';

const ALBUMS_KEY_PREFIX = 'jam_junnel_private_albums_v1_';
const ASSIGNMENTS_KEY_PREFIX = 'jam_junnel_private_album_map_v1_';

export interface PrivateAlbumState {
  albums: Album[];
  /** Maps private memory id -> private album id */
  assignments: Record<string, string>;
}

function getStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadPrivateAlbumState(uid: string | null | undefined): PrivateAlbumState {
  if (!uid) return { albums: [], assignments: {} };
  const store = getStorage();
  if (!store) return { albums: [], assignments: {} };
  try {
    const rawAlbums = store.getItem(`${ALBUMS_KEY_PREFIX}${uid}`);
    const rawMap = store.getItem(`${ASSIGNMENTS_KEY_PREFIX}${uid}`);
    const parsedAlbums = rawAlbums ? (JSON.parse(rawAlbums) as Album[]) : [];
    const parsedMap = rawMap ? (JSON.parse(rawMap) as Record<string, string>) : {};
    return {
      albums: Array.isArray(parsedAlbums) ? parsedAlbums : [],
      assignments: parsedMap && typeof parsedMap === 'object' ? parsedMap : {},
    };
  } catch {
    return { albums: [], assignments: {} };
  }
}

export function savePrivateAlbums(uid: string, albums: Album[]): void {
  const store = getStorage();
  if (!store || !uid) return;
  try {
    store.setItem(`${ALBUMS_KEY_PREFIX}${uid}`, JSON.stringify(albums));
  } catch {
    // ignore storage quota errors
  }
}

export function savePrivateAlbumAssignments(uid: string, assignments: Record<string, string>): void {
  const store = getStorage();
  if (!store || !uid) return;
  try {
    store.setItem(`${ASSIGNMENTS_KEY_PREFIX}${uid}`, JSON.stringify(assignments));
  } catch {
    // ignore storage quota errors
  }
}

export function createPrivateAlbumObject(input: {
  title: string;
  description: string;
  category: AlbumCategory;
}): Album {
  const now = Date.now();
  return {
    id: makeId('palb'),
    title: input.title.trim().slice(0, 80),
    description: input.description.trim().slice(0, 240),
    category: input.category,
    coverMemoryId: null,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export function applyPrivateAlbumAssignments<T extends { id: string; albumId: string | null }>(
  memories: T[],
  assignments: Record<string, string>,
  validAlbumIds: Set<string>
): T[] {
  return memories.map((m) => {
    const mapped = assignments[m.id];
    const effective =
      mapped && validAlbumIds.has(mapped)
        ? mapped
        : m.albumId && validAlbumIds.has(m.albumId)
        ? m.albumId
        : null;
    if (effective === m.albumId) return m;
    return { ...m, albumId: effective };
  });
}
