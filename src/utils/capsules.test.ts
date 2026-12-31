import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysIso,
  addYearsIso,
  createCapsuleFromDraft,
  filterAndSortCapsules,
  formatCountdownLabel,
  getAuthorInitials,
  getCapsuleCounts,
  getCapsuleProgressPct,
  getCapsuleStatus,
  getDaysRemaining,
  parseCapsulesStorage,
  validateCapsuleDraft,
} from './capsules';
import type { MemoryCapsule } from '../types';

const TODAY = '2026-12-30';

test('date arithmetic handles leap years and month boundaries', () => {
  assert.equal(addDaysIso('2026-12-30', 3), '2027-01-02');
  assert.equal(addYearsIso('2024-02-29', 1), '2025-02-28');
  assert.equal(getDaysRemaining('2027-01-01', TODAY), 2);
  assert.equal(getDaysRemaining('2026-12-25', TODAY), -5);
});

test('capsule status transitions between sealed, ready, and opened', () => {
  assert.equal(getCapsuleStatus({ unlockDate: '2027-06-15', openedAtMs: null }, TODAY), 'sealed');
  assert.equal(getCapsuleStatus({ unlockDate: '2026-12-30', openedAtMs: null }, TODAY), 'ready');
  assert.equal(getCapsuleStatus({ unlockDate: '2026-12-25', openedAtMs: null }, TODAY), 'ready');
  assert.equal(
    getCapsuleStatus({ unlockDate: '2027-06-15', openedAtMs: 1767052800000 }, TODAY),
    'opened'
  );
});

test('progress percentage clamps cleanly between 0 and 100', () => {
  assert.equal(
    getCapsuleProgressPct({ createdDate: '2026-01-01', unlockDate: '2026-12-31', openedAtMs: null }, '2026-07-02'),
    50
  );
  assert.equal(
    getCapsuleProgressPct({ createdDate: '2026-12-31', unlockDate: '2027-06-30', openedAtMs: null }, TODAY),
    0
  );
  assert.equal(
    getCapsuleProgressPct({ createdDate: '2025-01-01', unlockDate: '2026-12-25', openedAtMs: null }, TODAY),
    100
  );
});

test('countdown labels stay readable across ranges', () => {
  assert.equal(formatCountdownLabel({ unlockDate: '2026-12-30', openedAtMs: null }, TODAY), 'Ready to unseal');
  assert.equal(formatCountdownLabel({ unlockDate: '2026-12-31', openedAtMs: null }, TODAY), 'Unlocks tomorrow');
  assert.equal(formatCountdownLabel({ unlockDate: '2027-01-13', openedAtMs: null }, TODAY), '14 days left');
  assert.equal(formatCountdownLabel({ unlockDate: '2027-06-15', openedAtMs: null }, TODAY), '5 months left');
  assert.equal(formatCountdownLabel({ unlockDate: '2028-12-30', openedAtMs: null }, TODAY), '2 years left');
  assert.equal(formatCountdownLabel({ unlockDate: '2027-06-15', openedAtMs: 123 }, TODAY), 'Opened');
});

test('validateCapsuleDraft rejects empty required fields and oversized attachments', () => {
  const base = {
    title: 'Note to Us',
    author: 'Jamaica & Junnel',
    occasion: 'Anniversary',
    message: 'Remember this sunset.',
    unlockDate: '2027-12-30',
    memoryIds: ['m1'],
    sealColor: 'cobalt' as const,
    paperTone: 'ivory' as const,
  };
  assert.equal(validateCapsuleDraft(base), null);
  assert.match(validateCapsuleDraft({ ...base, title: '  ' }) || '', /title/i);
  assert.match(validateCapsuleDraft({ ...base, message: '' }) || '', /letter/i);
  assert.match(validateCapsuleDraft({ ...base, unlockDate: 'bad' }) || '', /date/i);
  assert.match(
    validateCapsuleDraft({ ...base, memoryIds: ['a', 'b', 'c', 'd', 'e'] }) || '',
    /up to 4/i
  );
});

