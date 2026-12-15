// Table felt, roulette wheel, dice, and playing-card atlas painters.

import {
  CARD_CELL_H,
  CARD_CELL_W,
  FELT_FONT,
  SIGN_FONT,
  arcText,
  chipStack,
  feltBase,
  ring,
  text,
} from './primitives';

const RED_NUMS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export function blackjackFelt(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  row: number,
  felt: string,
  ink: string,
): void {
  const pays = row & 2 ? '6 TO 5' : '3 TO 2';
  const soft17 =
    row & 1 ? 'Dealer must hit soft 17' : 'Dealer must draw to 16 and stand on all 17s';
  feltBase(g, w, h, felt);
  // The table is a kidney: dealer at the top (v = 1, back), players around the arc.
  const cx = w / 2;
  const cy = -h * 0.55;
  g.strokeStyle = ink;
  g.fillStyle = ink;
  arcText(g, `BLACKJACK PAYS ${pays}`, cx, cy, h * 1.02, Math.PI / 2, `bold 22px ${FELT_FONT}`);
  arcText(g, soft17, cx, cy, h * 1.18, Math.PI / 2, `italic 14px ${FELT_FONT}`);
  g.lineWidth = 2;
  g.beginPath();
  g.arc(cx, cy, h * 1.27, Math.PI * 0.2, Math.PI * 0.8);
  g.stroke();
  arcText(g, 'INSURANCE PAYS 2 TO 1', cx, cy, h * 1.34, Math.PI / 2, `bold 13px ${FELT_FONT}`);
  g.beginPath();
  g.arc(cx, cy, h * 1.41, Math.PI * 0.2, Math.PI * 0.8);
  g.stroke();
  // Five betting spots around the arc.
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (0.27 + i * 0.115);
    const r = h * 1.53;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    ring(g, x, y, 17, ink, 2.5);
    g.save();
    g.translate(x, y);
    g.rotate(a - Math.PI / 2);
    g.strokeRect(-14, -50, 28, 24);
    g.restore();
  }
  // Chip tray recess and shoe outline at the dealer edge.
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(cx - 90, 4, 180, 30);
  const chips = ['#c0392b', '#2e86de', '#27ae60', '#111', '#8e44ad', '#f1c40f'];
  chips.forEach((c, i) => chipStack(g, cx - 75 + i * 30, 19, c, 11));
  g.strokeStyle = ink;
  g.lineWidth = 1.5;
  g.strokeRect(w * 0.78, 10, 46, 28);
  g.strokeRect(w * 0.12, 10, 40, 28);
}

