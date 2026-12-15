// Staff shift balancing, hourly depth simulation, advantage detection, and job dispatch.

import { TICKS_PER_HOUR } from '@/config';
import { ADVANTAGE_BALANCE, STAFF_BALANCE, STAFF_DEPTH } from '@/data/balance';
import { getObjectDef } from '@/data/objects';
import { hourFactor } from '@/data/traffic';
import { eventBus } from '@/EventBus';
import type { Ledger } from '../economy';
import { ADVANTAGE_LABEL, type AdvantageKind, type Guest } from '../entities/Guest';
import type { CasinoGame, PlayResult } from '../entities/machines/CasinoGame';
import type { Mess } from '../entities/Mess';
import type { Staff, StaffKind, StaffPost } from '../entities/staff/Staff';
import {
  detectChance,
  misPayChance,
  moraleTarget,
  onShiftAt,
  quitChance,
  SHIFTS,
  workHour,
  type Shift,
} from '../entities/staff/staffing';
import type { PlacedObject } from '../GameState';
import type { Cell } from '../grid/astar';
import type { Rng } from '../rng';
import type { CasinoWorld } from '../world';

/** B11: how often (ticks) the pit looks around. */
export const PIT_WATCH_TICKS = 10;

/** The shift a new hire of this role takes: the one with the fewest of
 *  the role on it, the busiest of those first. */
export function pickShiftForHire(staff: Iterable<Staff>, kind: StaffKind): Shift {
  const counts = new Map<Shift, number>();
  for (const m of staff) {
    if (m.kind === kind) counts.set(m.shift, (counts.get(m.shift) ?? 0) + 1);
  }
  const weight = (sh: Shift) => {
    const [from, to] = STAFF_DEPTH.shifts[sh];
    let w = 0;
    for (let h = from; h < to; h++) w += hourFactor(h);
    return w;
  };
  return [...SHIFTS].sort(
    (a, b) => (counts.get(a) ?? 0) - (counts.get(b) ?? 0) || weight(b) - weight(a),
  )[0]!;
}

/** Is a role short-handed on the floor right now? */
export function isRoleUnderstaffed(
  staff: Iterable<Staff>,
  machines: Iterable<CasinoGame>,
  messCount: number,
  kind: StaffKind,
): boolean {
  let on = 0;
  for (const m of staff) if (m.kind === kind && m.state !== 'off') on++;
  if (kind === 'dealer') {
    let dealt = 0;
    for (const m of machines) if (m.needsDealer) dealt++;
    return on < dealt;
  }
  if (kind === 'mechanic') {
    let broken = 0;
    for (const m of machines) if (m.broken) broken++;
    return on * STAFF_DEPTH.brokenPerMechanic < broken;
  }
  if (kind === 'janitor') return on * STAFF_DEPTH.messesPerJanitor < messCount;
  return false;
}

/** Whether any placed service object has `restsStaff: true`. */
export function hasStaffRestObject(objects: Iterable<PlacedObject>): boolean {
  for (const po of objects) if (getObjectDef(po.defId)?.restsStaff) return true;
  return false;
}

/** An arrival's advantage kind, if the scenario has staff depth enabled. */
export function rollAdvantageKind(staffDepth: boolean, staffRng: Rng): AdvantageKind | null {
  if (!staffDepth || !staffRng.chance(ADVANTAGE_BALANCE.share)) return null;
  let r = staffRng.next();
  for (const [kind, p] of Object.entries(ADVANTAGE_BALANCE.kinds) as [AdvantageKind, number][]) {
    if (r < p) return kind;
    r -= p;
  }
  return 'counter';
}

