// Floor, wall, water, photo stand-in, and ATM decal atlas painters.

import { SIGN_FONT, noise, text } from './primitives';

export const CARPETS = {
  red: { base: '#7c1426', a: '#a8243a', b: '#d9a441', c: '#3a0a14' },
  blue: { base: '#13285e', a: '#1f4a9a', b: '#e0b04a', c: '#0a1634' },
};

/** A 1 m repeating casino-carpet motif: a medallion lattice with scrolls, the
 *  loud-on-purpose pattern every Vegas floor has. */
export function carpet(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: (typeof CARPETS)['red'],
): void {
  g.fillStyle = p.base;
  g.fillRect(0, 0, w, h);
  const draw = (cx: number, cy: number, s: number) => {
    g.save();
    g.translate(cx, cy);
    g.fillStyle = p.a;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.lineTo(Math.cos(a) * s, Math.sin(a) * s);
      g.lineTo(Math.cos(a + Math.PI / 8) * s * 0.55, Math.sin(a + Math.PI / 8) * s * 0.55);
    }
    g.closePath();
    g.fill();
    g.strokeStyle = p.b;
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = p.c;
    g.beginPath();
    g.arc(0, 0, s * 0.3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.b;
    g.beginPath();
    g.arc(0, 0, s * 0.13, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  // Lattice lines between medallions.
  g.strokeStyle = p.c;
  g.lineWidth = 10;
  for (const [x0, y0, x1, y1] of [
    [0, 0, w, h],
    [w, 0, 0, h],
  ]) {
    g.beginPath();
    g.moveTo(x0!, y0!);
    g.lineTo(x1!, y1!);
    g.stroke();
  }
  g.strokeStyle = p.b;
  g.lineWidth = 2;
  for (const [x0, y0, x1, y1] of [
    [0, 0, w, h],
    [w, 0, 0, h],
  ]) {
    g.beginPath();
    g.moveTo(x0!, y0!);
    g.lineTo(x1!, y1!);
    g.stroke();
  }
  for (const [x, y] of [
    [0, 0],
    [w, 0],
    [0, h],
    [w, h],
  ])
    draw(x!, y!, w * 0.2);
  draw(w / 2, h / 2, w * 0.28);
  // Small scrolls at the edge midpoints.
  g.fillStyle = p.b;
  for (const [x, y] of [
    [w / 2, 0],
    [w / 2, h],
    [0, h / 2],
    [w, h / 2],
  ]) {
    g.beginPath();
    g.arc(x!, y!, 7, 0, Math.PI * 2);
    g.fill();
  }
  noise(g, w, h, 0.08, 3);
}

export function marble(g: CanvasRenderingContext2D, w: number, h: number, seams = true): void {
  g.fillStyle = '#ece6dc';
  g.fillRect(0, 0, w, h);
  let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let v = 0; v < 9; v++) {
    g.strokeStyle = `rgba(120,110,105,${0.08 + rnd() * 0.18})`;
    g.lineWidth = 0.6 + rnd() * 1.6;
    g.beginPath();
    let x = rnd() * w;
    let y = 0;
    g.moveTo(x, y);
    while (y < h) {
      x += (rnd() - 0.5) * 30;
      y += 6 + rnd() * 14;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  if (!seams) return;
  // Tile seams every half metre with a darker inlay at the corner.
  g.strokeStyle = 'rgba(80,70,60,0.35)';
  g.lineWidth = 1.5;
  g.strokeRect(0.75, 0.75, w - 1.5, h - 1.5);
  g.fillStyle = '#2a2530';
  g.save();
  g.translate(0, 0);
  g.rotate(Math.PI / 4);
  g.fillRect(-14, -14, 28, 28);
  g.restore();
  for (const [x, y] of [
    [w, 0],
    [0, h],
    [w, h],
  ]) {
    g.save();
    g.translate(x!, y!);
    g.rotate(Math.PI / 4);
    g.fillRect(-14, -14, 28, 28);
    g.restore();
  }
}

export function woodFloor(g: CanvasRenderingContext2D, w: number, h: number): void {
  const planks = 6;
  const ph = h / planks;
  let s = 5;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < planks; i++) {
    const offset = (i % 2) * w * 0.5;
    for (let k = -1; k < 2; k++) {
      const shade = 0.85 + rnd() * 0.3;
      g.fillStyle = `rgb(${Math.round(150 * shade)},${Math.round(98 * shade)},${Math.round(56 * shade)})`;
      g.fillRect(offset + k * w, i * ph, w, ph);
      for (let gl = 0; gl < 6; gl++) {
        g.strokeStyle = `rgba(60,30,10,${0.08 + rnd() * 0.12})`;
        g.lineWidth = 1;
        g.beginPath();
        const yy = i * ph + rnd() * ph;
        g.moveTo(offset + k * w, yy);
        g.bezierCurveTo(
          offset + k * w + w * 0.3,
          yy + 3,
          offset + k * w + w * 0.6,
          yy - 3,
          offset + k * w + w,
          yy,
        );
        g.stroke();
      }
      g.fillStyle = 'rgba(30,15,5,0.7)';
      g.fillRect(offset + k * w, i * ph, 1.5, ph);
    }
    g.fillStyle = 'rgba(30,15,5,0.7)';
    g.fillRect(0, i * ph, w, 1.5);
  }
}

export function tileFloor(g: CanvasRenderingContext2D, w: number, h: number): void {
  const n = 4;
  const t = w / n;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      g.fillStyle = (x + y) % 2 ? '#e9eef2' : '#d4dce3';
      g.fillRect(x * t, y * t, t, t);
    }
  g.strokeStyle = 'rgba(120,130,140,0.6)';
  g.lineWidth = 2;
  for (let i = 0; i <= n; i++) {
    g.beginPath();
    g.moveTo(i * t, 0);
    g.lineTo(i * t, h);
    g.moveTo(0, i * t);
    g.lineTo(w, i * t);
    g.stroke();
  }
}

export function wallpaper(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#5b1a2c';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(217,164,65,0.28)';
  for (const [x, y] of [
    [w / 2, h / 2],
    [0, 0],
    [w, 0],
    [0, h],
    [w, h],
  ]) {
    g.save();
    g.translate(x!, y!);
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      g.beginPath();
      g.ellipse(0, -22, 9, 22, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 2, h);
}

/** Plain stand-in under a photo tile until its image loads. */
export function flatStandIn(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  colour: string,
): void {
  g.fillStyle = colour;
  g.fillRect(0, 0, w, h);
  noise(g, w, h, 0.05, 3);
}

export function velvetStandIn(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#7d0c22';
  g.fillRect(0, 0, w, h);
  noise(g, w, h, 0.08, 7);
}

/** Seamless water: integer-period ripples so a scrolled copy tiles without a seam. */
export function water(g: CanvasRenderingContext2D, w: number, h: number): void {
  const img = g.createImageData(w, h);
  const T = Math.PI * 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const v = y / h;
      const r =
        Math.sin(T * (3 * u + 2 * v)) +
        Math.sin(T * (5 * u - 3 * v) + 1.3) * 0.7 +
        Math.sin(T * (-2 * u + 7 * v) + 2.1) * 0.5 +
        Math.sin(T * (9 * u + 4 * v) + 0.4) * 0.3;
      // Caustic highlights where the ripples crest.
      const c = Math.pow(Math.max(0, r / 2.5), 3);
      const i = (y * w + x) * 4;
      img.data[i] = 30 + 200 * c;
      img.data[i + 1] = 120 + 120 * c;
      img.data[i + 2] = 150 + 100 * c;
      img.data[i + 3] = 255;
    }
  // putImageData ignores the painter's translate, so place it at the slot ourselves.
  const t = g.getTransform();
  g.putImageData(img, t.e, t.f);
}

export function atmScreen(g: CanvasRenderingContext2D, w: number, h: number): void {
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0d3a7a');
  grad.addColorStop(1, '#06204a');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  // The fascia's lip covers the top fifth of the screen, so the content sits low.
  text(g, 'WELCOME', w / 2, 44, 20, '#ffffff', SIGN_FONT);
  text(g, 'Insert card', w / 2, 68, 15, '#9fd4ff', SIGN_FONT, 'normal');
  g.fillStyle = '#ffd24d';
  g.fillRect(16, 86, w - 32, 28);
  text(g, 'CASH  $20 · $100', w / 2, 101, 14, '#3a2400', SIGN_FONT);
}

export function atmSign(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#0a1a30';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#ffd24d';
  g.lineWidth = 4;
  g.strokeRect(5, 5, w - 10, h - 10);
  text(g, 'ATM', w / 2, h / 2 + 2, 58, '#7fe0ff', SIGN_FONT);
}
