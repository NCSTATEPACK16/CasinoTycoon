// Shared 2D canvas drawing primitives used by the decal atlas painters.

export const FELT_FONT = '"Georgia", "Times New Roman", serif';
export const SIGN_FONT = '"Arial Black", "Helvetica Neue", Arial, sans-serif';

/** One card in the cardFaces sheet, in pixels. */
export const CARD_CELL_W = 48;
export const CARD_CELL_H = 64;

/** Smear each decal's edge pixels into its padding so mipmaps don't pull in
 *  the neighbour's colours. */
export function bleed(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pad: number,
): void {
  const c = g.canvas as HTMLCanvasElement;
  for (let k = 1; k <= pad; k++) {
    g.drawImage(c, x, y, w, 1, x, y - k, w, 1);
    g.drawImage(c, x, y + h - 1, w, 1, x, y + h - 1 + k, w, 1);
  }
  for (let k = 1; k <= pad; k++) {
    g.drawImage(c, x, y - pad, 1, h + pad * 2, x - k, y - pad, 1, h + pad * 2);
    g.drawImage(c, x + w - 1, y - pad, 1, h + pad * 2, x + w - 1 + k, y - pad, 1, h + pad * 2);
  }
}

export function feltBase(g: CanvasRenderingContext2D, w: number, h: number, color: string): void {
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  // Felt nap: faint noise and a soft centre lift so it reads as cloth.
  const grad = g.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h / 2, Math.max(w, h) * 0.7);
  grad.addColorStop(0, 'rgba(255,255,255,0.10)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  noise(g, w, h, 0.05);
}

export function noise(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  amt: number,
  seed = 1,
): void {
  let s = seed * 9301 + 49297;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < (w * h) / 6; i++) {
    const v = rnd() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${amt * rnd()})`;
    g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
  }
}

export function arcText(
  g: CanvasRenderingContext2D,
  label: string,
  cx: number,
  cy: number,
  r: number,
  mid: number,
  font: string,
): void {
  g.save();
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const total = g.measureText(label).width / r;
  let a = mid - total / 2;
  for (const ch of label) {
    const cw = g.measureText(ch).width / r;
    g.save();
    g.translate(cx + Math.cos(a + cw / 2) * r, cy + Math.sin(a + cw / 2) * r);
    g.rotate(a + cw / 2 - Math.PI / 2 + Math.PI);
    g.fillText(ch, 0, 0);
    g.restore();
    a += cw;
  }
  g.restore();
}

export function ring(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  lw = 2,
): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.stroke();
}

export function text(
  g: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  color: string,
  font = FELT_FONT,
  weight = 'bold',
): void {
  g.font = `${weight} ${size}px ${font}`;
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(s, x, y);
}

export function chipStack(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  r = 9,
): void {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.setLineDash([3, 3]);
  g.lineWidth = 2.5;
  ring(g, x, y, r - 2, 'rgba(255,255,255,0.85)', 2.5);
  g.setLineDash([]);
}
