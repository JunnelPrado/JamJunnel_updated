export type ReactionKind = 'heart' | 'sparkle' | 'smile';

export interface MemoryReactionEntry {
  hearted: boolean;
  reactions: ReactionKind[];
  updatedAtMs: number;
}

export type ReactionsStore = Record<string, MemoryReactionEntry>;

export const REACTIONS_STORAGE_KEY = 'jam_junnel_public_reactions_v1';

export const REACTION_OPTIONS: ReadonlyArray<{
  kind: ReactionKind;
  emoji: string;
  label: string;
}> = [
  { kind: 'heart', emoji: '❤️', label: 'Heart' },
  { kind: 'sparkle', emoji: '✨', label: 'Love it' },
  { kind: 'smile', emoji: '😊', label: 'Smile' },
];

export function emptyReactionEntry(): MemoryReactionEntry {
  return { hearted: false, reactions: [], updatedAtMs: 0 };
}

export function toggleMemoryHeart(
  store: ReactionsStore,
  memoryId: string,
  nowMs: number = Date.now()
): ReactionsStore {
  const prev = store[memoryId] || emptyReactionEntry();
  const nextHearted = !prev.hearted;
  const nextReactions: ReactionKind[] = nextHearted
    ? prev.reactions.includes('heart')
      ? prev.reactions
      : [...prev.reactions, 'heart']
    : prev.reactions.filter((r) => r !== 'heart');

  const next: ReactionsStore = { ...store };
  if (!nextHearted && nextReactions.length === 0) {
    delete next[memoryId];
  } else {
    next[memoryId] = {
      hearted: nextHearted,
      reactions: nextReactions,
      updatedAtMs: nowMs,
    };
  }
  return next;
}

export function toggleMemoryReaction(
  store: ReactionsStore,
  memoryId: string,
  kind: ReactionKind,
  nowMs: number = Date.now()
): ReactionsStore {
  const prev = store[memoryId] || emptyReactionEntry();
  const exists = prev.reactions.includes(kind);
  const nextReactions = exists
    ? prev.reactions.filter((r) => r !== kind)
    : [...prev.reactions, kind];
  const nextHearted = kind === 'heart' ? !exists : prev.hearted;

  const next: ReactionsStore = { ...store };
  if (!nextHearted && nextReactions.length === 0) {
    delete next[memoryId];
  } else {
    next[memoryId] = {
      hearted: nextHearted,
      reactions: nextReactions,
      updatedAtMs: nowMs,
    };
  }
  return next;
}

export function parseReactionsStore(raw: string | null | undefined): ReactionsStore {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: ReactionsStore = {};
    for (const [id, val] of Object.entries(parsed as Record<string, any>)) {
      if (!val || typeof val !== 'object') continue;
      const reactions = Array.isArray(val.reactions)
        ? val.reactions.filter((r: any): r is ReactionKind =>
            r === 'heart' || r === 'sparkle' || r === 'smile'
          )
        : [];
      const hearted = Boolean(val.hearted || reactions.includes('heart'));
      if (hearted || reactions.length > 0) {
        out[id] = {
          hearted,
          reactions: hearted && !reactions.includes('heart') ? ['heart', ...reactions] : reactions,
          updatedAtMs: Number.isFinite(val.updatedAtMs) ? Number(val.updatedAtMs) : 0,
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function loadReactionsStore(): ReactionsStore {
  try {
    return parseReactionsStore(localStorage.getItem(REACTIONS_STORAGE_KEY));
  } catch {
    return {};
  }
}

export function saveReactionsStore(store: ReactionsStore): void {
  try {
    localStorage.setItem(REACTIONS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function pickRandomMemory<T extends { memory: { id: string } }>(
  items: readonly T[],
  excludeId?: string | null,
  rng: () => number = Math.random
): T | null {
  if (items.length === 0) return null;
  if (items.length === 1) return items[0];
  const pool = excludeId ? items.filter((item) => item.memory.id !== excludeId) : items;
  const source = pool.length > 0 ? pool : items;
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * source.length);
  return source[idx] || source[0];
}
