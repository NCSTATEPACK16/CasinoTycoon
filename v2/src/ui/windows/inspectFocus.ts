// What the floor highlights for the inspect windows: the selected object's
// outline (Stage.setSelected) and the selected guest's thought bubble
// (ThoughtFeed.selected, A12). Both follow the inspect windows themselves, not
// the picker: a guest window opened from the Guests list or a news line
// selects that guest, and closing it, by ✕ or by another inspect window taking
// its place, clears the selection.

import type { Target } from './InspectView';

export interface InspectFocus {
  objectId: string | null;
  agentId: number | null;
}

export const NO_FOCUS: InspectFocus = { objectId: null, agentId: null };

/** An inspect window opened (or was raised): it becomes the selection. */
export function focusOnOpen(t: Target): InspectFocus {
  return 'objectId' in t
    ? { objectId: t.objectId, agentId: null }
    : { objectId: null, agentId: t.agentId };
}

/** An inspect window closed: clear what it selected, keep anything else. */
export function focusOnClose(f: InspectFocus, t: Target): InspectFocus {
  if ('objectId' in t) return f.objectId === t.objectId ? { ...f, objectId: null } : f;
  return f.agentId === t.agentId ? { ...f, agentId: null } : f;
}
