// MONSOON GP v2 — game/render.ts (TAHAP 4: polish visual & telemetri juri)
// Renderer software murni Node (tanpa dependensi): raster RGB -> PNG via zlib.
// Font bitmap 3x5 digambar piksel-per-piksel agar HUD/teks terbaca di screenshot.

import { deflateSync } from "node:zlib";
import { pointAt } from "./sim.ts";
import type { Track, CarState } from "./sim.ts";

// ---- Font 3x5: tiap glyph = 5 baris, tiap baris 3 bit ----
const FONT: Record<string, number[]> = {
  A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], D: [6, 5, 5, 5, 6],
  E: [7, 4, 6, 4, 7], F: [7, 4, 6, 4, 4], G: [3, 4, 5, 5, 3], H: [5, 5, 7, 5, 5],
  I: [7, 2, 2, 2, 7], J: [1, 1, 1, 5, 2], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7],
  M: [5, 7, 7, 5, 5], N: [5, 7, 7, 7, 5], O: [2, 5, 5, 5, 2], P: [6, 5, 6, 4, 4],
  Q: [2, 5, 5, 2, 1], R: [6, 5, 6, 5, 5], S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2],
  U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], W: [5, 5, 7, 7, 5], X: [5, 5, 2, 5, 5],
  Y: [5, 5, 2, 2, 2], Z: [7, 1, 2, 4, 7],
  "0": [7, 5, 5, 5, 7], "1": [2, 6, 2, 2, 7], "2": [7, 1, 7, 4, 7], "3": [7, 1, 7, 1, 7],
  "4": [5, 5, 7, 1, 1], "5": [7, 4, 7, 1, 7], "6": [7, 4, 7, 5, 7], "7": [7, 1, 2, 2, 2],
  "8": [7, 5, 7, 5, 7], "9": [7, 5, 7, 1, 7],
  " ": [0, 0, 0, 0, 0], "-": [0, 0, 7, 0, 0], ".": [0, 0, 0, 0, 2], ":": [0, 2, 0, 2, 0],
  "/": [1, 1, 2, 4, 4], "+": [0, 2, 7, 2, 0], "%": [5, 1, 2, 4, 5], "(": [1, 2, 2, 2, 1],
  ")": [4, 2, 2, 2, 4], "'": [2, 2, 0, 0, 0], "!": [2, 2, 2, 0, 2], "=": [0, 7, 0, 7, 0],
  ">": [4, 2, 1, 2, 4], "#": [5, 5, 7, 5, 5], "&": [3, 5, 3, 1, 6],
};
export function textWidth(s: string, sc: number): number { return s.length * 4 * sc - sc; }

export type RGB = [number, number, number];

