// Slot reels/toppers, electronic game faces, signage, and facility board painters.

import { PAR_SHEETS } from '@/sim/games/slots/sheets';
import { MAX_REELS, REEL_CELL, SHEET_ORDER, STRIP_MAX } from '../../fx/reels';
import { FELT_FONT, SIGN_FONT, ring, text } from './primitives';

/** The reel window behind the glass: the shader draws the reels in it; this
 *  is the dark surround it shows outside them. */
export function slotReels(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#0b0b10';
  g.fillRect(0, 0, w, h);
}

/** A strip of symbols per reel per sheet, top to bottom in strip order. */
export function reelStrips(g: CanvasRenderingContext2D): void {
  const C = REEL_CELL;
  SHEET_ORDER.forEach((id, si) => {
    const sheet = PAR_SHEETS[id]!;
    const video = sheet.rows === 3;
    sheet.reels.forEach((reel, r) => {
      const x = (si * MAX_REELS + r) * C;
      // Classic reels are printed on cream; video reels glow on a dark screen.
      g.fillStyle = video ? '#0d1424' : '#f4ecd8';
      g.fillRect(x, 0, C, STRIP_MAX * C);
      reel.stops.forEach((sym, i) => reelSymbol(g, sym, x + C / 2, i * C + C / 2, C, video));
    });
  });
}