/** Hourly staff fatigue, morale drift, shift handovers, breaks, and midnight quits. */
export function runStaffHour(input: {
  world: CasinoWorld;
  midnight: boolean;
  depth: boolean;
  hour: number;
  entranceTile: Cell;
  staff: Map<string, Staff>;
  machines: ReadonlyMap<string, CasinoGame>;
  bars: ReadonlyMap<string, unknown>;
  dealerAssignments: Map<string, string>;
  cashierAssignments: Map<string, string>;
  staffRng: Rng;
  ledger: Ledger;
  wageFor: (kind: StaffKind) => number;
  understaffed: (kind: StaffKind) => boolean;
  restAvailable: boolean;
  fireStaff: (id: string) => boolean;
}): void {
  const {
    world,
    midnight,
    depth,
    hour,
    entranceTile,
    staff,
    machines,
    bars,
    dealerAssignments,
    cashierAssignments,
    staffRng,
    ledger,
    wageFor,
    understaffed,
    restAvailable,
    fireStaff,
  } = input;
  const short = new Map<StaffKind, boolean>();
  const isShort = (k: StaffKind) => {
    if (!short.has(k)) short.set(k, understaffed(k));
    return short.get(k)!;
  };
  for (const m of staff.values()) {
    if (m.state === 'off' || m.state === 'carried') continue;
    const ratio = wageFor(m.kind) / STAFF_BALANCE[m.kind].wagePerHour;
    if (depth) workHour(m, ratio, isShort(m.kind));
    else m.morale += STAFF_DEPTH.moraleDrift * (moraleTarget(ratio, 0, false) - m.morale);
  }
  const rest = depth && restAvailable;
  // Who goes and who comes this hour. The leavers' posts go to the arrivals
  // of the same role (a handover in place), so a dealt table keeps dealing
  // through the change instead of waiting on a walk from the door.
  const posts = new Map<StaffKind, StaffPost[]>();
  const arriving: Staff[] = [];
  for (const m of staff.values()) {
    if (m.state === 'carried') continue;
    if (m.awayHours > 0) {
      if (--m.awayHours > 0) continue;
      m.awayFor = null;
    }
    const due = !depth || onShiftAt(m.shift, hour);
    if (due && m.state === 'off') arriving.push(m);
    else if (!due && m.state !== 'off') {
      const list = posts.get(m.kind) ?? [];
      list.push(m.post());
      posts.set(m.kind, list);
      m.clockOut(world, entranceTile);
      m.fatigue = 0;
    } else if (due && rest && m.fatigue >= STAFF_DEPTH.breakAtFatigue) {
      m.clockOut(world, entranceTile);
      m.fatigue = 0;
      m.awayFor = 'break';
      m.awayHours = 1;
    }
  }
  for (const m of arriving) {
    const post = posts.get(m.kind)?.shift();
    if (!post) {
      m.clockIn(entranceTile);
      continue;
    }
    // A post whose table, bar or cage has gone since is just a place to start.
    if (post.tableId && (!machines.has(post.tableId) || dealerAssignments.has(post.tableId)))
      post.tableId = null;
    if (post.cageId && cashierAssignments.has(post.cageId)) post.cageId = null;
    if (post.barId && !bars.has(post.barId)) post.barId = null;
    if (post.state && !post.tableId && !post.barId && !post.cageId) post.state = null;
    m.relieve(post);
    if (post.tableId) dealerAssignments.set(post.tableId, m.id);
    if (post.cageId) cashierAssignments.set(post.cageId, m.id);
  }
  if (!midnight) return;
  for (const m of [...staff.values()]) {
    if (!staffRng.chance(quitChance(m.morale))) continue;
    fireStaff(m.id);
    const text = `A ${m.kind} quit (morale ${Math.round(m.morale)}).`;
    ledger.note(text);
    eventBus.emit('tickerMessage', { text, severity: 'alert' });
  }
}

/** Dealer mis-pays and undetected advantage player payouts on a single play.
 *  Returns extra advantage payout taken so the world can track `advantageTaken`. */
export function applyStaffPlayEffects(input: {
  machine: CasinoGame | undefined;
  guest: Guest | undefined;
  result: PlayResult;
  staff: ReadonlyMap<string, Staff>;
  dealerAssignments: ReadonlyMap<string, string>;
  staffRng: Rng;
}): number {
  const { machine, guest, result, staff, dealerAssignments, staffRng } = input;
  if (!machine) return 0;
  const rounds = Math.max(1, result.rounds ?? 1);
  const stake = result.wager / rounds;
  const dealer = machine.needsDealer
    ? staff.get(dealerAssignments.get(machine.id) ?? '')
    : undefined;
  if (dealer && dealer.depth) {
    const p = misPayChance(dealer.skill);
    for (let i = 0; i < rounds; i++) {
      if (!staffRng.chance(p)) continue;
      result.payout += stake;
      dealer.misPays++;
      dealer.misPaid += stake;
    }
  }
  // Once the pit has flagged them, the dealer shuffles up on a counter and
  // the pit watches the layout and the reels: the advantage is gone, even
  // before security reaches them.
  if (!guest?.advantage || guest.suspicious) return 0;
  const kind = machine.math?.kind;
  const a = ADVANTAGE_BALANCE;
  let extra = 0;
  if (guest.advantage === 'counter' && kind === 'blackjack')
    extra = (result.theo ?? 0) + a.counterEdge * result.wager;
  else if (
    guest.advantage === 'pastPoster' &&
    (kind === 'roulette' || kind === 'craps' || kind === 'sicbo')
  ) {
    for (let i = 0; i < rounds; i++)
      if (staffRng.chance(a.pastPost.chance)) extra += a.pastPost.stakes * stake;
  } else if (guest.advantage === 'slotCheat' && kind === 'slots')
    extra = a.slotDrain * result.wager;
  else return 0;
  result.payout += extra;
  guest.advRounds += rounds;
  guest.advNet += extra;
  guest.advGame = machine.defId;
  return extra;
}

