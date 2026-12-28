import { describe, it, expect } from 'vitest';
import { isStaleClientVersion } from '../src/lib/serverStore';

/**
 * The gate that stops a browser holding an older copy from writing over newer
 * data. It is the fix for the wipe that deleted the five consoles: a phone
 * opened an old cache and its rows were merged into a state that had moved on.
 */
describe('stale client version gate', () => {
  it('refuses a write built on an older version', () => {
    expect(isStaleClientVersion(41, 42)).toBe(true);
    expect(isStaleClientVersion(0, 42)).toBe(true);
  });

  it('accepts a write built on the current version', () => {
    expect(isStaleClientVersion(42, 42)).toBe(false);
  });

  it('accepts a write that is ahead of a store that has not caught up', () => {
    expect(isStaleClientVersion(43, 42)).toBe(false);
  });

  it('accepts the first write to an empty store', () => {
    expect(isStaleClientVersion(0, 0)).toBe(false);
  });

  it('refuses a write that does not name its version', () => {
    // Without a base version the server cannot tell what the rows were built
    // on, and guessing is how the old state came back.
    expect(isStaleClientVersion(undefined, 42)).toBe(true);
    expect(isStaleClientVersion(null, 42)).toBe(true);
    expect(isStaleClientVersion('42', 42)).toBe(true);
    expect(isStaleClientVersion(NaN, 42)).toBe(true);
  });
});
