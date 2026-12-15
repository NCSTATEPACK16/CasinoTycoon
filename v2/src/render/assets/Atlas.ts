// One 2048-wide canvas holding every printed surface: felt layouts, reel windows,
// slot toppers, neon words, the big-six face. Painting them in code keeps the
// text crisp at any zoom and lets every static asset share a single material
// (see Palette.ts). Variant decals stack `rows` copies vertically; the object
// shader offsets v by the instance's variant (ObjectLayer sets it).

import * as THREE from 'three';
import { MAX_REELS, REEL_CELL, SHEET_ORDER, STRIP_MAX } from '../fx/reels';
import { AMERICAN, EUROPEAN } from '../fx/wheel';
import marbleUrl from '../../../assets/textures/marble_01_diff_512.jpg?url';
import velvetUrl from '../../../assets/textures/velour_velvet_diff_512.jpg?url';
import asphaltUrl from '../../../assets/textures/clean_asphalt_diff_512.jpg?url';
import paversUrl from '../../../assets/textures/concrete_pavers_diff_512.jpg?url';
import facadeUrl from '../../../assets/textures/beige_wall_001_diff_512.jpg?url';
import {
  blackjackFelt,
  cardFaces,
  carnivalFelt,
  crapsFelt,
  dieFaces,
  rouletteFelt,
  rouletteWheel,
  uthFelt,
} from './atlas/felts';
import {
  barShelf,
  bigSixFace,
  bingoBoard,
  kenoBoard,
  marqueeSign,
  menuBoard,
  neonWords,
  pachinkoFace,
  pennyScreen,
  pennyTopper,
  plaque,
  reelStrips,
  restroomSign,
  slotReels,
  slotTopper,
  vpScreen,
} from './atlas/machines';
import { CARD_CELL_H, CARD_CELL_W, bleed } from './atlas/primitives';
import {
  CARPETS,
  atmScreen,
  atmSign,
  carpet,
  flatStandIn,
  marble,
  tileFloor,
  velvetStandIn,
  wallpaper,
  water,
  woodFloor,
} from './atlas/surfaces';

/** Atlas tiles painted from CC0 photo textures (assets/CREDITS.md) once they load;
 *  until then (and in tests) the procedural stand-in shows. */
const TEX_IMAGES: Record<string, string> = {
  texMarble: marbleUrl,
  texVelvet: velvetUrl,
  // A11 exterior: one tile per street square, sidewalk slab and metre of facade.
  texAsphalt: asphaltUrl,
  texPavers: paversUrl,
  texFacade: facadeUrl,
};

export interface UvRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** For variant decals: rows stacked downward, and the v step between them. */
  rows: number;
  stepV: number;
}

type Painter = (g: CanvasRenderingContext2D, w: number, h: number, row: number) => void;

const SIZE = 2048;
const PAD = 6;

interface DecalSpec {
  w: number;
  h: number;
  rows?: number;
  paint: Painter;
}

const DECALS: Record<string, DecalSpec> = {
  // Rows follow the table's rules: 3:2 S17, 3:2 H17, 6:5 S17, 6:5 H17.
  bjFelt: {
    w: 512,
    h: 288,
    rows: 4,
    paint: (g, w, h, r) => blackjackFelt(g, w, h, r, '#1b7a44', '#f4e7c1'),
  },
  bjFeltHL: {
    w: 512,
    h: 288,
    rows: 4,
    paint: (g, w, h, r) => blackjackFelt(g, w, h, r, '#20193d', '#e8c06a'),
  },
  crapsFelt: { w: 640, h: 352, paint: crapsFelt },
  rouletteFelt: { w: 512, h: 224, paint: rouletteFelt },
  rouletteWheel: { w: 256, h: 256, paint: (g, w, h) => rouletteWheel(g, w, h, EUROPEAN) },
  // The double-zero head the floor spins on an American table (render/fx/wheel.ts).
  rouletteWheelUS: { w: 256, h: 256, paint: (g, w, h) => rouletteWheel(g, w, h, AMERICAN) },
  // A die's six faces, 1–3 on the top row and 4–6 below (render/fx/TableParts.ts).
  dieFaces: { w: 192, h: 128, paint: dieFaces },
  uthFelt: { w: 512, h: 288, paint: uthFelt },
  carnivalFelt: { w: 512, h: 288, paint: carnivalFelt },
  slotReels: { w: 192, h: 128, paint: slotReels },
  // Every par sheet's real reel strips, one column per reel; the object
  // shader scrolls the reel windows through them (render/fx/reels.ts).
  reelStrips: {
    w: SHEET_ORDER.length * MAX_REELS * REEL_CELL,
    h: STRIP_MAX * REEL_CELL,
    paint: reelStrips,
  },
  slotTopper: { w: 256, h: 96, rows: 4, paint: slotTopper },
  pennyScreen: { w: 192, h: 160, rows: 3, paint: pennyScreen },
  pennyTopper: { w: 256, h: 96, rows: 3, paint: pennyTopper },
  vpScreen: { w: 192, h: 144, paint: vpScreen },
  pachinkoFace: { w: 192, h: 256, paint: pachinkoFace },
  bigSixFace: { w: 384, h: 384, paint: bigSixFace },
  neonWords: { w: 384, h: 128, rows: 6, paint: neonWords },
  marquee: { w: 512, h: 160, rows: 3, paint: marqueeSign },
  menuBoard: { w: 384, h: 160, paint: menuBoard },
  barShelf: { w: 512, h: 192, paint: barShelf },
  cageSign: { w: 384, h: 96, paint: (g, w, h) => plaque(g, w, h, 'CASHIER') },
  restroomSign: { w: 256, h: 96, paint: restroomSign },
  kenoBoard: { w: 384, h: 192, paint: kenoBoard },
  bingoBoard: { w: 512, h: 192, paint: bingoBoard },
  wallpaper: { w: 256, h: 256, paint: wallpaper },
  carpetRed: { w: 256, h: 256, paint: (g, w, h) => carpet(g, w, h, CARPETS.red) },
  carpetBlue: { w: 256, h: 256, paint: (g, w, h) => carpet(g, w, h, CARPETS.blue) },
  marble: { w: 256, h: 256, paint: (g, w, h) => marble(g, w, h) },
  wood: { w: 256, h: 256, paint: woodFloor },
  tile: { w: 256, h: 256, paint: tileFloor },
  // All 52 faces, rank across (2…A) and suit down (♣ ♦ ♥ ♠), then the back
  // at the start of a fifth row: the dealt cards on the felt (render/fx/felt.ts).
  cardFaces: { w: 13 * CARD_CELL_W, h: 5 * CARD_CELL_H, paint: cardFaces },
  // A10 decor. tex* tiles are photo textures (TEX_IMAGES) over a stand-in.
  texMarble: { w: 256, h: 256, paint: (g, w, h) => marble(g, w, h, false) },
  texVelvet: { w: 256, h: 256, paint: velvetStandIn },
  texAsphalt: { w: 256, h: 256, paint: (g, w, h) => flatStandIn(g, w, h, '#3a3a3c') },
  texPavers: { w: 256, h: 256, paint: (g, w, h) => flatStandIn(g, w, h, '#9a968f') },
  texFacade: { w: 256, h: 256, paint: (g, w, h) => flatStandIn(g, w, h, '#d8ccb6') },
  // Fountain water; tiles seamlessly because the shader scrolls it (SurfaceFlag.Scroll).
  water: { w: 256, h: 256, paint: water },
  atmScreen: { w: 192, h: 128, paint: atmScreen },
  atmSign: { w: 256, h: 96, paint: atmSign },
};

