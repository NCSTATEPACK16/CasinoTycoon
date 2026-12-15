// Pure marketing/event query and reporting helpers for CasinoWorld (B10).

import { HOURS_PER_DAY, TICKS_PER_HOUR } from '@/config';
import { getEventDef, type EventDef } from '@/data/events';
import type { GuestArchetype } from '../entities/Guest';
import type { PlacedObject } from '../GameState';
import type { Clock, EventRun, Marketing } from '../marketing';
import { formatDollarAmount } from './types';

export function checkEventBlocked(input: {
  def: EventDef;
  offered: readonly string[];
  objects: readonly PlacedObject[];
  marketing: Marketing;
  tickCount: number;
  cash: number;
}): string | null {
  const { def, offered, objects, marketing, tickCount, cash } = input;
  if (!offered.includes(def.id)) return 'Not offered here';
  if (def.requiresObject && !objects.some((o) => o.defId === def.requiresObject))
    return `Needs a ${def.requiresObject.replace(/-/g, ' ')}`;
  if (def.requires) {
    const ids = new Set(def.requires.defIds);
    let n = 0;
    for (const o of objects) if (ids.has(o.defId)) n++;
    if (n < def.requires.count) return def.requires.label;
  }
  if (marketing.current(def.id, tickCount)) return 'Already booked';
  const ready = marketing.readyAt(def);
  if (ready > tickCount) {
    const days = Math.ceil((ready - tickCount) / (HOURS_PER_DAY * TICKS_PER_HOUR));
    return `Ready in ${days} day${days === 1 ? '' : 's'}`;
  }
  if (cash < def.cost) return 'Not enough cash';
  return null;
}

export function computeExpectedExtra(input: {
  def: EventDef;
  marketing: Marketing;
  clock: Clock;
  shares: Record<GuestArchetype, number>;
  unliftedChanceAt: (at: { day: number; hour: number; fraction: number }) => number;
}): number {
  const { def, marketing, clock, shares, unliftedChanceAt } = input;
  const e = def.effect;
  if (e.type === 'group') return e.count;
  const { start, end } = marketing.window(def, clock);
  const share = e.archetypes.reduce((sum, a) => sum + shares[a], 0);
  let extra = 0;
  // Hour by hour across the window, from the clock it will be then.
  const startOffset = clock.tickInHour + (start - clock.tick);
  for (let t = 0; t < end - start; t += TICKS_PER_HOUR) {
    const hoursAhead = Math.floor((startOffset + t) / TICKS_PER_HOUR);
    const abs = (clock.day - 1) * HOURS_PER_DAY + clock.hour + hoursAhead;
    const ticks = Math.min(TICKS_PER_HOUR, end - start - t);
    const at = {
      day: Math.floor(abs / HOURS_PER_DAY) + 1,
      hour: abs % HOURS_PER_DAY,
      fraction: 0.5,
    };
    extra += unliftedChanceAt(at) * ticks * share * (e.mult - 1);
  }
  return Math.round(extra);
}

/** Populate `run.extra` and `run.result` when a booked event run ends. */
export function finalizeEventRun(run: EventRun): string {
  const def = getEventDef(run.id);
  const parts: string[] = [];
  if (def?.effect.type === 'group') {
    run.extra = def.effect.count;
    parts.push(`${def.effect.count} guests flew in`);
  } else {
    run.extra = Math.round(run.lifted);
    const full = run.ticks > 0 ? Math.round((100 * run.fullTicks) / run.ticks) : 0;
    parts.push(
      `${run.arrivals} arrivals while it ran, about ${run.extra} more than the same hours without it` +
        (full > 0 ? ` (the floor was full ${full}% of the time)` : ''),
    );
  }
  if (def?.kind === 'tournament')
    parts.push(`${run.entrants} entrants paid ${formatDollarAmount(run.fees)}`);
  run.result = parts.join('; ');
  return `${run.name} ended: ${run.result}.`;
}

export function describeEventsNow(
  runs: readonly EventRun[],
  clock: Clock,
): { id: string; name: string; status: string }[] {
  const out: { id: string; name: string; status: string }[] = [];
  const at = (tick: number) => {
    const abs =
      (clock.day - 1) * HOURS_PER_DAY +
      clock.hour +
      Math.floor((clock.tickInHour + tick - clock.tick) / TICKS_PER_HOUR);
    const day = Math.floor(abs / HOURS_PER_DAY) + 1;
    const hour = String(abs % HOURS_PER_DAY).padStart(2, '0');
    return day === clock.day ? `${hour}:00` : `day ${day} ${hour}:00`;
  };
  for (const run of runs) {
    if (clock.tick >= run.endTick) continue;
    const running = clock.tick >= run.startTick;
    out.push({
      id: run.id,
      name: run.name,
      status: running ? `until ${at(run.endTick)}` : `from ${at(run.startTick)}`,
    });
  }
  return out;
}
