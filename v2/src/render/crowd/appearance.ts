// Crowd appearance tables, outfit palette texture, clip selection, and deterministic look hashing.

import * as THREE from 'three';
import { AgentKind, Anim } from '@/shared/contracts';

/** Camera distance bands: full VAT mesh, reduced VAT mesh, billboard. The
 *  full mesh (1.6k tris, shadow-casting) stops at 14 m; beyond that a 500-guest
 *  floor seen at eye level was spending ~400k triangles on faces too small to
 *  tell apart. */
export const CROWD_LOD = [14, 48] as const;

/** VAT clip indices past the Anim ids (human.py CLIPS order). */
export const CLIP_DEAL = 7;
export const CLIP_STANDPLAY = 8;
export const CLIP_PRESS = 9;
export const CLIP_CHIPS = 10;
export const CLIP_SPIN = 11;
export const CLIP_CLAP = 12;

/** Mesh parts (human.py PARTS order); bit n-1 of aStyle shows part n. */
export const PARTS = [
  'male',
  'female',
  'hairCap',
  'hairLong',
  'hairBun',
  'hairPony',
  'hairCurly',
  'skirt',
  'jacket',
  'vestM',
  'vestF',
  'bowtie',
  'tie',
  'bibM',
  'bibF',
  'apron',
  'fedora',
  'cap',
  'cowboy',
] as const;
export type Part = (typeof PARTS)[number];

export function partBit(p: Part): number {
  return 1 << PARTS.indexOf(p);
}

/** Parts each build never wears. Each LOD is drawn twice, once per build,
 *  with these parts' triangles left out of that draw's index buffer, so a
 *  draw only carries the hidden (collapsed) parts its build might wear. */
export const MALE_NEVER = (
  ['female', 'hairLong', 'hairBun', 'hairPony', 'skirt', 'vestF', 'bibF'] as const
).reduce((m, p) => m | partBit(p), 0);

export const FEMALE_NEVER = (['male', 'tie', 'vestM', 'bibM', 'fedora'] as const).reduce(
  (m, p) => m | partBit(p),
  0,
);

export const FEMALE_BIT = 1 << 1;

// Rows 0..31 outfits (16 columns, one per region: skin, hair, top, bottom,
// shoes, accent, forearm, eyes, vest/apron, mouth, hat; forearm alpha 0 = bare
// arm → skin), 32..39 skin, 40..47 hair. An entry is
// [top, bottom, shoes, accent, forearm (-1 = bare), vest/apron, hat].
const OUTFITS: number[][] = [
  [0x1fa5a0, 0xc8b48a, 0xe8e8e8, 0x1fa5a0, -1], // tourist
  [0x1c2340, 0x1c2340, 0x111111, 0xd9a441, 0x1c2340], // high roller
  [0xb3172f, 0xb3172f, 0x111111, 0xb3172f, -1], // red dress
  [0x6b6f7a, 0x2f4a7a, 0xf0f0f0, 0x6b6f7a, 0x6b6f7a], // hoodie
  [0x8a2a20, 0x3a4f80, 0x5a3418, 0xc8a050, 0x8a2a20], // cowboy
  [0x9d86c8, 0xd8d0c0, 0xd8c8a8, 0x9d86c8, -1], // retiree
  [0xff5fa2, 0x1c1b22, 0xff5fa2, 0xff5fa2, -1], // party
  [0x50545e, 0x50545e, 0x111111, 0xb3172f, 0x50545e], // grey suit
  [0xe0b020, 0x2a3550, 0xf0f0f0, 0xe0b020, -1], // polo
  [0x2f6b3a, 0x1c1b22, 0x5a3418, 0xf0f0f0, 0x2f6b3a], // green jacket
  [0xececec, 0x1c1b22, 0x111111, 0x1c1b22, 0xececec], // shirt & tie
  [0xe0661a, 0x3a4f80, 0xf0f0f0, 0xe0661a, -1], // orange tee
  [0xf2f2f2, 0x15151a, 0x111111, 0xc01a2e, 0xf2f2f2, 0x15151a], // 12 dealer: white shirt, black vest, red bowtie
  [0x3d6a8f, 0x3d6a8f, 0x1a1a1a, 0xf0c020, -1], // 13 janitor overalls, hi-vis stripe
  [0x15161c, 0x15161c, 0x0c0c0c, 0x2a2a34, 0x15161c], // 14 security suit
  [0x6a1a2c, 0x1c1b22, 0x111111, 0xd9a441, 0x6a1a2c], // 15 staff
  [0x5a2bb0, 0x1c1b22, 0x111111, 0xf2c14e, 0x5a2bb0], // 16 avatar
  [0xf2f2f2, 0x15151a, 0x111111, 0x15151a, 0xf2f2f2, 0x5a1420], // 17 bartender: burgundy vest and apron, black bow tie
  [0x15151a, 0x15151a, 0x111111, 0xd9a441, -1, 0xf2f2f2], // 18 waitress: white apron
  [0xf2f2f2, 0x1c2340, 0x111111, 0x1c2340, 0xf2f2f2, 0x1c2340], // 19 cashier: navy waistcoat
  [0x2a2a32, 0x2a2a32, 0x0c0c0c, 0xd9a441, 0x2a2a32], // 20 pit boss: charcoal suit, gold tie
  [0x8a8f98, 0xe0661a, 0x2a2018, 0xe0661a, -1, 0, 0xe0661a], // 21 mechanic: orange overalls and cap
];