export function crapsFelt(g: CanvasRenderingContext2D, w: number, h: number): void {
  feltBase(g, w, h, '#17723f');
  const ink = '#f7efd8';
  const yel = '#f5d142';
  const red = '#e23b3b';
  g.strokeStyle = ink;
  g.lineWidth = 2.5;
  // Two mirrored player sides around a centre proposition box.
  const mid = w / 2;
  const propW = w * 0.22;
  for (const side of [-1, 1]) {
    g.save();
    g.translate(mid, 0);
    g.scale(side, 1);
    const x0 = propW / 2 + 6;
    const x1 = w / 2 - 12;
    // Place numbers row.
    const nums = ['4', '5', 'SIX', '8', 'NINE', '10'];
    const bw = (x1 - x0) / 6;
    for (let i = 0; i < 6; i++) {
      const bx = x0 + i * bw;
      g.strokeRect(bx, 18, bw, h * 0.26);
      g.save();
      g.translate(bx + bw / 2, 18 + h * 0.13);
      g.scale(side, 1);
      text(g, nums[i]!, 0, 0, i === 2 || i === 4 ? 18 : 26, ink, SIGN_FONT, '900');
      g.restore();
    }
    // Come box.
    g.strokeRect(x0, 18 + h * 0.26, x1 - x0, h * 0.2);
    g.save();
    g.translate((x0 + x1) / 2, 18 + h * 0.36);
    g.scale(side, 1);
    text(g, 'COME', 0, 0, 34, red, SIGN_FONT, '900');
    g.restore();
    // Field.
    g.strokeRect(x0, 18 + h * 0.46, x1 - x0, h * 0.2);
    g.save();
    g.translate((x0 + x1) / 2, 18 + h * 0.56);
    g.scale(side, 1);
    text(g, '2 · 3 · 4 · 9 · 10 · 11 · 12', 0, -8, 15, ink, SIGN_FONT, '900');
    text(g, 'FIELD', 0, 12, 18, yel, SIGN_FONT, '900');
    g.restore();
    // Don't pass bar and the pass line wrapping the bottom.
    g.strokeRect(x0, 18 + h * 0.66, x1 - x0, h * 0.09);
    g.save();
    g.translate((x0 + x1) / 2, 18 + h * 0.705);
    g.scale(side, 1);
    text(g, "DON'T PASS BAR ⚀⚀", 0, 0, 13, ink, SIGN_FONT, '700');
    g.restore();
    g.strokeRect(x0, 18 + h * 0.75, x1 - x0, h * 0.14);
    g.save();
    g.translate((x0 + x1) / 2, 18 + h * 0.82);
    g.scale(side, 1);
    text(g, 'PASS LINE', 0, 0, 24, ink, SIGN_FONT, '900');
    g.restore();
    g.restore();
  }
  // Proposition box.
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.fillRect(mid - propW / 2, 18, propW, h * 0.86);
  g.strokeRect(mid - propW / 2, 18, propW, h * 0.86);
  text(g, 'SEVEN', mid, 36, 15, red, SIGN_FONT, '900');
  const hw = ['⚂⚂', '⚃⚃', '⚁⚁', '⚄⚄'];
  for (let i = 0; i < 4; i++) {
    const bx = mid - propW / 2 + (i % 2) * (propW / 2);
    const by = 52 + Math.floor(i / 2) * 50;
    g.strokeRect(bx, by, propW / 2, 50);
    text(g, hw[i]!, bx + propW / 4, by + 25, 22, ink, 'sans-serif', '400');
  }
  text(g, 'ANY CRAPS', mid, 175, 13, red, SIGN_FONT, '900');
  g.strokeRect(mid - propW / 2, 160, propW, 30);
  text(g, 'C · E', mid, 215, 18, yel, SIGN_FONT, '900');
}

export function rouletteFelt(g: CanvasRenderingContext2D, w: number, h: number): void {
  feltBase(g, w, h, '#17723f');
  const ink = '#f7efd8';
  g.strokeStyle = ink;
  g.lineWidth = 2;
  const x0 = 60;
  const cw = (w - x0 - 50) / 12;
  const ch = (h - 80) / 3;
  // Zero (single-zero wheel layout; the American variant shares the felt art).
  g.beginPath();
  g.moveTo(x0, 10);
  g.lineTo(x0, 10 + ch * 3);
  g.lineTo(18, 10 + ch * 1.5);
  g.closePath();
  g.fillStyle = '#1e9b4f';
  g.fill();
  g.stroke();
  text(g, '0', 42, 10 + ch * 1.5, 22, ink, SIGN_FONT, '900');
  for (let c = 0; c < 12; c++)
    for (let r = 0; r < 3; r++) {
      const n = c * 3 + (3 - r);
      const x = x0 + c * cw;
      const y = 10 + r * ch;
      g.strokeRect(x, y, cw, ch);
      g.fillStyle = RED_NUMS.has(n) ? '#c8202e' : '#15151a';
      g.beginPath();
      g.ellipse(x + cw / 2, y + ch / 2, cw * 0.36, ch * 0.36, 0, 0, Math.PI * 2);
      g.fill();
      text(g, String(n), x + cw / 2, y + ch / 2 + 1, 17, '#fff', SIGN_FONT, '900');
    }
  for (let r = 0; r < 3; r++) {
    g.strokeRect(x0 + cw * 12, 10 + r * ch, 40, ch);
    text(g, '2:1', x0 + cw * 12 + 20, 10 + r * ch + ch / 2, 13, ink, SIGN_FONT, '700');
  }
  const dz = ['1st 12', '2nd 12', '3rd 12'];
  for (let i = 0; i < 3; i++) {
    g.strokeRect(x0 + i * cw * 4, 10 + ch * 3, cw * 4, 30);
    text(g, dz[i]!, x0 + i * cw * 4 + cw * 2, 25 + ch * 3, 15, ink, FELT_FONT);
  }
  const ev = ['1-18', 'EVEN', '◆', '◆', 'ODD', '19-36'];
  for (let i = 0; i < 6; i++) {
    const x = x0 + i * cw * 2;
    g.strokeRect(x, 40 + ch * 3, cw * 2, 30);
    if (i === 2 || i === 3) {
      g.fillStyle = i === 2 ? '#c8202e' : '#15151a';
      g.beginPath();
      g.moveTo(x + cw, 44 + ch * 3);
      g.lineTo(x + cw * 1.6, 55 + ch * 3);
      g.lineTo(x + cw, 66 + ch * 3);
      g.lineTo(x + cw * 0.4, 55 + ch * 3);
      g.fill();
    } else text(g, ev[i]!, x + cw, 55 + ch * 3, 14, ink, FELT_FONT);
  }
}

