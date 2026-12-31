import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canEditPublicAnniversaries,
  computeMilestoneCountdown,
  formatCompactCountdown,
  formatYearsMilestoneLabel,
  normalizeAnniversaryConfig,
  selectFeaturedMilestone,
  validateAnniversaryMilestone,
} from './anniversary';
import {
  computePersonalCountdown,
  formatPersonalCompact,
  getPersonalAnniversaryStorageKey,
  selectPersonalFeatured,
} from './personalAnniversaries';
import {
  buildPersonalTimeMachineSnapshot,
  shouldHideLocationAndCapsules,
  stripMemoryLocation,
} from './personalTimeMachine';
import type { Memory } from '../types';

test('anniversary countdown handles recurring yearly dates, leap years, and today detection', () => {
  const now = new Date(2026, 11, 30, 12, 0, 0, 0); // Dec 30, 2026 noon local
  const ny = computeMilestoneCountdown({ date: '2025-01-01', recurring: true }, now);
  assert.equal(ny.isToday, false);
  assert.equal(ny.isPast, false);
  assert.equal(ny.days, 1);
  assert.equal(ny.hours, 12);
  assert.equal(ny.yearsCompleted, 2);
  assert.equal(formatCompactCountdown(ny), '1d 12h 00m');
  assert.equal(formatYearsMilestoneLabel(2), '2nd anniversary');

  const todayMs = computeMilestoneCountdown({ date: '2024-12-30', recurring: true }, now);
  assert.equal(todayMs.isToday, true);
  assert.equal(formatCompactCountdown(todayMs), 'Today!');

  const leapMs = computeMilestoneCountdown({ date: '2024-02-29', recurring: true }, new Date(2027, 0, 1));
  assert.equal(leapMs.nextDateIso, '2027-02-28');
  assert.equal(leapMs.isPast, false);

  const pastOneTime = computeMilestoneCountdown({ date: '2025-05-01', recurring: false }, now);
  assert.equal(pastOneTime.isPast, true);
  assert.equal(formatCompactCountdown(pastOneTime), 'Milestone passed');
});

test('selectFeaturedMilestone prioritizes pinned, then today, then nearest upcoming', () => {
  const now = new Date(2026, 11, 30, 12, 0, 0);
  const picked = selectFeaturedMilestone(
    [
      { id: 'far', title: 'Summer Trip', date: '2027-08-10', recurring: false },
      { id: 'near', title: 'New Year', date: '2027-01-01', recurring: true },
      { id: 'pin', title: 'Pinned Anniversary', date: '2027-06-14', recurring: true, pinned: true },
    ],
    now
  );
  assert.equal(picked?.milestone.id, 'pin');
});

test('only authorized admins can edit public anniversaries and validation rejects bad inputs', () => {
  assert.equal(canEditPublicAnniversaries(true), true);
  assert.equal(canEditPublicAnniversaries(false), false);
  assert.equal(canEditPublicAnniversaries(null), false);
  assert.equal(validateAnniversaryMilestone({ title: 'Our Day', date: '2026-06-14' }), null);
  assert.match(validateAnniversaryMilestone({ title: '  ', date: '2026-06-14' }) || '', /title/i);
  assert.match(validateAnniversaryMilestone({ title: 'Bad', date: 'nope' }) || '', /date/i);

  const cfg = normalizeAnniversaryConfig({
    enabled: true,
    coupleLabel: 'Jamaica & Junnel',
    milestonesJson: JSON.stringify([
      { id: 'a1', title: 'First Date', date: '2024-02-14', recurring: true, accent: 'rose' },
      { id: 'bad', title: '', date: 'invalid' },
    ]),
  });
  assert.equal(cfg.milestones.length, 1);
  assert.equal(cfg.milestones[0].id, 'a1');
});

test('personal non-admin countdown uses isolated per-UID storage keys', () => {
  assert.notEqual(
    getPersonalAnniversaryStorageKey('user_alpha'),
    getPersonalAnniversaryStorageKey('user_beta')
  );
  assert.ok(getPersonalAnniversaryStorageKey('user_alpha').includes('user_alpha'));

  const now = new Date(2026, 11, 30, 10, 0, 0);
  const cd = computePersonalCountdown({ date: '2027-01-02', recurring: false }, now);
  assert.equal(cd.days, 2);
  assert.equal(formatPersonalCompact(cd), '2d 14h');

  const feat = selectPersonalFeatured(
    [{ id: 'p1', title: 'Birthday', date: '2027-01-02', recurring: true, createdAtMs: 1 }],
    now
  );
  assert.equal(feat?.item.title, 'Birthday');
});

test('personal Time Machine strips location and hides capsules/location for non-admin members', () => {
  assert.equal(shouldHideLocationAndCapsules({ isAuthorizedAdmin: true, isSignedInMember: true }), false);
  assert.equal(shouldHideLocationAndCapsules({ isAuthorizedAdmin: false, isSignedInMember: true }), true);
  assert.equal(shouldHideLocationAndCapsules({ isAuthorizedAdmin: false, isSignedInMember: false }), false);

  const mem: Memory = {
    id: 'm1',
    title: 'Coffee Morning',
    caption: 'Quiet cup',
    mediaType: 'photo',
    mimeType: 'image/jpeg',
    capturedAt: '2025-12-30',
    location: 'Cebu City',
    mood: 'Calm',
    albumId: null,
    tags: [],
    personIds: [],
    faces: [],
    isFavorite: false,
    durationSec: 0,
    sizeBytes: 1000,
    width: 800,
    height: 600,
    assetKey: 'test',
    cloudSynced: true,
    checksum: 'abc',
    createdAtMs: 1,
    updatedAtMs: 1,
  };
  assert.equal(stripMemoryLocation(mem).location, '');
  const snap = buildPersonalTimeMachineSnapshot([mem], '2026-12-30');
  assert.equal(snap.totalDated, 1);
  assert.equal(snap.onThisDay.length, 1);
  assert.equal(snap.onThisDay[0].yearsAgo, 1);
  assert.equal(snap.onThisDay[0].memory.location, '');
  assert.deepEqual(snap.years, [2025]);
});