export class DecalAtlas {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  readonly texture: THREE.Texture;
  readonly white: UvRect;
  readonly height: number;
  private rects = new Map<string, UvRect>();
  private px = new Map<string, { x: number; y: number; w: number; h: number }>();
  private disposed = false;

  constructor() {
    // Shelf-pack tallest first; the canvas is as tall as the packing needs.
    const order = Object.entries(DECALS).sort(
      (a, b) => b[1].h * (b[1].rows ?? 1) - a[1].h * (a[1].rows ?? 1),
    );
    const slots: { key: string; d: DecalSpec; x: number; y: number }[] = [];
    let x = 64;
    let y = 0;
    let shelf = 64;
    for (const [key, d] of order) {
      const h = d.h * (d.rows ?? 1);
      if (x + d.w + PAD * 2 > SIZE) {
        x = 0;
        y += shelf;
        shelf = 0;
      }
      slots.push({ key, d, x: x + PAD, y: y + PAD });
      x += d.w + PAD * 2;
      shelf = Math.max(shelf, h + PAD * 2);
    }
    this.height = Math.ceil((y + shelf) / 256) * 256;
    const canvas =
      typeof document !== 'undefined'
        ? Object.assign(document.createElement('canvas'), { width: SIZE, height: this.height })
        : new OffscreenCanvas(SIZE, this.height);
    this.canvas = canvas;
    const g = canvas.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, SIZE, this.height);
    this.white = this.toUv(8, 8, 48, 48, 1);
    for (const { key, d, x: sx, y: sy } of slots) {
      const rows = d.rows ?? 1;
      for (let r = 0; r < rows; r++) {
        g.save();
        g.translate(sx, sy + r * d.h);
        g.beginPath();
        g.rect(0, 0, d.w, d.h);
        g.clip();
        d.paint(g, d.w, d.h, r);
        g.restore();
      }
      bleed(g, sx, sy, d.w, d.h * rows, PAD);
      this.rects.set(key, this.toUv(sx, sy, d.w, d.h, rows));
      this.px.set(key, { x: sx, y: sy, w: d.w, h: d.h * rows });
    }
    const tex = new THREE.CanvasTexture(canvas as HTMLCanvasElement);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture = tex;
  }

  rect(key: string): UvRect {
    const r = this.rects.get(key);
    if (!r) {
      console.warn(`DecalAtlas: unknown decal '${key}'`);
      return this.white;
    }
    return r;
  }

  /** Paint the photo-texture tiles (TEX_IMAGES) over their stand-ins. Browser only. */
  async loadImages(): Promise<void> {
    if (typeof createImageBitmap === 'undefined' || typeof fetch === 'undefined') return;
    const g = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    await Promise.all(
      Object.entries(TEX_IMAGES).map(async ([key, url]) => {
        const r = this.px.get(key);
        if (!r) return;
        try {
          const img = await createImageBitmap(await (await fetch(url)).blob());
          if (this.disposed) {
            img.close();
            return;
          }
          g.drawImage(img, r.x, r.y, r.w, r.h);
          img.close();
          bleed(g, r.x, r.y, r.w, r.h, PAD);
          this.texture.needsUpdate = true;
        } catch (e) {
          console.warn(`DecalAtlas: ${key} image failed`, e);
        }
      }),
    );
  }

  has(key: string): boolean {
    return this.rects.has(key);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.texture.dispose();
  }

  private toUv(x: number, y: number, w: number, h: number, rows: number): UvRect {
    // CanvasTexture flips Y, so canvas top is v = 1. Inset half a texel.
    const i = 0.5;
    const H = this.height;
    return {
      u0: (x + i) / SIZE,
      u1: (x + w - i) / SIZE,
      v1: 1 - (y + i) / H,
      v0: 1 - (y + h - i) / H,
      rows,
      stepV: h / H,
    };
  }
}
