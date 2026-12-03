import { describe, expect, it } from 'vitest';
import { NO_FOCUS, focusOnClose, focusOnOpen } from './inspectFocus';

describe('inspect focus (selection outline and thought bubble)', () => {
  it('a guest window selects the guest and drops the object outline', () => {
    expect(focusOnOpen({ agentId: 7 })).toEqual({ objectId: null, agentId: 7 });
  });

  it('an object window selects the object and drops the guest bubble', () => {
    expect(focusOnOpen({ objectId: 'obj-3' })).toEqual({ objectId: 'obj-3', agentId: null });
  });

  it("closing a guest's window clears that guest", () => {
    const f = focusOnOpen({ agentId: 7 });
    expect(focusOnClose(f, { agentId: 7 })).toEqual(NO_FOCUS);
  });

  it("closing an object's window clears its outline", () => {
    const f = focusOnOpen({ objectId: 'obj-3' });
    expect(focusOnClose(f, { objectId: 'obj-3' })).toEqual(NO_FOCUS);
  });

  it('closing some other window (a pinned one) leaves the selection alone', () => {
    const f = focusOnOpen({ agentId: 7 });
    expect(focusOnClose(f, { agentId: 9 })).toBe(f);
    expect(focusOnClose(f, { objectId: 'obj-3' })).toBe(f);
  });

  it('a swap: the old window closes, then the new one opens', () => {
    let f = focusOnOpen({ objectId: 'obj-3' });
    f = focusOnClose(f, { objectId: 'obj-3' });
    f = focusOnOpen({ agentId: 7 });
    expect(f).toEqual({ objectId: null, agentId: 7 });
  });
});