/** Pit boss sweep: flag advantage players working within pitRadius. */
export function detectAdvantagePlayersOnFloor(input: {
  staff: Iterable<Staff>;
  guests: Iterable<Guest>;
  staffRng: Rng;
  ledger: Ledger;
}): void {
  const { staff, guests, staffRng, ledger } = input;
  const a = ADVANTAGE_BALANCE;
  for (const boss of staff) {
    if (boss.kind !== 'pitBoss' || boss.state === 'off' || boss.state === 'carried') continue;
    const hourly = Math.min(1, detectChance(boss.skill) * boss.speed);
    const p = 1 - (1 - hourly) ** (PIT_WATCH_TICKS / TICKS_PER_HOUR);
    for (const g of guests) {
      if (!g.advantage || g.suspicious || g.advRounds === 0 || g.state === 'gone') continue;
      if (Math.hypot(g.pos.col - boss.pos.col, g.pos.row - boss.pos.row) > a.pitRadius) continue;
      if (!staffRng.chance(p)) continue;
      g.suspicious = true;
      const name = getObjectDef(g.advGame ?? '')?.name ?? 'the tables';
      const text = `The pit flagged ${g.name} at ${name}: ${ADVANTAGE_LABEL[g.advantage]}.`;
      ledger.note(text);
      eventBus.emit('tickerMessage', { text, severity: 'alert' });
    }
  }
}

/** Find and claim the next job matching a staffer's role (mechanic / waitress / janitor). */
export function claimStaffJob(input: {
  member: Staff;
  machines: Iterable<CasinoGame>;
  guests: Iterable<Guest>;
  messes: Iterable<Mess>;
  repairClaims: Map<string, string>;
  drinkClaims: Map<string, string>;
  getObject: (id: string) => PlacedObject | undefined;
  standTile: (po: PlacedObject) => Cell | null;
}): { jobId: string; cell: Cell } | null {
  const { member, machines, guests, messes, repairClaims, drinkClaims, getObject, standTile } =
    input;
  if (member.kind === 'mechanic') {
    for (const machine of machines) {
      if (!machine.broken || repairClaims.has(machine.id)) continue;
      const po = getObject(machine.id);
      if (!po) continue;
      const stand = standTile(po);
      if (!stand) continue;
      repairClaims.set(machine.id, member.id);
      return { jobId: machine.id, cell: stand };
    }
    return null;
  }
  if (member.kind === 'waitress') {
    for (const guest of guests) {
      if (guest.state !== 'play' || !guest.waitingForDrink || drinkClaims.has(guest.id)) continue;
      drinkClaims.set(guest.id, member.id);
      return { jobId: guest.id, cell: { ...guest.pos } };
    }
    return null;
  }
  if (member.kind === 'janitor') {
    for (const mess of messes) {
      if (mess.claimedBy) continue;
      mess.claimedBy = member.id;
      return { jobId: mess.id, cell: { col: mess.col, row: mess.row } };
    }
    return null;
  }
  return null;
}

export function checkStaffJobValid(input: {
  member: Staff;
  machines: ReadonlyMap<string, CasinoGame>;
  guests: ReadonlyMap<string, Guest>;
  messes: ReadonlyMap<string, Mess>;
  repairClaims: ReadonlyMap<string, string>;
  drinkClaims: ReadonlyMap<string, string>;
}): boolean {
  const { member, machines, guests, messes, repairClaims, drinkClaims } = input;
  if (!member.jobId) return false;
  if (member.kind === 'mechanic') {
    const machine = machines.get(member.jobId);
    return !!machine && machine.broken && repairClaims.get(member.jobId) === member.id;
  }
  if (member.kind === 'waitress') {
    const guest = guests.get(member.jobId);
    return (
      !!guest &&
      guest.state === 'play' &&
      guest.waitingForDrink &&
      drinkClaims.get(member.jobId) === member.id
    );
  }
  return messes.get(member.jobId)?.claimedBy === member.id;
}

export function releaseStaffJobs(input: {
  staffId: string;
  repairClaims: Map<string, string>;
  drinkClaims: Map<string, string>;
  dealerAssignments: Map<string, string>;
  cashierAssignments: Map<string, string>;
  messes: Iterable<Mess>;
}): void {
  const { staffId, repairClaims, drinkClaims, dealerAssignments, cashierAssignments, messes } =
    input;
  for (const [machineId, claimant] of repairClaims) {
    if (claimant === staffId) repairClaims.delete(machineId);
  }
  for (const [guestId, claimant] of drinkClaims) {
    if (claimant === staffId) drinkClaims.delete(guestId);
  }
  for (const [tableId, claimant] of dealerAssignments) {
    if (claimant === staffId) dealerAssignments.delete(tableId);
  }
  for (const [cageId, claimant] of cashierAssignments) {
    if (claimant === staffId) cashierAssignments.delete(cageId);
  }
  for (const mess of messes) {
    if (mess.claimedBy === staffId) mess.claimedBy = null;
  }
}
