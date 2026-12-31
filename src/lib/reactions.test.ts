import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseReactionsStore,
  pickRandomMemory,
  toggleMemoryHeart,
  toggleMemoryReaction,
} from './reactions.ts';

describe('visitor reactions store', () => {
  it('toggles hearts and reactions cleanly and prunes empty entries', () => {
    let store = toggleMemoryHeart({}, 'mem_1', 100);
    assert.equal(store.mem_1?.hearted, true);
    assert.deepEqual(store.mem_1?.reactions, ['heart']);

    store = toggleMemoryReaction(store, 'mem_1', 'sparkle', 200);
    assert.deepEqual(store.mem_1?.reactions, ['heart', 'sparkle']);
    assert.equal(store.mem_1?.hearted, true);

    store = toggleMemoryHeart(store, 'mem_1', 300);
    assert.equal(store.mem_1?.hearted, false);
    assert.deepEqual(store.mem_1?.reactions, ['sparkle']);

    store = toggleMemoryReaction(store, 'mem_1', 'sparkle', 400);
    assert.equal(store.mem_1, undefined);
  });

  it('safely parses stored JSON and drops invalid entries', () => {
    assert.deepEqual(parseReactionsStore('{broken'), {});
    assert.deepEqual(parseReactionsStore('[]'), {});
    const parsed = parseReactionsStore(
      JSON.stringify({
        a: { hearted: true, reactions: ['heart', 'bad', 'smile'], updatedAtMs: 50 },
        b: { hearted: false, reactions: [] },
      })
    );
    assert.deepEqual(parsed, {
      a: { hearted: true, reactions: ['heart', 'smile'], updatedAtMs: 50 },
    });
  });

  it('picks a random memory while avoiding repeating the previous item when possible', () => {
    const items = [
      { memory: { id: 'm1' } },
      { memory: { id: 'm2' } },
      { memory: { id: 'm3' } },
    ];
    assert.equal(pickRandomMemory([], null), null);
    assert.equal(pickRandomMemory([items[0]], 'm1')?.memory.id, 'm1');
    const picked = pickRandomMemory(items, 'm1', () => 0);
    assert.equal(picked?.memory.id, 'm2');
  });
});