export function rouletteWheel(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  order: readonly number[],
): void {
  const cx = w / 2;
  const cy = h / 2;
  const R = w / 2;
  g.fillStyle = '#4a2412';
  g.fillRect(0, 0, w, h);
  const n = order.length;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const num = order[i]!;
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, R * 0.92, a0, a1);
    g.closePath();
    g.fillStyle = num === 0 || num === 37 ? '#1e9b4f' : RED_NUMS.has(num) ? '#c8202e' : '#121216';
    g.fill();
    g.save();
    g.translate(cx, cy);
    g.rotate((a0 + a1) / 2 + Math.PI / 2);
    text(
      g,
      num === 37 ? '00' : String(num),
      0,
      -R * 0.82,
      num === 37 ? 9 : 11,
      '#fff',
      SIGN_FONT,
      '700',
    );
    g.restore();
  }
  // Ball track and the brass turret in the middle.
  ring(g, cx, cy, R * 0.92, '#d9a441', 4);
  ring(g, cx, cy, R * 0.74, '#d9a441', 3);
  const turret = g.createRadialGradient(cx - 10, cy - 10, 4, cx, cy, R * 0.6);
  turret.addColorStop(0, '#5c2c14');
  turret.addColorStop(0.6, '#3a1a0c');
  turret.addColorStop(1, '#25110a');
  g.fillStyle = turret;
  g.beginPath();
  g.arc(cx, cy, R * 0.6, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(cx, cy);
    g.rotate((i * Math.PI) / 2);
    g.fillStyle = '#e8b85a';
    g.fillRect(-4, -R * 0.5, 8, R * 0.5);
    g.restore();
  }
  g.fillStyle = '#f2c14e';
  g.beginPath();
  g.arc(cx, cy, 14, 0, Math.PI * 2);
  g.fill();
}

/** Six ivory die faces with pips, in a 3 × 2 grid: 1 2 3 / 4 5 6. */
export function dieFaces(g: CanvasRenderingContext2D, w: number, h: number): void {
  const c = w / 3;
  const PIPS: Record<number, [number, number][]> = {
    1: [[0, 0]],
    2: [
      [-1, -1],
      [1, 1],
    ],
    3: [
      [-1, -1],
      [0, 0],
      [1, 1],
    ],
    4: [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ],
    5: [
      [-1, -1],
      [1, -1],
      [0, 0],
      [-1, 1],
      [1, 1],
    ],
    6: [
      [-1, -1],
      [1, -1],
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ],
  };
  g.fillStyle = '#c9c2b0';
  g.fillRect(0, 0, w, h);
  for (let v = 1; v <= 6; v++) {
    const x = ((v - 1) % 3) * c + c / 2;
    const y = Math.floor((v - 1) / 3) * c + c / 2;
    g.fillStyle = '#f6f1e4';
    g.beginPath();
    g.roundRect(x - c * 0.47, y - c * 0.47, c * 0.94, c * 0.94, c * 0.16);
    g.fill();
    g.fillStyle = v === 1 ? '#c8102e' : '#1a1a1a';
    for (const [px, py] of PIPS[v]!) {
      g.beginPath();
      g.arc(x + px * c * 0.26, y + py * c * 0.26, c * (v === 1 ? 0.13 : 0.09), 0, Math.PI * 2);
      g.fill();
    }
  }
}

