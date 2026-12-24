import test from 'node:test';
import assert from 'node:assert/strict';
import { ALLOWED_REACTIONS, createReactionLimiter } from '../src/socket/handlers.js';

test('Phase 6: Emoji reaction allowlist and 5/sec/user rate limiter', () => {
  assert.deepEqual([...ALLOWED_REACTIONS], ['🔥', '👏', '😂', '😱', '💸', '❤️']);
  assert.equal(ALLOWED_REACTIONS.has('💩'), false);

  const limiter = createReactionLimiter({ maxPerSec: 5, windowMs: 1000 });
  const t0 = 10000;
  for (let i = 0; i < 5; i++) {
    assert.equal(limiter.allow('ROOM1:user1', t0 + i * 50), true);
  }
  // 6th within 1 second blocked
  assert.equal(limiter.allow('ROOM1:user1', t0 + 300), false);
  // Different user unaffected
  assert.equal(limiter.allow('ROOM1:user2', t0 + 300), true);
  // After 1 second passes, allowed again
  assert.equal(limiter.allow('ROOM1:user1', t0 + 1005), true);
});