export class Canvas {
  w: number; h: number; buf: Buffer;
  constructor(w: number, h: number, bg: RGB) {
    this.w = w; this.h = h;
    this.buf = Buffer.alloc(w * h * 3);
    this.fillRect(0, 0, w, h, bg);
  }
  px(x: number, y: number, c: RGB): void {
    const xi = Math.round(x), yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= this.w || yi >= this.h) return;
    const o = (yi * this.w + xi) * 3;
    this.buf[o] = c[0]; this.buf[o + 1] = c[1]; this.buf[o + 2] = c[2];
  }
  fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(this.h, Math.ceil(y + h)); yy++)
      for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(this.w, Math.ceil(x + w)); xx++) {
        const o = (yy * this.w + xx) * 3;
        this.buf[o] = c[0]; this.buf[o + 1] = c[1]; this.buf[o + 2] = c[2];
      }
  }
  // Rect semi-transparan (alpha 0..1) di atas warna yang sudah ada.
  fillRectA(x: number, y: number, w: number, h: number, c: RGB, a: number): void {
    for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(this.h, Math.ceil(y + h)); yy++)
      for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(this.w, Math.ceil(x + w)); xx++) {
        const o = (yy * this.w + xx) * 3;
        this.buf[o] = Math.round(this.buf[o] * (1 - a) + c[0] * a);
        this.buf[o + 1] = Math.round(this.buf[o + 1] * (1 - a) + c[1] * a);
        this.buf[o + 2] = Math.round(this.buf[o + 2] * (1 - a) + c[2] * a);
      }
  }
  circle(cx: number, cy: number, r: number, c: RGB): void {
    for (let yy = Math.floor(cy - r); yy <= Math.ceil(cy + r); yy++)
      for (let xx = Math.floor(cx - r); xx <= Math.ceil(cx + r); xx++)
        if ((xx - cx) ** 2 + (yy - cy) ** 2 <= r * r) this.px(xx, yy, c);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: RGB, th = 1): void {
    const dx = x1 - x0, dy = y1 - y0, n = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
    for (let i = 0; i <= n; i++) {
      const x = x0 + (dx * i) / n, y = y0 + (dy * i) / n;
      if (th <= 1) this.px(x, y, c); else this.circle(x, y, th / 2, c);
    }
  }
  poly(pts: { x: number; y: number }[], c: RGB): void {
    // Scanline fill sederhana.
    let minY = Infinity, maxY = -Infinity;
    for (const p of pts) { minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
          xs.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
        }
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.ceil(xs[k]); x <= xs[k + 1]; x++) this.px(x, y, c);
    }
  }
  text(x: number, y: number, s: string, sc: number, c: RGB): void {
    let cx = x;
    for (const ch of s.toUpperCase()) {
      const g = FONT[ch] ?? FONT[" "]!;
      for (let r = 0; r < 5; r++)
        for (let col = 0; col < 3; col++)
          if (g[r]! & (1 << (2 - col)))
            this.fillRect(cx + col * sc, y + r * sc, sc, sc, c);
      cx += 4 * sc;
    }
  }
  // Tempel canvas lain dengan skala nearest-neighbour (untuk contact sheet 2x2).
  blit(src: Canvas, dx: number, dy: number, dw: number, dh: number): void {
    for (let y = 0; y < dh; y++) {
      if (dy + y < 0 || dy + y >= this.h) continue;
      const sy = Math.min(src.h - 1, Math.floor((y / dh) * src.h));
      for (let x = 0; x < dw; x++) {
        if (dx + x < 0 || dx + x >= this.w) continue;
        const sx = Math.min(src.w - 1, Math.floor((x / dw) * src.w));
        const so = (sy * src.w + sx) * 3, dOff = ((dy + y) * this.w + (dx + x)) * 3;
        this.buf[dOff] = src.buf[so]!; this.buf[dOff + 1] = src.buf[so + 1]!; this.buf[dOff + 2] = src.buf[so + 2]!;
      }
    }
  }
  toPNG(): Buffer {
    const w = this.w, h = this.h;
    const raw = Buffer.alloc(h * (1 + w * 3));
    for (let y = 0; y < h; y++) { raw[y * (1 + w * 3)] = 0; this.buf.copy(raw, y * (1 + w * 3) + 1, y * w * 3, (y + 1) * w * 3); }
    const idat = deflateSync(raw, { level: 6 });
    const crcTable: number[] = [];
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable.push(c >>> 0); }
    const crc = (b: Buffer): number => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const chunk = (type: string, data: Buffer): Buffer => {
      const out = Buffer.alloc(12 + data.length);
      out.writeUInt32BE(data.length, 0); out.write(type, 4); data.copy(out, 8);
      out.writeUInt32BE(crc(Buffer.concat([Buffer.from(type), data])), 8 + data.length);
      return out;
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
    ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
    return Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0)),
    ]);
  }
}

export function hexRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// ---- Kamera: world -> layar ----
export interface Cam { cx: number; cy: number; scale: number } // pusat dunia + px per meter
export function fitCam(t: Track, W: number, H: number, margin: number): Cam {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of t.pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  const sc = Math.min((W - margin * 2) / (maxX - minX), (H - 140 - margin * 2) / (maxY - minY));
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, scale: sc };
}
export function w2s(cam: Cam, W: number, H: number, x: number, y: number): { x: number; y: number } {
  return { x: W / 2 + (x - cam.cx) * cam.scale, y: H / 2 + (y - cam.cy) * cam.scale };
}

// ---- Gambar trek + mobil ----
const ASPHALT: RGB = [38, 44, 56];
const ASPHALT_WET: RGB = [52, 62, 80];
const GRASS: RGB = [16, 26, 22];

