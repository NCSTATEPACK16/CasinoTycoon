// Shared types and serialization interfaces for CasinoWorld.

import type { BarJSON } from '../entities/Bar';
import type { FoodStallJSON } from '../entities/FoodStall';
import type { MessKind } from '../entities/Mess';
import type { StaffKind } from '../entities/staff/Staff';
import type { Shift } from '../entities/staff/staffing';
import type { LedgerJSON } from '../economy';
import type { LoanBookJSON } from '../economy/loans';
import type { PlayerPlayJSON } from '../economy/PlayerPlay';
import type { FloorPlanJSON } from '../floor/FloorPlan';
import type { GameStateJSON } from '../GameState';
import type { IsoGridJSON } from '../grid/IsoGrid';
import type { MarketingJSON } from '../marketing';
import type { ModifierSystemJSON } from '../modifiers';
import type { MoodFieldJSON } from '../MoodField';
import type { PatronRegistryJSON } from '../patrons';
import type { ReputationJSON } from '../reputation';
import type { ScenarioJSON } from '../scenario/ScenarioManager';
import type { TimeSystemJSON } from '../TimeSystem';
import type { TrafficFieldJSON } from '../TrafficField';

export interface WorldOptions {
  seed?: number;
  autoSpawn?: boolean;
  /** v2: scenarios start on a walled, zoned starter floor instead of v1's
   *  open lot. Off by default so the ported suite keeps its open 40×30 lot. */
  starterFloor?: boolean;
  /** v2: a dealt table is closed until a dealer is stationed at it. */
  requireDealers?: boolean;
}

export interface MachineJSON {
  /** P4: the player's per-instance table minimum. Absent for fixed-denomination
   *  games, and absent in saves written before A2 — both default correctly. */
  tableMinimum?: number;
  id: string;
  defId: string;
  costToPlay: number;
  /** v2: the machine's game rules (engine games only). */
  rules?: unknown;
  reliability: number;
  lifetimeProfit: number;
  broken: boolean;
}

export interface MessJSON {
  id: string;
  kind: MessKind;
  col: number;
  row: number;
}

export interface StaffJSON {
  id: string;
  kind: StaffKind;
  col: number;
  row: number;
  // B11 (optional: older saves load with the defaults).
  skill?: number;
  morale?: number;
  fatigue?: number;
  shift?: Shift;
  awayHours?: number;
  awayFor?: 'training' | 'break' | null;
  off?: boolean;
  misPays?: number;
  misPaid?: number;
}

/** The casino rating split into its contributing terms. Bonuses are positive,
 *  penalties negative; all nine terms sum to the pre-clamp score, and `total`
 *  is that score clamped to 0..100 and rounded. */
export interface RatingBreakdown {
  happiness: number;
  machines: number;
  variety: number;
  cleanliness: number;
  broken: number; // negative or zero
  signage: number;
  security: number;
  dealers: number;
  /** Decaying ding from guests who rage-quit. Negative or zero. */
  rage: number;
  total: number; // clamped 0..100
}

export interface CasinoWorldJSON {
  state: GameStateJSON;
  grid: IsoGridJSON;
  tickCount: number;
  machines: MachineJSON[];
  foodStalls: FoodStallJSON[];
  bars: BarJSON[];
  messes: MessJSON[];
  nextMessNum: number;
  staff: StaffJSON[];
  nextStaffNum: number;
  /** B11: per-role wage levers, $/hour (absent = the market wage). */
  wages?: Partial<Record<StaffKind, number>>;
  /** B10: events booked and run, and recent arrivals by hour. */
  marketing?: MarketingJSON;
  time: TimeSystemJSON;
  ledger: LedgerJSON;
  scenario: ScenarioJSON | null;
  modifiers: ModifierSystemJSON;
  reputation: ReputationJSON;
  /** P3 — the carded roster. Required from SAVE_VERSION 4 up; older files get
   *  an empty registry from the migration ladder rather than a missing key. */
  patrons: PatronRegistryJSON;
  /** B4: absent in older saves. */
  loans?: LoanBookJSON;
  /** Optional: added after SAVE_VERSION 3, and absent from both a v3 save
   *  written before it and a v2 file migrated up. `MoodField.fromJSON` starts
   *  empty in either case, which is exactly right — a returning player's mood
   *  map should reflect where guests walk now, not be invented for them. */
  mood?: MoodFieldJSON;
  /** Optional for the same reason as `mood` — absent from any save written
   *  before P2, and an empty field is the right answer there. */
  traffic?: TrafficFieldJSON;
  /** v2 floor plan. Absent from v1-shaped saves, which load onto an open lot. */
  floor?: FloorPlanJSON;
  /** v2: the avatar's wallet. */
  player?: PlayerPlayJSON;
}

/** The seat holder id the avatar uses at tables and machines. */
export const PLAYER_SEAT = 'player';

// Sim can't import src/ui/dom.ts's formatCash — that's presentation-layer.
export function formatDollarAmount(n: number): string {
  return `$${Math.round(Math.abs(n)).toLocaleString()}`;
}