/** One reel symbol, centred on (x, y) in a cell of size c. */
function reelSymbol(
  g: CanvasRenderingContext2D,
  sym: string,
  x: number,
  y: number,
  c: number,
  video: boolean,
): void {
  const big = c * 0.62;
  const disc = (dx: number, dy: number, rad: number, fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(x + dx, y + dy, rad, 0, Math.PI * 2);
    g.fill();
  };
  const bars = (n: number) => {
    const bh = c * (n === 1 ? 0.3 : n === 2 ? 0.2 : 0.15);
    for (let k = 0; k < n; k++) {
      const by = y + (k - (n - 1) / 2) * (bh + 3) - bh / 2;
      g.fillStyle = '#111';
      g.fillRect(x - c * 0.38, by, c * 0.76, bh);
      text(g, 'BAR', x, by + bh / 2 + 1, Math.max(8, bh * 0.8), '#f4ecd8', SIGN_FONT, '900');
    }
  };
  const label = (t: string, color: string, size = big) => {
    g.save();
    g.shadowColor = video ? color : 'transparent';
    g.shadowBlur = video ? 6 : 0;
    text(g, t, x, y + 1, size, color, SIGN_FONT, '900');
    g.restore();
  };
  switch (sym) {
    case '-':
      return;
    case 'CH':
      g.strokeStyle = '#2e7d32';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x - c * 0.14, y + c * 0.06);
      g.quadraticCurveTo(x, y - c * 0.3, x + c * 0.16, y - c * 0.3);
      g.moveTo(x + c * 0.14, y + c * 0.08);
      g.quadraticCurveTo(x + c * 0.1, y - c * 0.2, x + c * 0.16, y - c * 0.3);
      g.stroke();
      disc(-c * 0.14, c * 0.14, c * 0.15, '#c8102e');
      disc(c * 0.14, c * 0.16, c * 0.15, '#e01e3c');
      return;
    case 'B1':
      return bars(1);
    case 'B2':
      return bars(2);
    case 'B3':
      return bars(3);
    case '7':
      g.save();
      g.lineWidth = 4;
      g.strokeStyle = '#3a0000';
      g.font = `900 ${big * 1.1}px ${SIGN_FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.strokeText('7', x, y + 2);
      g.restore();
      return label('7', '#d01818', big * 1.1);
    case 'DI':
      g.fillStyle = '#29b6f6';
      g.beginPath();
      g.moveTo(x, y - c * 0.36);
      g.lineTo(x + c * 0.3, y);
      g.lineTo(x, y + c * 0.36);
      g.lineTo(x - c * 0.3, y);
      g.closePath();
      g.fill();
      g.strokeStyle = '#e1f5fe';
      g.lineWidth = 2;
      g.stroke();
      return;
    case 'PE':
      disc(0, 0, c * 0.26, '#eef2f7');
      disc(-c * 0.08, -c * 0.08, c * 0.08, '#ffffff');
      return;
    case 'CO':
      disc(0, 0, c * 0.3, '#f2c14e');
      disc(0, 0, c * 0.22, '#d9a441');
      return label('$', '#7a4f00', big * 0.7);
    case 'RO':
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        disc(Math.cos(a) * c * 0.13, Math.sin(a) * c * 0.13, c * 0.14, '#e8336d');
      }
      return disc(0, 0, c * 0.1, '#9c0b3a');
    case 'TU':
      g.fillStyle = '#2e7d32';
      g.fillRect(x - 1.5, y, 3, c * 0.36);
      disc(0, -c * 0.04, c * 0.2, '#ff9800');
      disc(-c * 0.12, -c * 0.12, c * 0.1, '#ffb74d');
      return disc(c * 0.12, -c * 0.12, c * 0.1, '#ffb74d');
    case 'BE':
      g.fillStyle = '#f2c14e';
      g.beginPath();
      g.moveTo(x - c * 0.3, y + c * 0.2);
      g.quadraticCurveTo(x - c * 0.22, y - c * 0.34, x, y - c * 0.34);
      g.quadraticCurveTo(x + c * 0.22, y - c * 0.34, x + c * 0.3, y + c * 0.2);
      g.closePath();
      g.fill();
      return disc(0, c * 0.24, c * 0.07, '#b8860b');
    case 'HO':
      g.fillStyle = '#7a4a12';
      g.fillRect(x - c * 0.32, y - c * 0.06, c * 0.64, c * 0.32);
      for (let k = 0; k < 4; k++) disc((k - 1.5) * c * 0.15, -c * 0.1, c * 0.1, '#f2c14e');
      return label('BONUS', '#fff3b0', c * 0.16);
    case 'DR':
      return label('WILD', '#7dff8a', c * 0.3);
    case 'WI':
      return label('WILD', '#ff6ad5', c * 0.3);
    case 'GO':
      return label('WILD', '#ffd34d', c * 0.3);
    case 'T':
      return label('10', '#5ad1ff', big * 0.8);
    case 'A':
    case 'K':
    case 'Q':
    case 'J': {
      const col = { A: '#ff5252', K: '#5ad1ff', Q: '#b388ff', J: '#7dff8a' }[sym];
      return label(sym, col);
    }
    default:
      return label(sym, video ? '#fff' : '#111', big * 0.5);
  }
}

const TOPPERS = [
  ['#7a0d1a', '#ffcf3f', '777', 'JACKPOT'],
  ['#0d2a7a', '#9fe8ff', 'DOUBLE', 'DIAMOND'],
  ['#3d1a00', '#ffb347', 'BUFFALO', 'GOLD'],
  ['#3a0d6a', '#ff7af2', 'LUCKY', 'STARS'],
] as const;

export function slotTopper(g: CanvasRenderingContext2D, w: number, h: number, row: number): void {
  const [bg, fg, a, b] = TOPPERS[row % TOPPERS.length]!;
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, '#000');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  // Sunburst behind the title.
  g.save();
  g.translate(w / 2, h * 0.55);
  for (let i = 0; i < 24; i++) {
    g.rotate((Math.PI * 2) / 24);
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.08)' : 'rgba(255,220,120,0.14)';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(w, -12);
    g.lineTo(w, 12);
    g.fill();
  }
  g.restore();
  g.shadowColor = fg;
  g.shadowBlur = 10;
  text(g, a, w / 2, h * 0.36, 34, fg, SIGN_FONT, '900');
  text(g, b, w / 2, h * 0.75, 24, '#fff', SIGN_FONT, '900');
  g.shadowBlur = 0;
  // Bulb border.
  for (let i = 0; i < 16; i++) {
    g.fillStyle = '#ffe9a8';
    g.beginPath();
    g.arc(8 + (i * (w - 16)) / 15, 5, 3, 0, Math.PI * 2);
    g.arc(8 + (i * (w - 16)) / 15, h - 5, 3, 0, Math.PI * 2);
    g.fill();
  }
}

/** The penny cabinet's video screen: a themed surround and the credits bar.
 *  The shader draws the five reels in the window below the bar. */
export function pennyScreen(g: CanvasRenderingContext2D, w: number, h: number, row: number): void {
  const themes = [
    ['#062a4a', '#5ad1ff'],
    ['#3a0631', '#ff6ad5'],
    ['#063a1c', '#7dff8a'],
  ] as const;
  const [bg, fg] = themes[row % 3]!;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = fg;
  g.lineWidth = 3;
  g.strokeRect(3, 24, w - 6, h - 27);
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, 22);
  text(g, 'CREDITS 1,250   BET 40', w / 2, 11, 11, '#ffd34d', 'monospace', '700');
}

export function pennyTopper(g: CanvasRenderingContext2D, w: number, h: number, row: number): void {
  const names = [
    ['#09223f', '#5ad1ff', 'OCEAN', 'TREASURE'],
    ['#2a0626', '#ff6ad5', 'DRAGON', 'FORTUNE'],
    ['#06301a', '#7dff8a', 'LUCKY', 'CLOVER'],
  ] as const;
  const [bg, fg, a, b] = names[row % 3]!;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.shadowColor = fg;
  g.shadowBlur = 14;
  text(g, a, w / 2, h * 0.36, 30, fg, SIGN_FONT, '900');
  text(g, b, w / 2, h * 0.74, 22, '#fff', SIGN_FONT, '900');
  g.shadowBlur = 0;
}

export function vpScreen(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#0a1f8a';
  g.fillRect(0, 0, w, h);
  const pays = ['ROYAL FLUSH 800', 'STR FLUSH 50', '4 OF A KIND 25', 'FULL HOUSE 9', 'FLUSH 6'];
  pays.forEach((p, i) => text(g, p, w / 2, 12 + i * 13, 10, '#ffe34d', 'monospace', '700'));
  for (let i = 0; i < 5; i++) {
    const x = 10 + i * 35;
    g.fillStyle = '#fff';
    g.fillRect(x, 80, 30, 44);
    const s = ['A♠', 'K♥', 'Q♦', 'J♣', '10♠'][i]!;
    text(
      g,
      s,
      x + 15,
      102,
      13,
      s.includes('♥') || s.includes('♦') ? '#d0141e' : '#111',
      SIGN_FONT,
      '900',
    );
  }
  text(g, 'DEAL', w - 26, h - 9, 10, '#fff', SIGN_FONT, '900');
}

export function pachinkoFace(g: CanvasRenderingContext2D, w: number, h: number): void {
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#ff5fa2');
  grad.addColorStop(1, '#5a2dd6');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (let y = 20; y < h - 40; y += 12)
    for (let x = 10 + ((y / 12) % 2) * 6; x < w - 10; x += 12) g.fillRect(x, y, 2, 2);
  g.fillStyle = '#ffe14d';
  g.beginPath();
  g.arc(w / 2, h * 0.5, 34, 0, Math.PI * 2);
  g.fill();
  text(g, '大当り', w / 2, h * 0.5, 18, '#c0122a', 'sans-serif', '900');
  text(g, 'PACHINKO', w / 2, h - 18, 22, '#fff', SIGN_FONT, '900');
}

export function bigSixFace(g: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const R = w / 2;
  g.fillStyle = '#5a2414';
  g.fillRect(0, 0, w, h);
  const vals = [
    1, 2, 1, 5, 1, 2, 1, 10, 1, 2, 1, 5, 1, 20, 1, 2, 1, 5, 1, 2, 1, 10, 1, 2, 1, 5, 1, 2, 1, 40,
  ];
  const colors: Record<number, string> = {
    1: '#f2e6c4',
    2: '#7fc8ff',
    5: '#9be37a',
    10: '#ffb35a',
    20: '#ff6a6a',
    40: '#c97aff',
  };
  const n = vals.length;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, R * 0.94, a0, a1);
    g.closePath();
    g.fillStyle = colors[vals[i]!]!;
    g.fill();
    g.strokeStyle = '#d9a441';
    g.lineWidth = 2;
    g.stroke();
    g.save();
    g.translate(cx, cy);
    g.rotate((a0 + a1) / 2 + Math.PI / 2);
    text(g, `$${vals[i]}`, 0, -R * 0.78, 15, '#1a1a1a', SIGN_FONT, '900');
    g.restore();
  }
  ring(g, cx, cy, R * 0.95, '#f2c14e', 6);
  g.fillStyle = '#d9a441';
  g.beginPath();
  g.arc(cx, cy, R * 0.3, 0, Math.PI * 2);
  g.fill();
  text(g, 'BIG SIX', cx, cy, 30, '#5a2414', SIGN_FONT, '900');
}

const NEON = [
  ['CASINO', '#ff2e88'],
  ['JACKPOT', '#ffc94d'],
  ['777', '#33e6ff'],
  ['HIGH ROLLER', '#a64dff'],
  ['OPEN 24H', '#5dff9a'],
  ['♠ ♥ ♣ ♦', '#ff4040'],
] as const;

export function neonWords(g: CanvasRenderingContext2D, w: number, h: number, row: number): void {
  const [word, color] = NEON[row % NEON.length]!;
  g.fillStyle = '#05040a';
  g.fillRect(0, 0, w, h);
  g.shadowColor = color;
  for (const blur of [24, 12, 4]) {
    g.shadowBlur = blur;
    text(
      g,
      word,
      w / 2,
      h / 2,
      word.length > 8 ? 46 : 64,
      color,
      '"Brush Script MT", cursive',
      '700',
    );
  }
  g.shadowBlur = 0;
  text(
    g,
    word,
    w / 2,
    h / 2,
    word.length > 8 ? 46 : 64,
    '#fff8fb',
    '"Brush Script MT", cursive',
    '700',
  );
}

export function marqueeSign(g: CanvasRenderingContext2D, w: number, h: number, row: number): void {
  const words = ['HIGH ROLLER', 'GRAND CASINO', 'LUCKY STAR'];
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#2a0a3a');
  grad.addColorStop(1, '#0a0212');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  g.shadowColor = '#ffcf5a';
  g.shadowBlur = 16;
  text(g, words[row % 3]!, w / 2, h * 0.47, 54, '#ffe08a', SIGN_FONT, '900');
  g.shadowBlur = 0;
  text(g, '★ SLOTS · TABLES · SHOWS ★', w / 2, h * 0.82, 18, '#ffffff', SIGN_FONT, '700');
}

export function menuBoard(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#16120e';
  g.fillRect(0, 0, w, h);
  text(g, 'BUFFET', w / 2, 28, 34, '#ffd27a', SIGN_FONT, '900');
  const items = ['BURGER  $12', 'PIZZA  $9', 'TACOS  $8', 'SHRIMP  $16'];
  items.forEach((t, i) =>
    text(
      g,
      t,
      i % 2 ? w * 0.72 : w * 0.28,
      76 + Math.floor(i / 2) * 40,
      20,
      '#fff',
      'monospace',
      '700',
    ),
  );
}

export function barShelf(g: CanvasRenderingContext2D, w: number, h: number): void {
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#2a1610');
  grad.addColorStop(1, '#120a08');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  const colors = ['#7a3b10', '#c7a03a', '#2f6b2a', '#9cc8e8', '#7a0f20', '#d0d0d0', '#b5651d'];
  for (let shelf = 0; shelf < 3; shelf++) {
    const y = 12 + shelf * 60;
    for (let i = 0; i < 18; i++) {
      const x = 10 + i * 28;
      const bh = 34 + ((i * 7 + shelf * 3) % 12);
      g.fillStyle = colors[(i + shelf * 2) % colors.length]!;
      g.fillRect(x, y + 48 - bh, 14, bh);
      g.fillRect(x + 4, y + 48 - bh - 10, 6, 10);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(x + 2, y + 48 - bh + 4, 3, bh - 8);
    }
    g.fillStyle = '#d9a441';
    g.fillRect(0, y + 48, w, 4);
  }
}

export function plaque(g: CanvasRenderingContext2D, w: number, h: number, s: string): void {
  g.fillStyle = '#120c06';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#d9a441';
  g.lineWidth = 4;
  g.strokeRect(6, 6, w - 12, h - 12);
  text(g, s, w / 2, h / 2 + 2, 46, '#f2c14e', FELT_FONT, '700');
}

export function restroomSign(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#1b3a5a';
  g.fillRect(0, 0, w, h);
  text(g, '🚹  RESTROOMS  🚺', w / 2, h / 2, 22, '#fff', SIGN_FONT, '900');
}

export function kenoBoard(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#0b0b16';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 80; i++) {
    const x = 12 + (i % 16) * 23;
    const y = 30 + Math.floor(i / 16) * 30;
    const hit = (i * 37) % 7 === 0;
    g.fillStyle = hit ? '#ffd34d' : '#2a2a40';
    g.fillRect(x, y, 20, 24);
    text(g, String(i + 1), x + 10, y + 12, 11, hit ? '#000' : '#9a9ac0', 'monospace', '700');
  }
  text(g, 'KENO', w / 2, 14, 18, '#ff4fa0', SIGN_FONT, '900');
}

export function bingoBoard(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#0a1a2a';
  g.fillRect(0, 0, w, h);
  'BINGO'.split('').forEach((c, r) => {
    text(g, c, 20, 22 + r * 36, 26, '#ff5a5a', SIGN_FONT, '900');
    for (let i = 0; i < 15; i++) {
      const on = (i * 13 + r * 7) % 5 === 0;
      g.fillStyle = on ? '#ffe14d' : '#203a55';
      g.beginPath();
      g.arc(54 + i * 30, 22 + r * 36, 12, 0, Math.PI * 2);
      g.fill();
      text(
        g,
        String(r * 15 + i + 1),
        54 + i * 30,
        22 + r * 36,
        10,
        on ? '#000' : '#8ab',
        'monospace',
        '700',
      );
    }
  });
}