test('filtering and sorting puts ready capsules first, then sealed, then opened', () => {
  const opened = createCapsuleFromDraft(
    {
      title: 'Opened',
      author: 'Jamaica',
      occasion: 'Origin',
      message: 'Hi',
      unlockDate: '2025-01-01',
      memoryIds: [],
      sealColor: 'amber',
      paperTone: 'white',
    },
    { todayIso: '2024-01-01', nowMs: 100 }
  );
  opened.openedAtMs = 500;

  const sealed = createCapsuleFromDraft(
    {
      title: 'Sealed Later',
      author: 'Junnel',
      occasion: 'Trip',
      message: 'Pack bags',
      unlockDate: '2028-05-01',
      memoryIds: [],
      sealColor: 'forest',
      paperTone: 'midnight',
    },
    { todayIso: TODAY, nowMs: 200 }
  );

  const ready: MemoryCapsule = {
    ...sealed,
    id: 'cap_ready',
    title: 'Ready Now',
    unlockDate: '2026-12-20',
    openedAtMs: null,
  };

  const ordered = filterAndSortCapsules([opened, sealed, ready], 'all', '', TODAY);
  assert.deepEqual(
    ordered.map((c) => c.title),
    ['Ready Now', 'Sealed Later', 'Opened']
  );

  assert.deepEqual(getCapsuleCounts([opened, sealed, ready], TODAY), {
    all: 3,
    sealed: 1,
    ready: 1,
    opened: 1,
  });

  const roundTrip = parseCapsulesStorage(JSON.stringify([{ ...ordered[0], language: 'bisaya', musicMood: 'lofi' }, ...ordered.slice(1)]));
  assert.equal(roundTrip?.length, 3);
  assert.equal(roundTrip?.[0].language, 'bisaya');
  assert.equal(roundTrip?.[0].musicMood, 'lofi');
  assert.equal(parseCapsulesStorage('not-json'), null);
});

test('author initials handle couples and single names', () => {
  assert.equal(getAuthorInitials('Jamaica & Junnel'), 'JJ');
  assert.equal(getAuthorInitials('Jamaica'), 'JA');
});

import {
  CAPSULE_LANGUAGES,
  applyCapsuleMessageSuggestion,
  canManageCapsules,
  normalizeCapsuleLanguage,
} from './capsules';

test('only authorized admins can manage capsules', () => {
  assert.equal(canManageCapsules(true), true);
  assert.equal(canManageCapsules(false), false);
  assert.equal(canManageCapsules(null), false);
  assert.equal(canManageCapsules(undefined), false);
});

test('capsule language helpers support english, korean, tagalog, and bisaya', () => {
  assert.deepEqual(
    CAPSULE_LANGUAGES.map((l) => l.id),
    ['english', 'korean', 'tagalog', 'bisaya']
  );
  assert.equal(normalizeCapsuleLanguage('korean'), 'korean');
  assert.equal(normalizeCapsuleLanguage('tagalog'), 'tagalog');
  assert.equal(normalizeCapsuleLanguage('bisaya'), 'bisaya');
  assert.equal(normalizeCapsuleLanguage('unknown'), 'english');
  assert.equal(
    applyCapsuleMessageSuggestion('First paragraph.', 'Second paragraph.', 'append'),
    'First paragraph.\n\nSecond paragraph.'
  );
  assert.equal(
    applyCapsuleMessageSuggestion('Old text', 'Fresh note', 'replace'),
    'Fresh note'
  );
});

import { buildPublicCapsulePayload, mergeCapsuleSecrets } from './capsules';
import {
  clampVolume,
  formatVoiceDuration,
  getMoodMeta,
  getMoodViralSearchQuery,
  makeCapsuleHeartDocId,
  normalizeCapsuleMusicMood,
} from './capsuleAudio';

test('buildPublicCapsulePayload strictly hides sealed message text until unsealed', () => {
  const sealed = createCapsuleFromDraft(
    {
      title: 'Private Letter',
      author: 'Jamaica & Junnel',
      occasion: 'Anniversary',
      message: 'Super private love letter',
      unlockDate: '2028-12-28',
      memoryIds: [],
      sealColor: 'cobalt',
      paperTone: 'ivory',
      language: 'bisaya',
      musicMood: 'piano',
    },
    { todayIso: '2026-12-30', nowMs: 1700000000000 }
  );
  const publicSealed = buildPublicCapsulePayload(sealed, 1700000000000);
  assert.equal(publicSealed.message, '');
  assert.equal(publicSealed.openedAtMs, null);
  assert.equal(publicSealed.language, 'bisaya');
  assert.equal(publicSealed.musicMood, 'piano');

  const opened = { ...sealed, openedAtMs: 1700000100000 };
  const publicOpened = buildPublicCapsulePayload(opened, 1700000100000);
  assert.equal(publicOpened.message, 'Super private love letter');
  assert.equal(publicOpened.openedAtMs, 1700000100000);
});

