// Pure exterior geometry math, door run detection, day/night sky curves, and exterior textures.

import * as THREE from 'three';
import { AGENT_STRIDE, type FloorPlanView } from '@/shared/contracts';
import { at } from '../assets/GeoBuilder';

/** How close (m, across the doorway) an agent must be to open a door. */
const DOOR_REACH = 1.3;
export const SIDEWALK = 4;
export const STREET_W = 7.4;
/** How far past the street edge the god camera's focus may go. */
export const STREET_REACH = SIDEWALK + STREET_W + 2;

export type StreetSide = 'e' | 'w' | 'n' | 's';

/** The street frame: which lot edge, its length, where the entrance is along
 *  it, and the matrix from frame (x out, z along) to world. */
export interface StreetFrame {
  side: StreetSide;
  length: number;
  entrance: number;
  matrix: THREE.Matrix4;
}

export function streetFrame(plan: Pick<FloorPlanView, 'cols' | 'rows' | 'entrance'>): StreetFrame {
  const { cols, rows, entrance: e } = plan;
  // The entrance tile sits on one lot edge; east is every shipped layout.
  const side: StreetSide =
    e.col >= cols - 1 ? 'e' : e.col <= 0 ? 'w' : e.row <= 0 ? 'n' : e.row >= rows - 1 ? 's' : 'e';
  const m = new THREE.Matrix4();
  switch (side) {
    case 'e':
      return { side, length: rows, entrance: e.row + 0.5, matrix: m.makeTranslation(cols, 0, 0) };
    case 'w':
      return {
        side,
        length: rows,
        entrance: rows - (e.row + 0.5),
        matrix: at(0, 0, rows, Math.PI),
      };
    case 'n':
      return { side, length: cols, entrance: e.col + 0.5, matrix: at(0, 0, 0, Math.PI / 2) };
    case 's':
      return {
        side,
        length: cols,
        entrance: cols - (e.col + 0.5),
        matrix: at(cols, 0, rows, -Math.PI / 2),
      };
  }
}

/** A straight run of door segments on one wall line. */
export interface DoorRun {
  edge: 'n' | 'w';
  /** Wall line: z for 'n', x for 'w'. */
  line: number;
  /** Start and end along the line (x for 'n', z for 'w'). */
  from: number;
  to: number;
  /** On the lot boundary (street doors: sliding glass). */
  street: boolean;
}

export function doorRuns(plan: Pick<FloorPlanView, 'cols' | 'rows' | 'walls'>): DoorRun[] {
  const segs = plan.walls
    .filter((w) => w.door)
    .map((w) => ({
      edge: w.edge,
      line: w.edge === 'n' ? w.row : w.col,
      at: w.edge === 'n' ? w.col : w.row,
    }))
    .sort((a, b) => (a.edge < b.edge ? -1 : a.edge > b.edge ? 1 : a.line - b.line || a.at - b.at));
  const runs: DoorRun[] = [];
  for (const s of segs) {
    const last = runs[runs.length - 1];
    if (last && last.edge === s.edge && last.line === s.line && last.to === s.at) {
      last.to = s.at + 1;
      continue;
    }
    const bound = s.edge === 'n' ? plan.rows : plan.cols;
    runs.push({
      edge: s.edge,
      line: s.line,
      from: s.at,
      to: s.at + 1,
      street: s.line === 0 || s.line === bound,
    });
  }
  return runs;
}

/** For each run, 0 when nobody is near, else +1/-1: the side of the wall line
 *  (positive = +z for 'n', +x for 'w') the nearest agent stands on. */
export function doorTriggers(
  runs: readonly DoorRun[],
  agents: Float32Array,
  count: number,
  stride = AGENT_STRIDE,
): Int8Array {
  const out = new Int8Array(runs.length);
  const best = new Float32Array(runs.length).fill(Infinity);
  for (let i = 0; i < count; i++) {
    const x = agents[i * stride]!;
    const z = agents[i * stride + 1]!;
    for (let r = 0; r < runs.length; r++) {
      const d = runs[r]!;
      const along = d.edge === 'n' ? x : z;
      const across = (d.edge === 'n' ? z : x) - d.line;
      if (along < d.from - 0.2 || along > d.to + 0.2 || Math.abs(across) > DOOR_REACH) continue;
      if (Math.abs(across) < best[r]!) {
        best[r] = Math.abs(across);
        out[r] = across >= 0 ? 1 : -1;
      }
    }
  }
  return out;
}

