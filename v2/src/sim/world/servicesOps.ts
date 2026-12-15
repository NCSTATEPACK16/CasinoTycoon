// Food stall, bar, cage, and amenity service discovery and pricing helpers.

import { priceAppeal } from '@/data/balance';
import type { Bar } from '../entities/Bar';
import type { FoodStall } from '../entities/FoodStall';
import type { Staff } from '../entities/staff/Staff';
import type { PlacedObject } from '../GameState';
import type { Cell } from '../grid/astar';
import type { Rng } from '../rng';

/** Cheapest operational food stall with an unlocked item the wallet can afford. */
export function findCheapestFoodStall(
  objects: readonly PlacedObject[],
  foodStalls: ReadonlyMap<string, FoodStall>,
  wallet: number,
  rng: Rng,
  standTile: (po: PlacedObject) => Cell | null,
): { standId: string; stand: Cell } | null {
  let best: { standId: string; stand: Cell } | null = null;
  let bestIndex = Infinity;
  for (const po of objects) {
    if (po.defId !== 'food-stall') continue;
    const stall = foodStalls.get(po.id);
    if (!stall || stall.priceIndex >= bestIndex) continue;
    if (!stall.pickAffordableItem(wallet, rng)) continue;
    const stand = standTile(po);
    if (!stand) continue;
    best = { standId: po.id, stand };
    bestIndex = stall.priceIndex;
  }
  return best;
}

/** Cheapest operational bar with stock and a walkable stand tile. */
export function findCheapestBar(
  objects: readonly PlacedObject[],
  bars: ReadonlyMap<string, Bar>,
  standTile: (po: PlacedObject) => Cell | null,
): { barId: string; stand: Cell } | null {
  let best: { barId: string; stand: Cell } | null = null;
  let bestIndex = Infinity;
  for (const po of objects) {
    if (po.defId !== 'bar') continue;
    const bar = bars.get(po.id);
    if (!bar || !bar.hasStock() || bar.priceIndex >= bestIndex) continue;
    const stand = standTile(po);
    if (!stand) continue;
    best = { barId: po.id, stand };
    bestIndex = bar.priceIndex;
  }
  return best;
}

/** Price appeal of the cheapest food stall or bar on the floor (1 at defaults). */
export function computeServiceAppeal(
  kind: 'food-stall' | 'bar',
  bars: ReadonlyMap<string, Bar>,
  foodStalls: ReadonlyMap<string, FoodStall>,
): number {
  let index = Infinity;
  const all = kind === 'bar' ? bars.values() : foodStalls.values();
  for (const s of all) index = Math.min(index, s.priceIndex);
  return index === Infinity ? 1 : priceAppeal(index);
}

/** Apply a menu item or drink price on a food stall or bar, clamped to its band. */
export function applyServicePrice(
  bars: ReadonlyMap<string, Bar>,
  foodStalls: ReadonlyMap<string, FoodStall>,
  objectId: string,
  itemId: string,
  price: number,
): number | null {
  if (!Number.isFinite(price)) return null;
  const bar = bars.get(objectId);
  if (bar) {
    if (itemId !== 'drink') return null;
    bar.setPrice(price);
    return bar.price;
  }
  const stall = foodStalls.get(objectId);
  const item = stall?.items.find((m) => m.id === itemId);
  if (!stall || !item) return null;
  stall.setPrice(itemId, price);
  return item.currentPrice;
}

/** First operational cashier cage with a stationed cashier and walkable stand tile. */
export function findOperationalCage(
  objects: readonly PlacedObject[],
  cashierAssignments: ReadonlyMap<string, string>,
  staff: ReadonlyMap<string, Staff>,
  standTile: (po: PlacedObject) => Cell | null,
): { cageId: string; stand: Cell } | null {
  for (const po of objects) {
    if (po.defId !== 'cage') continue;
    const staffId = cashierAssignments.get(po.id);
    if (!staffId || staff.get(staffId)?.state !== 'stationed') continue;
    const stand = standTile(po);
    if (!stand) continue;
    return { cageId: po.id, stand };
  }
  return null;
}

export function findServiceObject(
  objects: readonly PlacedObject[],
  defId: 'toilet' | 'lounge-seating' | 'atm',
  standTile: (po: PlacedObject) => Cell | null,
): { stand: Cell; objectId: string } | null {
  for (const po of objects) {
    if (po.defId !== defId) continue;
    const stand = standTile(po);
    if (stand) return { stand, objectId: po.id };
  }
  return null;
}