export function drawTrack(cv: Canvas, t: Track, cam: Cam, W: number, H: number): void {
  // Aspal: polyline tebal (segmen demi segmen, lingkaran di tiap titik).
  const hw = (t.widthM / 2) * cam.scale;
  const pts = t.pts.map((p) => w2s(cam, W, H, p.x, p.y));
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    cv.line(a.x, a.y, b.x, b.y, ASPHALT, hw * 2);
  }
  // Kilau aspal basah: garis tengah terang putus-putus + bercak.
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    const n = Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / 26);
    for (let k = 0; k < n; k += 2) {
      const f = k / Math.max(1, n);
      cv.line(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.x + (b.x - a.x) * (f + 0.5 / Math.max(1, n)), a.y + (b.y - a.y) * (f + 0.5 / Math.max(1, n)), [120, 140, 170], 2);
    }
  }
  // Garis basah (Wet-Line, VISUAL saja — bukan mekanik, sim.ts tidak berubah):
  // garis kilau di racing line + genangan di aspal.
  for (let s = 0; s < t.length; s += 6) {
    const p = pointAt(t, s, -2.4);
    const q = w2s(cam, W, H, p.x, p.y);
    cv.circle(q.x, q.y, Math.max(1.5, cam.scale * 0.3), [140, 170, 205]);
  }
  for (let k = 0; k < 6; k++) {
    const s = (k * 97 + 40) % t.length;
    const p = pointAt(t, s, k % 2 === 0 ? 2.6 : -1.2);
    const q = w2s(cam, W, H, p.x, p.y);
    cv.circle(q.x, q.y, Math.max(3, cam.scale * 1.3), [96, 118, 150]);
    cv.circle(q.x, q.y, Math.max(1.5, cam.scale * 0.7), [150, 180, 210]);
  }
  // Kerb merah-putih di tikungan (sisi luar).
  for (const c of t.corners) {
    const n = 14;
    for (let k = 0; k < n; k++) {
      const s = c.sEntry + ((c.sExit - c.sEntry + t.length) % t.length) * (k / n);
      const p = pointAt(t, s, t.widthM / 2 + 0.7);
      const q = w2s(cam, W, H, p.x, p.y);
      cv.circle(q.x, q.y, Math.max(2, cam.scale * 0.55), k % 2 === 0 ? [214, 48, 49] : [240, 240, 240]);
    }
  }
  // Jejak ban (skid marks) di dalam tikungan.
  for (const c of t.corners) {
    for (let k = 0; k < 8; k++) {
      const s = c.sEntry + ((c.sExit - c.sEntry + t.length) % t.length) * (0.25 + k * 0.08);
      for (const lat of [-2.2, 2.2]) {
        const p = pointAt(t, s, lat);
        const q = w2s(cam, W, H, p.x, p.y);
        cv.circle(q.x, q.y, Math.max(1.5, cam.scale * 0.28), [18, 20, 26]);
      }
    }
  }
  // Kontainer oranye/teal di sekitar trek (penanda identitas).
  const boxes: { x: number; y: number; w: number; h: number; c: RGB }[] = [
    { x: 150, y: -26, w: 26, h: 9, c: [255, 122, 26] }, { x: 185, y: -26, w: 22, h: 9, c: [0, 180, 180] },
    { x: 30, y: 92, w: 30, h: 9, c: [0, 180, 180] }, { x: 70, y: 92, w: 24, h: 9, c: [255, 122, 26] },
    { x: -52, y: 8, w: 9, h: 22, c: [255, 122, 26] }, { x: 222, y: 62, w: 9, h: 20, c: [0, 180, 180] },
  ];
  for (const b of boxes) {
    const a = w2s(cam, W, H, b.x, b.y);
    if (a.y < 70) continue; // puncak masuk area HUD bar -> jangan gambar setengah gelap
    const bw = b.w * cam.scale, bh = b.h * cam.scale;
    cv.fillRect(a.x, a.y, bw, bh, b.c);
    // Rusuk kontainer + border gelap agar terbaca sebagai kontainer, bukan slab.
    cv.fillRect(a.x, a.y, bw, 2, [255, 255, 255]);
    for (let r = 1; r <= 3; r++) {
      const rx = a.x + (bw * r) / 4;
      cv.line(rx, a.y, rx, a.y + bh, [0, 0, 0], 2);
    }
    cv.line(a.x, a.y, a.x + bw, a.y, [0, 0, 0], 2);
    cv.line(a.x, a.y + bh, a.x + bw, a.y + bh, [0, 0, 0], 2);
    cv.line(a.x, a.y, a.x, a.y + bh, [0, 0, 0], 2);
    cv.line(a.x + bw, a.y, a.x + bw, a.y + bh, [0, 0, 0], 2);
  }
  void GRASS;
}