const SKY_KEYS: [number, number, number][] = [
  // hour, zenith, horizon
  [0, 0x05070f, 0x111428],
  [4.5, 0x05070f, 0x111428],
  [6, 0x2a3a70, 0xe0905e],
  [8, 0x3f7fd0, 0xa9cdee],
  [12, 0x2f6fd6, 0xc2def6],
  [16.5, 0x3b72c8, 0xb6d2ee],
  [18.5, 0x283a7a, 0xe7915a],
  [20, 0x0b0e22, 0x2a2140],
  [24, 0x05070f, 0x111428],
];

/** Sky colours at an in-game hour (0–24, fractional). */
export function skyAt(
  hour: number,
  zenith = new THREE.Color(),
  horizon = new THREE.Color(),
): { zenith: THREE.Color; horizon: THREE.Color } {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < SKY_KEYS.length - 2 && SKY_KEYS[i + 1]![0] <= h) i++;
  const [h0, z0, r0] = SKY_KEYS[i]!;
  const [h1, z1, r1] = SKY_KEYS[i + 1]!;
  const t = THREE.MathUtils.smoothstep(h, h0, h1);
  const c = new THREE.Color();
  zenith.setHex(z0).lerp(c.setHex(z1), t);
  horizon.setHex(r0).lerp(c.setHex(r1), t);
  return { zenith, horizon };
}

/** 1 at night, 0 by day: lamps on from dusk (18:30–19:30) to dawn (5:30–6:30). */
export function nightAt(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  return Math.max(
    1 - THREE.MathUtils.smoothstep(h, 5.5, 6.5),
    THREE.MathUtils.smoothstep(h, 18.5, 19.5),
  );
}

/** For a wall on the lot boundary: its side and a matrix whose local -z points
 *  out of the lot (segment along local +x from 0 to 1). Null for interior walls. */
export function boundaryNormal(
  w: FloorPlanView['walls'][number],
  plan: FloorPlanView,
  len = 1,
): { side: StreetSide; m: THREE.Matrix4 } | null {
  if (w.edge === 'n') {
    if (w.row === 0) return { side: 'n', m: at(w.col, 0, 0) };
    if (w.row === plan.rows) return { side: 's', m: at(w.col + len, 0, plan.rows, Math.PI) };
    return null;
  }
  if (w.col === 0) return { side: 'w', m: at(0, 0, w.row + len, Math.PI / 2) };
  if (w.col === plan.cols) return { side: 'e', m: at(plan.cols, 0, w.row, -Math.PI / 2) };
  return null;
}

export function boundaryKey(plan: FloorPlanView): string {
  let k = '';
  for (const w of plan.walls)
    if (boundaryNormal(w, plan)) k += `${w.edge}${w.col},${w.row}${w.door ? 'd' : ''};`;
  return k;
}

export function radialTexture(): THREE.Texture {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2);
      const a = Math.max(0, 1 - d) ** 2;
      const i = (y * n + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  const t = new THREE.DataTexture(data, n, n);
  t.needsUpdate = true;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  return t;
}

/** "CASINO" in marquee letters with a bulb border, drawn once on a canvas. */
export function signTexture(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 208;
  const g = c.getContext('2d')!;
  g.fillStyle = '#120a10';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#ffd36b';
  for (let x = 16; x < c.width; x += 28) {
    for (const y of [14, c.height - 14]) {
      g.beginPath();
      g.arc(x, y, 6, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.font = 'bold 132px Georgia, "Times New Roman", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 10;
  g.strokeStyle = '#b8121e';
  g.strokeText('CASINO', c.width / 2, c.height / 2 + 6);
  g.fillStyle = '#fff1c8';
  g.fillText('CASINO', c.width / 2, c.height / 2 + 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
