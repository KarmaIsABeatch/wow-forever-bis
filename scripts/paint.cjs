#!/usr/bin/env node
/**
 * Paints the site's own pictures: Mount Hyjal at dawn (web/src/art/hyjal.webp) and the worn stone of the windows
 * (web/src/art/stone.webp). Drawn by code from fixed seeds, so nothing here is Blizzard's, and running it again
 * gives the same pictures. Only needed to change them:
 *
 *   node scripts/paint.cjs
 *
 * Needs Playwright, like scripts/check-pages.cjs.
 */
const { writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { chromium } = require("playwright");

/** Runs in the browser: its canvas does the painting. Returns each picture as a data address. */
function paint() {
  const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const blend = (a, b, t) => { const [x, y] = [hex(a), hex(b)]; return "#" + x.map((v, i) => Math.round(lerp(v, y[i], Math.max(0, Math.min(1, t)))).toString(16).padStart(2, "0")).join(""); };
  const rgba = (h, a) => `rgba(${hex(h).join(",")},${a})`;

  /** Value noise along a line, several octaves. */
  function noise1(seed) {
    const r = rng(seed), v = Array.from({ length: 4096 }, r);
    const at = (x) => { const i = Math.floor(x); return lerp(v[i & 4095], v[(i + 1) & 4095], smooth(x - i)); };
    return (x, oct = 5, rough = 0.5) => { let s = 0, a = 1, n = 0; for (let o = 0; o < oct; o++) { s += a * at(x * 2 ** o + o * 71.3); n += a; a *= rough; } return s / n; };
  }
  /** Sharp crests: mountains. */
  const crest = (n, x, oct = 5) => { let s = 0, a = 1, t = 0; for (let o = 0; o < oct; o++) { s += a * (1 - Math.abs(2 * n(x * 2 ** o + o * 13.7, 1) - 1)); t += a; a *= 0.48; } return s / t; };

  /** The scene is drawn twice as large as its coordinates, then made smaller: its edges come out smooth. */
  const TWICE = 2;
  const blur = (px) => `blur(${px * TWICE}px)`;
  function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d", { willReadFrequently: true })]; }

  /** A brush: small areas take the colour of their calmest quarter (Kuwahara filter), so photos-smooth gradients look painted. */
  function brush(c, r = 3) {
    const { width: w, height: h } = c, g = c.getContext("2d"), src = g.getImageData(0, 0, w, h), s = src.data, out = g.createImageData(w, h), d = out.data;
    const sum = [0, 1, 2, 3].map(() => new Float64Array((w + 1) * (h + 1)));
    for (let y = 0; y < h; y++) for (let x = 0, row = [0, 0, 0, 0]; x < w; x++) {
      const i = (y * w + x) * 4, l = s[i] * 0.3 + s[i + 1] * 0.59 + s[i + 2] * 0.11, v = [s[i], s[i + 1], s[i + 2], l * l];
      for (let k = 0; k < 4; k++) { row[k] += v[k]; sum[k][(y + 1) * (w + 1) + x + 1] = sum[k][y * (w + 1) + x + 1] + row[k]; }
    }
    const box = (k, x0, y0, x1, y1) => sum[k][y1 * (w + 1) + x1] - sum[k][y0 * (w + 1) + x1] - sum[k][y1 * (w + 1) + x0] + sum[k][y0 * (w + 1) + x0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let best = Infinity, col;
      for (const [dx, dy] of [[-r, -r], [0, -r], [-r, 0], [0, 0]]) {
        const x0 = Math.max(0, x + dx), y0 = Math.max(0, y + dy), x1 = Math.min(w, x + dx + r + 1), y1 = Math.min(h, y + dy + r + 1), n = (x1 - x0) * (y1 - y0);
        const m = [0, 1, 2].map((k) => box(k, x0, y0, x1, y1) / n), l = m[0] * 0.3 + m[1] * 0.59 + m[2] * 0.11, dev = box(3, x0, y0, x1, y1) / n - l * l;
        if (dev < best) { best = dev; col = m; }
      }
      const i = (y * w + x) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    }
    g.putImageData(out, 0, 0);
  }
  /** Grit: old game textures are never clean. */
  function grit(c, amount, seed) {
    const g = c.getContext("2d"), im = g.getImageData(0, 0, c.width, c.height), r = rng(seed);
    for (let i = 0; i < im.data.length; i += 4) { const n = (r() - 0.5) * amount; im.data[i] += n; im.data[i + 1] += n; im.data[i + 2] += n * 0.8; }
    g.putImageData(im, 0, 0);
  }

  function fog(g, r, w, y, color, alpha, n = 9, spread = 40) {
    g.save(); g.filter = blur(26); g.fillStyle = rgba(color, alpha);
    for (let i = 0; i < n; i++) { g.beginPath(); g.ellipse(r() * w, y + (r() - 0.5) * spread, 180 + r() * 320, 14 + r() * 26, 0, 0, 7); g.fill(); }
    g.restore();
  }
  /** One range of mountains: lit from the sun's side, lost in haze at its foot. */
  function range(g, w, h, line, { top, foot, light, dark, sunX, seed, strokes = 900 }) {
    const ys = Array.from({ length: w + 1 }, (_, x) => line(x)), r = rng(seed), min = Math.min(...ys);
    const path = new Path2D(); path.moveTo(0, h); ys.forEach((y, x) => path.lineTo(x, y)); path.lineTo(w, h); path.closePath();
    const fill = g.createLinearGradient(0, min, 0, h * 0.94); fill.addColorStop(0, top); fill.addColorStop(1, foot);
    g.save(); g.fillStyle = fill; g.fill(path); g.clip(path);
    for (let i = 0; i < strokes; i++) {
      const x = Math.floor(r() * w), slope = ys[Math.min(w, x + 6)] - ys[Math.max(0, x - 6)], facing = (x < sunX ? 1 : -1) * -slope, lit = facing > 0;
      const len = 20 + r() * 110, y = ys[x] + r() * r() * 170, lean = Math.sign(slope || 1) * (0.35 + r() * 0.5), a = (lit ? 0.16 : 0.2) * (1 - (y - min) / (h - min)) * (0.4 + r());
      g.strokeStyle = rgba(lit ? light : dark, Math.max(0, a)); g.lineWidth = 2 + r() * 7;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean * len, y + len); g.stroke();
    }
    g.restore();
    return ys;
  }
  function pine(g, x, y, h, color, r) {
    const w = h * (0.2 + r() * 0.07), tiers = 7 + Math.floor(h / 40);
    g.fillStyle = color; g.beginPath(); g.moveTo(x, y - h);
    for (const side of [1, -1]) {
      const pts = [];
      for (let i = 1; i <= tiers; i++) { const t = i / tiers, reach = w * t ** 0.85 * (0.82 + r() * 0.36); pts.push([x + side * reach, y - h + h * t * 0.96], [x + side * reach * 0.52, y - h + h * t * 0.945]); }
      (side === 1 ? pts : pts.reverse()).forEach((p) => g.lineTo(...p));
    }
    g.closePath(); g.fill(); g.fillRect(x - w * 0.07, y - h * 0.06, w * 0.14, h * 0.1);
  }
  function forest(g, w, ground, { color, from, to, gap, seed, h0, h1, skip }) {
    const r = rng(seed);
    for (let x = -20; x < w + 20; x += gap * (0.5 + r())) { if (skip?.(x, r)) continue; const y = ground(Math.max(0, Math.min(w, x))); pine(g, x, y + 10, lerp(h0, h1, r() ** 1.4), blend(from, to, r()), r); }
    g.fillStyle = color; g.beginPath(); g.moveTo(0, g.canvas.height); for (let x = 0; x <= w; x += 4) g.lineTo(x, ground(x)); g.lineTo(w, g.canvas.height); g.fill();
  }
  /** The World Tree: roots that grip the summit, a trunk that splits, and a crown of leaf masses lit from behind. */
  function worldTree(g, x, y, h, ground, seed) {
    const r = rng(seed), bark = "#3c3a30", t = h * 0.1;
    const crown = [
      // x, y (0 top, 1 bottom of the crown), half width, half height; the back ones first
      [-0.3, 0.42, 0.2, 0.15], [0.31, 0.44, 0.2, 0.15], [0, 0.2, 0.26, 0.2], [-0.17, 0.27, 0.2, 0.17], [0.18, 0.26, 0.21, 0.17],
      [-0.42, 0.62, 0.17, 0.11], [0.43, 0.63, 0.17, 0.11], [-0.25, 0.6, 0.17, 0.11], [0.24, 0.62, 0.18, 0.11], [0.01, 0.47, 0.2, 0.13],
    ];
    const top = y - h, ch = h * 0.72, W = h * 1.25, at = ([cx, cy]) => [x + cx * W, top + cy * ch];
    g.save(); g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = bark; g.fillStyle = bark;
    // Roots
    for (const [d, w] of [[-3.6, 0.5], [-2.5, 0.75], [-1.5, 0.9], [1.4, 0.9], [2.6, 0.75], [3.8, 0.5], [0.4, 0.8]]) {
      const ex = x + d * t; g.lineWidth = t * w * 0.62;
      g.beginPath(); g.moveTo(x + Math.sign(d) * t * 0.3, y - h * 0.16); g.quadraticCurveTo(x + d * t * 0.45, y - h * 0.02, ex, ground(ex) + 6); g.stroke();
    }
    // Trunk
    g.beginPath(); g.moveTo(x - t * 1.7, y + 8); g.quadraticCurveTo(x - t * 0.62, y - h * 0.12, x - t * 0.66, y - h * 0.42); g.lineTo(x + t * 0.66, y - h * 0.42); g.quadraticCurveTo(x + t * 0.62, y - h * 0.12, x + t * 1.7, y + 8); g.fill();
    // Branches, one to each mass
    for (const c of crown) {
      const [ex, ey] = at(c); g.lineWidth = t * (0.24 + r() * 0.16);
      g.beginPath(); g.moveTo(x + Math.sign(c[0]) * t * 0.3, y - h * 0.36); g.bezierCurveTo(x + c[0] * W * 0.25, y - h * 0.5, ex - c[0] * W * 0.35, ey + h * 0.14, ex, ey); g.stroke();
    }
    // Light along one side of the trunk
    g.strokeStyle = "rgba(255,226,150,.5)"; g.lineWidth = t * 0.13; g.beginPath(); g.moveTo(x + t * 1.2, y - h * 0.02); g.quadraticCurveTo(x + t * 0.5, y - h * 0.14, x + t * 0.56, y - h * 0.36); g.stroke();
    // Leaves: small dabs, dark inside, gold where the light comes round the edge
    for (const c of crown) {
      const [cx, cy] = at(c), rx = c[2] * W, ry = c[3] * ch, dabs = [];
      for (let i = 0; i < 170; i++) { const a = r() * 7, d = Math.sqrt(r()) * (0.86 + 0.2 * Math.sin(a * 5 + c[0] * 9)); dabs.push([Math.cos(a) * d, Math.sin(a) * d * (Math.sin(a) > 0 ? 0.72 : 1)]); }
      for (const [dx, dy] of dabs.sort((p, q) => q[1] - p[1])) {
        const px = cx + dx * rx, py = cy + dy * ry, up = (1 - dy) / 2, size = h * (0.011 + r() * 0.015);
        const through = Math.max(0, 1 - Math.hypot((px - x) / (W * 0.4), (py - (y - h * 0.36)) / (h * 0.42)));
        g.fillStyle = blend(blend("#22403a", "#5f8a5c", up * (0.55 + r() * 0.45)), up > 0.62 ? "#c3bd74" : "#e2b95c", Math.min(0.85, through * 0.8 + (up > 0.8 ? 0.28 : 0) + (r() - 0.5) * 0.12 + 0.06));
        g.beginPath(); g.ellipse(cx + dx * rx, cy + dy * ry, size * 1.45, size, (r() - 0.5) * 0.8, 0, 7); g.fill();
      }
    }
    g.restore();
  }
  /** Still water: the sky upside down, in long strokes. */
  function lake(g, x, y, rx, ry, seed) {
    const r = rng(seed); g.save(); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.clip();
    const water = g.createLinearGradient(0, y - ry, 0, y + ry); water.addColorStop(0, "#8f8a5c"); water.addColorStop(0.35, "#c9a963"); water.addColorStop(1, "#4d6a62"); g.fillStyle = water; g.fillRect(x - rx, y - ry, rx * 2, ry * 2);
    for (let i = 0; i < 260; i++) { const yy = y + (r() * 2 - 1) * ry, near = r() ** 2, xx = x + (r() < 0.5 ? (r() - 0.5) * rx * 0.5 + rx * 0.24 : (r() - 0.5) * rx * 2); g.fillStyle = rgba(r() < 0.55 ? "#ffe9b0" : "#24403a", 0.12 + r() * 0.3); g.beginPath(); g.ellipse(xx, yy, 14 + near * 90, 1 + r() * 2.2, 0, 0, 7); g.fill(); }
    g.restore();
  }
  /** A gryphon and its rider, seen from the side: an eagle in front, a lion behind. */
  function gryphon(g, x, y, s, color) {
    g.save(); g.translate(x, y); g.scale(s, s); g.rotate(-0.1); g.fillStyle = color; g.strokeStyle = color; g.lineCap = "round"; g.lineJoin = "round";
    const shape = (d) => g.fill(new Path2D(d));
    // Lion: body, hind legs trailing, tail with its tuft
    shape("M-40-2C-34-9-14-10 6-9C20-9 30-13 38-19C44-24 53-24 57-18L66-13C62-11 59-11 56-9C52-1 44 6 32 9C16 12-6 11-20 9C-30 9-39 6-40-2Z");
    shape("M-36 2C-48 6-56 12-70 13L-72 17C-58 18-46 15-36 9ZM-30 5C-40 13-46 18-58 22L-58 26C-46 26-34 19-24 10Z");
    g.lineWidth = 3; g.stroke(new Path2D("M-39-3C-54-6-64-2-78-9"));
    shape("M-76-12C-84-18-94-15-98-9C-90-9-84-5-76-6Z");
    // Eagle: talons reaching forward
    shape("M24 6C32 12 40 13 50 12L56 16L48 18C38 19 28 17 18 10ZM12 8C20 17 28 20 36 22L40 27L32 27C22 25 12 18 4 10Z");
    // Wings up, feather by feather
    shape("M16-8C14-30 2-52-30-72C-27-64-29-60-35-60C-28-54-31-50-37-49C-29-44-32-40-38-38C-29-34-32-30-36-28C-26-25-28-20-32-18C-20-17-14-12-10-7Z");
    shape("M22-9C28-28 28-50 12-74C8-62 5-52 3-44C6-32 8-20 8-8Z");
    // The rider
    shape("M4-8C4-17 7-23 12-24C10-30 13-34 17-34C21-34 23-30 21-25C26-22 27-15 25-8Z");
    g.restore();
  }

  /** Shafts of light from (sx, sy). */
  function rays(g, sx, sy, len, color, n, seed, spread = [0.15, 2.95]) {
    const r = rng(seed); g.save(); g.globalCompositeOperation = "screen"; g.filter = blur(9);
    for (let i = 0; i < n; i++) {
      const a = lerp(spread[0], spread[1], (i + r() * 0.9) / n), wid = 0.012 + r() * 0.045, l = len * (0.6 + r() * 0.5), grad = g.createRadialGradient(sx, sy, 20, sx, sy, l), al = 0.16 + r() * 0.3;
      grad.addColorStop(0, rgba(color, al)); grad.addColorStop(0.5, rgba(color, al * 0.55)); grad.addColorStop(1, rgba(color, 0));
      g.fillStyle = grad; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(a - wid) * l, sy + Math.sin(a - wid) * l); g.lineTo(sx + Math.cos(a + wid) * l, sy + Math.sin(a + wid) * l); g.fill();
    }
    g.restore();
  }

  /** Mount Hyjal at dawn, the World Tree on its summit. */
  function hyjal(w = 2000, h = 860) {
    const [c, g] = canvas(w * TWICE, h * TWICE), r = rng(7), sun = [w * 0.665, h * 0.4];
    g.scale(TWICE, TWICE);
    const sky = g.createLinearGradient(0, 0, 0, h * 0.8);
    [[0, "#1b2a33"], [0.22, "#33505a"], [0.45, "#8a8a68"], [0.62, "#e0b066"], [0.8, "#f6d893"], [1, "#e6b873"]].forEach(([s, col]) => sky.addColorStop(s, col));
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // Clouds catching the light
    const n = noise1(3);
    g.save(); g.filter = blur(7);
    for (let i = 0; i < 46; i++) { const y = h * (0.04 + r() * 0.4), x = r() * w, t = y / (h * 0.45); g.fillStyle = rgba(t > 0.55 ? "#ffe2a4" : "#7f8f86", 0.07 + r() * 0.1); g.beginPath(); g.ellipse(x, y, 90 + r() * 260, 5 + r() * 15, -0.04, 0, 7); g.fill(); }
    g.restore();
    const glow = g.createRadialGradient(...sun, 10, ...sun, h * 0.75);
    [[0, "rgba(255,250,222,1)"], [0.1, "rgba(255,236,170,.95)"], [0.3, "rgba(255,212,122,.5)"], [1, "rgba(255,190,90,0)"]].forEach(([s, col]) => glow.addColorStop(s, col));
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    const bell = (x, at, wid, hh) => hh * Math.exp(-(((x - at) / wid) ** 2));
    range(g, w, h, (x) => h * 0.6 - crest(n, x / 260) * h * 0.2 - bell(x, w * 0.16, 190, h * 0.07), { top: "#a9a489", foot: "#f0cf93", light: "#fff0c4", dark: "#7d8a80", sunX: sun[0], seed: 11, strokes: 1200 });
    fog(g, r, w, h * 0.6, "#ffe3a6", 0.35);
    // The summit
    const summit = (x) => h * 0.76 - bell(x, w * 0.665, 250, h * 0.2) - bell(x, w * 0.6, 560, h * 0.09) - crest(n, x / 190 + 40) * h * 0.1;
    range(g, w, h, summit, { top: "#5f7568", foot: "#d9bd84", light: "#ffe7ae", dark: "#33483f", sunX: sun[0], seed: 12, strokes: 1700 });
    worldTree(g, w * 0.665, summit(w * 0.665) + 10, h * 0.4, summit, 21);
    rays(g, sun[0], sun[1] - h * 0.04, h * 1.3, "#ffe09a", 30, 31, [-0.1, 3.24]);
    fog(g, r, w, h * 0.7, "#ffdf9e", 0.34, 10);
    range(g, w, h, (x) => h * 0.8 - crest(n, x / 330 + 90) * h * 0.2 - bell(x, w * 0.02, 330, h * 0.2) - bell(x, w * 1.0, 240, h * 0.14), { top: "#33504a", foot: "#8d8a5f", light: "#e9cf8c", dark: "#172a28", sunX: sun[0], seed: 13, strokes: 1700 });
    forest(g, w, (x) => h * 0.83 - n(x / 240 + 7) * h * 0.07 - bell(x, w * 0.05, 300, h * 0.08), { color: "#27423a", from: "#2d4c42", to: "#3f5a48", gap: 15, h0: 34, h1: 78, seed: 41 });
    fog(g, r, w, h * 0.84, "#f0cd88", 0.3, 9);
    rays(g, ...sun, h * 1.1, "#ffd98a", 12, 33, [0.5, 2.6]);
    forest(g, w, (x) => h * 0.91 - n(x / 300 + 27) * h * 0.06 - bell(x, 0, 330, h * 0.13) - bell(x, w, 300, h * 0.12), { color: "#162a26", from: "#162a26", to: "#223b32", gap: 24, h0: 70, h1: 150, seed: 42 });
    lake(g, w * 0.58, h * 0.945, w * 0.33, h * 0.052, 61);
    forest(g, w, (x) => h * 1.0 - bell(x, 0, 420, h * 0.17) - bell(x, w, 380, h * 0.16) - n(x / 200 + 51) * h * 0.03, { color: "#0d1613", from: "#0b1411", to: "#12201b", gap: 44, h0: 130, h1: 330, seed: 43, skip: (x) => x > w * 0.24 && x < w * 0.82 });
    brush(c, 4 * TWICE);
    g.filter = blur(0.7);
    gryphon(g, w * 0.455, h * 0.25, 0.95, "rgba(40,44,38,.92)");
    gryphon(g, w * 0.535, h * 0.14, 0.5, "rgba(64,70,58,.86)");
    g.filter = "none";
    const [small, s] = canvas(2600, Math.round((2600 * h) / w));
    s.imageSmoothingQuality = "high";
    s.drawImage(c, 0, 0, small.width, small.height);
    grit(small, 9, 5);
    return small;
  }

  /** Worn stone, grey, that repeats without a seam: the site tints it (soft-light) for its windows, its ground and its parchment. */
  function stone(size = 384, seed = 5) {
    const [c, g] = canvas(size, size), im = g.createImageData(size, size), r = rng(seed);
    const layer = (cells) => { const v = Array.from({ length: cells * cells }, r); return (x, y) => { const X = (x / size) * cells, Y = (y / size) * cells, i = Math.floor(X), j = Math.floor(Y), u = smooth(X - i), w = smooth(Y - j), at = (a, b) => v[((b % cells) * cells) + (a % cells)]; return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), w); }; };
    const [a, b, d, e, f] = [3, 7, 15, 34, 80].map(layer);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const base = 0.34 * a(x, y) + 0.28 * b(x, y) + 0.2 * d(x, y) + 0.12 * e(x, y) + 0.06 * f(x, y);
      const v = 128 + (base - 0.5) * 210 + (r() - 0.5) * 20, i = (y * size + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = Math.max(0, Math.min(255, v)); im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return c;
  }

  return { hyjal: hyjal().toDataURL("image/webp", 0.8), stone: stone().toDataURL("image/webp", 0.6) };
}

async function main() {
  const browser = await chromium.launch();
  const pictures = await (await browser.newPage()).evaluate(paint);
  await browser.close();
  for (const [name, address] of Object.entries(pictures)) {
    const file = join(__dirname, "../web/src/art", `${name}.webp`);
    const bytes = Buffer.from(address.split(",")[1], "base64");
    writeFileSync(file, bytes);
    console.log(`${name}.webp: ${Math.round(bytes.length / 1024)} KB`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