/** Hat colours by outfit when the outfit doesn't set one. */
const HAT_DEFAULT = 0x2a2a30;
const COWBOY_HAT = 0x6a4020;
const MOUTH = 0x7a3030;
const GUEST_OUTFITS = 12;
const KIND_OUTFIT: Record<number, number> = {
  [AgentKind.Dealer]: 12,
  [AgentKind.Janitor]: 13,
  [AgentKind.Security]: 14,
  [AgentKind.Staff]: 15,
  [AgentKind.Avatar]: 16,
};
/** Staff variant (worker snapshot STAFF_VARIANT) → outfit row. */
const STAFF_OUTFIT = [15, 17, 18, 19, 20, 21];
export const SKIN = [
  0xf6d1b0, 0xe8b48a, 0xd29b6c, 0xb07a50, 0x8d5a3a, 0x6a4028, 0xf2c6a0, 0xc48860,
];
export const HAIR = [
  0x1a1410, 0x3a2414, 0x6a4020, 0xa87038, 0xd8b060, 0xb0b0b0, 0xe8e8e8, 0x8a2a14,
];

export function paletteTexture(): THREE.DataTexture {
  const W = 16;
  const H = 64;
  const data = new Uint8Array(W * H * 4);
  const c = new THREE.Color();
  const put = (row: number, col: number, hex: number, a = 255) => {
    c.setHex(hex, THREE.SRGBColorSpace);
    const i = (row * W + col) * 4;
    // Stored linear so the shader can multiply straight into diffuseColor.
    data[i] = Math.round(c.r * 255);
    data[i + 1] = Math.round(c.g * 255);
    data[i + 2] = Math.round(c.b * 255);
    data[i + 3] = a;
  };
  OUTFITS.forEach(([top, bottom, shoes, accent, forearm, vest, hat], r) => {
    put(r, 2, top!);
    put(r, 3, bottom!);
    put(r, 4, shoes!);
    put(r, 5, accent!);
    put(r, 6, forearm! < 0 ? 0 : forearm!, forearm! < 0 ? 0 : 255);
    put(r, 7, 0x141018);
    put(r, 8, vest || accent!);
    put(r, 9, MOUTH);
    put(r, 10, hat || (r === 4 ? COWBOY_HAT : HAT_DEFAULT));
  });
  SKIN.forEach((s, i) => put(32 + i, 0, s));
  HAIR.forEach((h, i) => put(40 + i, 0, h));
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
}

/** Machines you press a button on; everything else seated is a table you bet chips at. */
const PRESS_GAMES = new Set(['', 'slots', 'pachinko', 'keno', 'bingo']);