export function drawCar(cv: Canvas, t: Track, cam: Cam, W: number, H: number, car: CarState, highlight: boolean): { x: number; y: number } {
  const p = pointAt(t, car.s, car.lat);
  const q = w2s(cam, W, H, p.x, p.y);
  const p2 = pointAt(t, car.s + 2, car.lat);
  const q2 = w2s(cam, W, H, p2.x, p2.y);
  const ang = Math.atan2(q2.y - q.y, q2.x - q.x);
  const L = 4.4 * cam.scale, Wid = 2.0 * cam.scale;
  const cos = Math.cos(ang), sin = Math.sin(ang);
  const corners = [
    { x: q.x + (L / 2) * cos - (Wid / 2) * sin, y: q.y + (L / 2) * sin + (Wid / 2) * cos },
    { x: q.x + (L / 2) * cos + (Wid / 2) * sin, y: q.y + (L / 2) * sin - (Wid / 2) * cos },
    { x: q.x - (L / 2) * cos + (Wid / 2) * sin, y: q.y - (L / 2) * sin - (Wid / 2) * cos },
    { x: q.x - (L / 2) * cos - (Wid / 2) * sin, y: q.y - (L / 2) * sin + (Wid / 2) * cos },
  ];
  const col = hexRgb(car.driver.color);
  cv.poly(corners, col);
  // Kaca depan + lampu rem saat braking.
  const nose = { x: q.x + (L / 2) * cos, y: q.y + (L / 2) * sin };
  cv.circle(nose.x - cos * L * 0.22, nose.y - sin * L * 0.22, Math.max(1.5, Wid * 0.22), [20, 30, 44]);
  if (car.braking) {
    const tail = { x: q.x - (L / 2) * cos, y: q.y - (L / 2) * sin };
    cv.circle(tail.x, tail.y, Math.max(2, Wid * 0.18), [255, 40, 30]);
  }
  if (highlight) {
    // Outline kuning + panah di atas mobil pemain.
    cv.poly(corners, col);
    for (let i = 0; i < corners.length; i++) {
      const a = corners[i]!, b = corners[(i + 1) % corners.length]!;
      cv.line(a.x, a.y, b.x, b.y, [255, 210, 63], 3);
    }
    cv.poly([{ x: q.x, y: q.y - Wid * 1.1 }, { x: q.x - 7, y: q.y - Wid * 1.1 - 12 }, { x: q.x + 7, y: q.y - Wid * 1.1 - 12 }], [255, 210, 63]);
  }
  return q;
}

export function drawMinimap(cv: Canvas, t: Track, cars: CarState[], x: number, y: number, w: number, h: number): void {
  cv.fillRectA(x - 6, y - 6, w + 12, h + 12, [8, 12, 18], 0.72);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of t.pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  const sc = Math.min(w / (maxX - minX), h / (maxY - minY));
  const px = (wx: number): number => x + (wx - minX) * sc;
  const py = (wy: number): number => y + (wy - minY) * sc;
  for (let i = 0; i < t.pts.length; i++) {
    const a = t.pts[i]!, b = t.pts[(i + 1) % t.pts.length]!;
    cv.line(px(a.x), py(a.y), px(b.x), py(b.y), [140, 160, 190], 3);
  }
  for (const c of cars) {
    const p = pointAt(t, c.s, 0);
    cv.circle(px(p.x), py(p.y), c.driver.isPlayer ? 6 : 4, c.driver.isPlayer ? [255, 210, 63] : hexRgb(c.driver.color));
  }
}
