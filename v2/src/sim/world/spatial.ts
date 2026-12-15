// Grid footprint, seat-cell, and perimeter stand-tile spatial queries.

import { getObjectDef } from '@/data/objects';
import type { CellRect } from '@/shared/contracts';
import { footprintOf } from '../build';
import type { PlacedObject } from '../GameState';
import type { Cell } from '../grid/astar';
import type { IsoGrid } from '../grid/IsoGrid';

/** Footprint bounding rectangle for a placed object (respecting rotation). */
export function footprintRect(po: PlacedObject): CellRect {
  const { w, h } = footprintOf(po.defId, po.rot);
  return { col0: po.col, row0: po.row, col1: po.col + w - 1, row1: po.row + h - 1 };
}

/**
 * Cells a guest can stand in to occupy a seat. The first four entries are
 * the historical one-per-side cells and MUST keep their order — Blackjack
 * and Craps declare 4 seats and would otherwise have guests relocate. The
 * remainder fill out the rest of the footprint perimeter so tables with
 * more than four seats (Roulette, Poker) have reachable cells for them.
 */
export function seatCellsFor(po: PlacedObject): Cell[] {
  const { w, h } = footprintOf(po.defId, po.rot);

  const cells: Cell[] = [
    { col: po.col - 1, row: po.row }, // west
    { col: po.col, row: po.row - 1 }, // north
    { col: po.col + w, row: po.row + h - 1 }, // east
    { col: po.col + w - 1, row: po.row + h }, // south
  ];
  const seen = new Set(cells.map((c) => `${c.col},${c.row}`));

  const push = (col: number, row: number) => {
    const key = `${col},${row}`;
    if (seen.has(key)) return;
    seen.add(key);
    cells.push({ col, row });
  };

  for (let i = 0; i < h; i++) {
    push(po.col - 1, po.row + i); // west run
    push(po.col + w, po.row + i); // east run
  }
  for (let i = 0; i < w; i++) {
    push(po.col + i, po.row - 1); // north run
    push(po.col + i, po.row + h); // south run
  }
  return cells;
}

/** First walkable cell on the perimeter of an object's footprint. */
export function standTileFor(grid: IsoGrid, po: PlacedObject): Cell | null {
  if (!getObjectDef(po.defId)) return null;
  const { w, h } = footprintOf(po.defId, po.rot);
  for (let col = po.col - 1; col <= po.col + w; col++) {
    for (let row = po.row - 1; row <= po.row + h; row++) {
      const inside = col >= po.col && col < po.col + w && row >= po.row && row < po.row + h;
      if (!inside && grid.isWalkable(col, row)) return { col, row };
    }
  }
  return null;
}