export function uthFelt(g: CanvasRenderingContext2D, w: number, h: number): void {
  feltBase(g, w, h, '#16567a');
  const ink = '#f4ead0';
  const cx = w / 2;
  const cy = -h * 0.55;
  g.fillStyle = ink;
  arcText(g, "ULTIMATE TEXAS HOLD'EM", cx, cy, h * 1.04, Math.PI / 2, `bold 22px ${FELT_FONT}`);
  arcText(
    g,
    'Dealer needs a pair or better to open',
    cx,
    cy,
    h * 1.16,
    Math.PI / 2,
    `italic 13px ${FELT_FONT}`,
  );
  // Community card line.
  for (let i = 0; i < 5; i++) {
    g.strokeStyle = 'rgba(244,234,208,0.7)';
    g.lineWidth = 1.5;
    g.strokeRect(cx - 100 + i * 40, 30, 32, 44);
  }
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * (0.3 + i * 0.133);
    const r = h * 1.48;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    g.save();
    g.translate(x, y);
    g.rotate(a - Math.PI / 2);
    g.strokeStyle = ink;
    g.lineWidth = 2;
    for (const [dx, dy, lab] of [
      [-18, -16, 'ANTE'],
      [18, -16, 'BLIND'],
      [0, 14, 'PLAY'],
      [0, -46, 'TRIPS'],
    ] as const) {
      ring(g, dx, dy, 14, ink, 2);
      text(g, lab, dx, dy, 7, ink, SIGN_FONT, '700');
    }
    g.restore();
  }
}

export function carnivalFelt(g: CanvasRenderingContext2D, w: number, h: number): void {
  feltBase(g, w, h, '#6a2a8a');
  const ink = '#f7e6a4';
  const cx = w / 2;
  const cy = -h * 0.55;
  g.fillStyle = ink;
  arcText(g, 'THREE CARD POKER', cx, cy, h * 1.04, Math.PI / 2, `bold 24px ${FELT_FONT}`);
  arcText(
    g,
    'PAIR PLUS · ANTE BONUS · 6 CARD BONUS',
    cx,
    cy,
    h * 1.17,
    Math.PI / 2,
    `bold 12px ${FELT_FONT}`,
  );
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (0.27 + i * 0.115);
    const r = h * 1.5;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    g.save();
    g.translate(x, y);
    g.rotate(a - Math.PI / 2);
    g.strokeStyle = ink;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -36);
    g.lineTo(12, -24);
    g.lineTo(0, -12);
    g.lineTo(-12, -24);
    g.closePath();
    g.stroke();
    ring(g, 0, 4, 12, ink, 2);
    ring(g, 0, 30, 10, ink, 2);
    g.restore();
  }
}

export function cardFaces(g: CanvasRenderingContext2D): void {
  const W = CARD_CELL_W;
  const H = CARD_CELL_H;
  const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const suits = ['♣', '♦', '♥', '♠'];
  const card = (x: number, y: number, fill: string, edge: string) => {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(x + 1, y + 1, W - 2, H - 2, 5);
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 1.5;
    g.stroke();
  };
  for (let r = 0; r < 13; r++)
    for (let s = 0; s < 4; s++) {
      const x = r * W;
      const y = s * H;
      const ink = s === 1 || s === 2 ? '#c8102e' : '#141414';
      card(x, y, '#fbf8f0', '#b9b2a2');
      text(g, ranks[r]!, x + 11, y + 11, ranks[r] === '10' ? 11 : 13, ink, SIGN_FONT, '900');
      text(g, suits[s]!, x + 11, y + 24, 11, ink, 'sans-serif', '700');
      text(g, suits[s]!, x + W / 2 + 3, y + H / 2 + 6, 26, ink, 'sans-serif', '700');
      if (r >= 9 && r <= 11)
        text(g, ranks[r]!, x + W / 2 + 3, y + H / 2 + 6, 13, '#fbf8f0', SIGN_FONT, '900');
    }
  // The back: house red with a white border and a lattice.
  card(0, 4 * H, '#a3122a', '#f6efe0');
  g.save();
  g.beginPath();
  g.rect(5, 4 * H + 5, W - 10, H - 10);
  g.clip();
  g.strokeStyle = 'rgba(255,235,210,0.45)';
  g.lineWidth = 1;
  for (let k = -H; k < W + H; k += 6) {
    g.beginPath();
    g.moveTo(k, 4 * H);
    g.lineTo(k + H, 5 * H);
    g.moveTo(k + H, 4 * H);
    g.lineTo(k, 5 * H);
    g.stroke();
  }
  g.restore();
}
