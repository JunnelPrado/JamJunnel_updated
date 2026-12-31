import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyPrivateAlbumAssignments,
  createPrivateAlbumObject,
} from './privateAlbums.ts';

describe('privateAlbums pure helpers', () => {
  it('creates normalized private album objects with unique ids', () => {
    const a = createPrivateAlbumObject({
      title: '  Weekend Beach Trip  ',
      description: '  Golden hour photos  ',
      category: 'travel',
    });
    const b = createPrivateAlbumObject({
      title: 'Home Moments',
      description: '',
      category: 'everyday',
    });

    assert.ok(a.id.startsWith('palb_'));
    assert.notEqual(a.id, b.id);
    assert.equal(a.title, 'Weekend Beach Trip');
    assert.equal(a.description, 'Golden hour photos');
    assert.equal(a.category, 'travel');
    assert.equal(a.coverMemoryId, null);
  });

  it('applies valid private album assignments and clears deleted album ids', () => {
    const memories = [
      { id: 'm1', albumId: null },
      { id: 'm2', albumId: 'deleted-album' },
      { id: 'm3', albumId: 'a1' },
    ];
    const validIds = new Set(['a1', 'a2']);
    const assignments = { m1: 'a2', m2: 'deleted-album' };

    const result = applyPrivateAlbumAssignments(memories, assignments, validIds);
    assert.equal(result[0].albumId, 'a2');
    assert.equal(result[1].albumId, null);
    assert.equal(result[2].albumId, 'a1');
  });
});