test('mergeCapsuleSecrets only fills messages when admin secrets are provided', () => {
  const sealed = {
    ...createCapsuleFromDraft(
      {
        title: 'Secret Note',
        author: 'Jamaica & Junnel',
        occasion: 'Future Note',
        message: '',
        unlockDate: '2028-01-01',
        memoryIds: [],
        sealColor: 'cobalt',
        paperTone: 'ivory',
      },
      { todayIso: '2026-12-30', nowMs: 1700000000000 }
    ),
    id: 'cap_1',
  };
  const withoutSecrets = mergeCapsuleSecrets([sealed], {});
  assert.equal(withoutSecrets[0].message, '');
  const withSecrets = mergeCapsuleSecrets([sealed], { cap_1: 'Secret inside' });
  assert.equal(withSecrets[0].message, 'Secret inside');
});

test('capsule audio and heart helpers normalize inputs cleanly', () => {
  assert.equal(normalizeCapsuleMusicMood('rain'), 'rain');
  assert.equal(normalizeCapsuleMusicMood('acoustic'), 'acoustic');
  assert.equal(normalizeCapsuleMusicMood('lofi'), 'lofi');
  assert.equal(normalizeCapsuleMusicMood('invalid'), 'none');
  assert.equal(getMoodMeta('lofi').label, 'Lo-Fi Romance');
  assert.equal(getMoodMeta('acoustic').label, 'Acoustic Guitar');
  assert.equal(getMoodMeta('rain').label, 'Gentle Rain');
  assert.match(getMoodViralSearchQuery('acoustic'), /acoustic/i);
  assert.match(getMoodViralSearchQuery('none'), /viral|acoustic/i);
  assert.equal(clampVolume(-0.5), 0);
  assert.equal(clampVolume(1.7), 1);
  assert.equal(clampVolume(0.4), 0.4);
  assert.equal(clampVolume(Number.NaN, 0.55), 0.55);
  assert.equal(formatVoiceDuration(0), '0:00');
  assert.equal(formatVoiceDuration(29.4), '0:29');
  assert.equal(formatVoiceDuration(65), '1:05');
  assert.equal(makeCapsuleHeartDocId('cap-1', 'v_abc123'), 'cap-1__v_abc123');
});

import {
  buildConfettiPalette,
  generateConfettiParticles,
  getCelebrationDurationMs,
  getCelebrationParticleCount,
  stepConfettiParticle,
} from './capsuleCelebration';

test('capsule confetti celebration generates distinct palettes and counts for unlock vs open', () => {
  const cobaltPalette = buildConfettiPalette('cobalt');
  const burgundyPalette = buildConfettiPalette('burgundy');
  assert.ok(cobaltPalette.includes('#1E40AF'));
  assert.ok(burgundyPalette.includes('#881337'));
  assert.ok(cobaltPalette.length >= 4);

  const unlockCount = getCelebrationParticleCount('unlock');
  const openCount = getCelebrationParticleCount('open');
  assert.ok(unlockCount > openCount);
  assert.ok(getCelebrationDurationMs('unlock') > getCelebrationDurationMs('open'));

  const unlockParticles = generateConfettiParticles({
    mode: 'unlock',
    width: 1280,
    height: 800,
    sealColor: 'burgundy',
    seed: 42,
  });
  assert.equal(unlockParticles.length, unlockCount);
  assert.ok(unlockParticles.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));

  const sample = { ...unlockParticles[0] };
  const startY = sample.y;
  assert.equal(stepConfettiParticle(sample, 0.016), true);
  assert.ok(sample.life > 0);
  assert.notEqual(sample.y, startY);

  sample.life = sample.maxLife;
  assert.equal(stepConfettiParticle(sample, 0.016), false);
});