/** The VAT clip for a sim anim, given the game at the agent's spot (A9). */
export function simClip(simAnim: number, kind: number, game: string | undefined): number {
  if (simAnim === Anim.StandPlay) return CLIP_STANDPLAY;
  if (simAnim !== Anim.Play) return simAnim;
  if (kind === AgentKind.Dealer) return game === 'roulette' ? CLIP_SPIN : CLIP_DEAL;
  if (game === undefined) return Anim.Play;
  return PRESS_GAMES.has(game) ? CLIP_PRESS : CLIP_CHIPS;
}

/** Outfit row, scale and worn parts for an agent, from its kind, variant and hash (A9). */
export function lookFor(
  kind: number,
  variant: number,
  h: number,
): { outfit: number; style: number; scale: number; female: boolean } {
  const pick = <T>(xs: readonly T[], salt: number): T => xs[(h >>> salt) % xs.length]!;
  const female = kind === AgentKind.Guest ? (h >>> 8) % 2 === 0 : (h >>> 8) % 3 === 0;
  const scale = (0.93 + (((h >>> 12) % 100) / 100) * 0.12) * (female ? 0.96 : 1);
  const bit = partBit;
  let style = bit(female ? 'female' : 'male');
  let outfit: number;
  let hair: number;
  if (kind === AgentKind.Guest) {
    outfit = ((variant | 0) * 5 + (h % 7)) % GUEST_OUTFITS;
    hair = female
      ? pick(
          [
            bit('hairCap') | bit('hairLong'),
            bit('hairCap') | bit('hairBun'),
            bit('hairCap') | bit('hairPony'),
            bit('hairCurly'),
            bit('hairCap'),
            bit('hairCap') | bit('hairLong'),
          ],
          3,
        )
      : pick([bit('hairCap'), bit('hairCap'), 0, bit('hairCurly'), bit('hairCap')], 3);
    const roll = (h >>> 26) % 10; // 0..9
    // Suits and jackets; ties on the men.
    if (outfit === 1 || outfit === 7 || outfit === 9) style |= bit('jacket');
    if (!female && (outfit === 1 || outfit === 7 || outfit === 10)) style |= bit('tie');
    // Dresses and skirts.
    if (female && (outfit === 2 || outfit === 6 || roll < 3)) style |= bit('skirt');
    // Hats: the cowboy's, a high roller's fedora, caps on casual clothes.
    let hat = 0;
    if (outfit === 4 && roll < 7) hat = bit('cowboy');
    else if (outfit === 1 && !female && roll < 3) hat = bit('fedora');
    else if ((outfit === 0 || outfit === 3 || outfit === 8 || outfit === 11) && roll < 2)
      hat = bit('cap');
    if (hat)
      hair = hair & bit('hairCurly') ? bit('hairCap') : hair & ~(bit('hairBun') | bit('hairPony'));
    style |= hat;
  } else {
    outfit =
      kind === AgentKind.Staff ? (STAFF_OUTFIT[variant | 0] ?? 15) : (KIND_OUTFIT[kind] ?? 15);
    hair = female
      ? pick([bit('hairCap') | bit('hairBun'), bit('hairCap') | bit('hairPony'), bit('hairCap')], 3)
      : pick([bit('hairCap'), bit('hairCap'), 0], 3);
    const vest = bit(female ? 'vestF' : 'vestM');
    const bib = bit(female ? 'bibF' : 'bibM');
    const tie = female ? 0 : bit('tie');
    switch (outfit) {
      case 12:
        style |= vest | bit('bowtie');
        break; // dealer
      case 13:
        style |= bib | bit('cap');
        hair &= bit('hairCap');
        break; // janitor
      case 14:
        style |= bit('jacket') | tie;
        break; // security
      case 17:
        style |= vest | bit('bowtie') | bit('apron');
        break; // bartender
      case 18:
        style |= bit('apron') | (female ? bit('skirt') : 0);
        break; // waitress
      case 19:
        style |= vest;
        break; // cashier
      case 20:
        style |= bit('jacket') | tie;
        break; // pit boss
      case 21:
        style |= bib | bit('cap');
        hair &= bit('hairCap');
        break; // mechanic
    }
  }
  return { outfit, style: style | hair, scale, female };
}

export function hash32(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
