export type GoodsKind = 'badge' | 'palette' | 'card';
export type GoodsFinish = 'matte' | 'gloss' | 'shards' | 'laser' | 'glitter';
export type GoodsMode = 'view' | 'crop' | 'paint' | 'erase' | 'pick';
export interface GoodsPoint { x: number; y: number }
export interface GoodsStroke { points: GoodsPoint[]; radius: number; erase: boolean }
export interface GoodsDesign {
  kind: GoodsKind;
  finish: GoodsFinish;
  title: string;
  palette: string[];
  paletteLayout?: 'strip' | 'swatch';
  primaryColorIndex?: number;
  paletteNotes?: string[];
  cardShape?: 'portrait' | 'square';
  edge?: 'silver' | 'gold' | 'none';
  zoom: number;
  panX: number;
  panY: number;
  tiltX: number;
  tiltY: number;
  back: boolean;
  localFoil: boolean;
  strokes: GoodsStroke[];
}

export function createGoodsDesign(kind: GoodsKind = 'badge'): GoodsDesign {
  return {
    kind, finish: kind === 'palette' ? 'matte' : 'laser', title: '', palette: ['#e0c49e', '#b88d83', '#7a736b', '#555f69', '#353948'],
    zoom: 1, panX: 0, panY: 0, tiltX: 0, tiltY: 0, back: false, localFoil: false, strokes: [],
  };
}

// The same logical coordinates drive the live preview, brush hit-testing and PNG.
export const ART_SIZE = 600;
export const bound = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
type Rect = { x: number; y: number; w: number; h: number };
type Ctx = CanvasRenderingContext2D;

const boxes: Record<GoodsKind, Rect> = {
  badge: { x: 59, y: 59, w: 482, h: 482 },
  palette: { x: 112, y: 45, w: 376, h: 510 },
  card: { x: 119, y: 43, w: 362, h: 514 },
};

function itemBox(design: GoodsDesign): Rect {
  if (design.kind === 'card' && design.cardShape === 'square') return { x: 70, y: 70, w: 460, h: 460 };
  return boxes[design.kind];
}

function silhouette(design: GoodsDesign) {
  const r = itemBox(design), path = new Path2D();
  if (design.kind === 'badge') path.arc(300, 300, r.w / 2, 0, Math.PI * 2);
  else {
    const radius = design.kind === 'palette' || design.cardShape === 'square' ? 5 : 18;
    path.moveTo(r.x + radius, r.y);
    path.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, radius);
    path.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, radius);
    path.arcTo(r.x, r.y + r.h, r.x, r.y, radius);
    path.arcTo(r.x, r.y, r.x + r.w, r.y, radius);
    path.closePath();
  }
  return path;
}

export function photoBox(design: GoodsDesign): Rect {
  if (design.kind !== 'palette') return itemBox(design);
  return { x: 127, y: 60, w: 346, h: 339 };
}

export function placement(image: HTMLImageElement, design: GoodsDesign): Rect {
  const r = photoBox(design);
  const scale = Math.max(r.w / image.naturalWidth, r.h / image.naturalHeight) * bound(design.zoom, 1, 3);
  const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
  return {
    x: r.x + (r.w - w) * (1 - bound(design.panX, -1, 1)) / 2,
    y: r.y + (r.h - h) * (1 - bound(design.panY, -1, 1)) / 2, w, h,
  };
}

function project(d: GoodsDesign) {
  const yaw = bound(d.tiltX, -1, 1) * 0.66, pitch = bound(d.tiltY, -1, 1) * 0.57;
  return { a: Math.cos(yaw), b: Math.sin(pitch) * Math.sin(yaw), d: Math.cos(pitch), dx: Math.sin(yaw), dy: -Math.sin(pitch) * Math.cos(yaw) };
}

export function facePoint(point: GoodsPoint, design: GoodsDesign): GoodsPoint {
  const p = project(design), x = (point.x - 300) / p.a;
  return { x: x + 300, y: (point.y - 300 - p.b * x) / p.d + 300 };
}

export function isOnPhoto(point: GoodsPoint, design: GoodsDesign) {
  if (design.back) return false;
  const r = photoBox(design);
  if (design.kind === 'badge') return Math.hypot(point.x - 300, point.y - 300) < r.w / 2;
  return point.x >= r.x && point.y >= r.y && point.x < r.x + r.w && point.y < r.y + r.h;
}

function stops(g: CanvasGradient, values: [number, string][]) {
  for (const [position, color] of values) g.addColorStop(position, color);
  return g;
}

function paintMetalBack(ctx: Ctx, d: GoodsDesign) {
  const shift = d.tiltX * 47;
  ctx.fillStyle = stops(ctx.createLinearGradient(75 + shift, 90, 520 + shift, 467), [
    [0, '#768088'], [.23, '#ced2d0'], [.39, '#9ba3a5'], [.67, '#e9e9e3'], [1, '#90999a'],
  ]);
  ctx.fillRect(0, 0, 600, 600);
  for (const [r, color, width] of [[224, '#687272', 5], [220, '#e7eae6', 3], [207, '#879293', 2]] as const) {
    ctx.beginPath(); ctx.arc(300, 300, r, 0, Math.PI * 2); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }
  ctx.save(); ctx.translate(300, 292); ctx.rotate(-0.18); ctx.lineCap = 'round';
  ctx.shadowColor = '#36404480'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 5;
  ctx.strokeStyle = '#566061'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(-103, 3); ctx.lineTo(104, 3); ctx.quadraticCurveTo(128, -30, 91, -15); ctx.lineTo(-97, -9); ctx.stroke();
  ctx.shadowColor = 'transparent'; ctx.lineWidth = 3; ctx.strokeStyle = '#f2f2e8'; ctx.stroke();
  for (const x of [-107, 105]) {
    const metal = stops(ctx.createLinearGradient(x - 8, 0, x + 8, 0), [[0, '#60696b'], [.5, '#eff0e8'], [1, '#727a7a']]);
    ctx.fillStyle = metal; ctx.fillRect(x - 7, -16, 14, 28);
  }
  ctx.restore();
}

function colorList(d: GoodsDesign) {
  const colors = d.palette.filter(color => /^#[a-f\d]{6}$/i.test(color)).slice(0, 8);
  return colors.length ? colors : ['#9a8176'];
}

function paper(ctx: Ctx, d: GoodsDesign) {
  ctx.fillStyle = '#fbf8f0'; ctx.fillRect(0, 0, 600, 600);
  const r = itemBox(d), palette = colorList(d);
  if (d.back) {
    if (d.kind === 'card') {
      ctx.fillStyle = palette[palette.length - 1]; ctx.fillRect(0, 0, 600, 600);
      ctx.strokeStyle = '#fff9de91'; ctx.lineWidth = 1.5; ctx.strokeRect(r.x + 17, r.y + 17, r.w - 34, r.h - 34);
      ctx.save(); ctx.translate(300, 284);
      for (let i = 0; i < 7; i++) {
        ctx.rotate(Math.PI / 7); ctx.beginPath(); ctx.ellipse(0, 0, 42, 98, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore(); ctx.fillStyle = '#fff6db'; ctx.font = '600 20px serif'; ctx.textAlign = 'center';
      ctx.fillText(d.title, 300, 455, r.w - 64);
    } else {
      const x = r.x + 31, y = r.y + 76, height = (r.h - 119) / palette.length;
      ctx.fillStyle = '#312d29'; ctx.font = 'bold 22px sans-serif';
      ctx.fillText(d.title || '印象色', x, r.y + 49, r.w - 62);
      palette.forEach((color, index) => {
        ctx.fillStyle = color; ctx.fillRect(x, y + index * height, 85, height - 5);
        const note = d.paletteNotes?.[index]?.trim();
        const baseline = y + (index + .5) * height;
        ctx.fillStyle = '#383530'; ctx.font = '17px monospace';
        ctx.fillText(color.toUpperCase(), x + 105, baseline + (note ? -3 : 5));
        if (note) {
          ctx.fillStyle = '#65594f'; ctx.font = '15px sans-serif';
          ctx.fillText(note, x + 105, baseline + 17, r.w - 170);
        }
      });
    }
  }
}

function paletteFace(ctx: Ctx, d: GoodsDesign) {
  const colors = colorList(d), x = 127, y = 418, w = 346;
  if (d.paletteLayout === 'swatch') {
    const main = colors[bound(d.primaryColorIndex ?? 0, 0, colors.length - 1)] ?? colors[0];
    ctx.fillStyle = main; ctx.fillRect(x, y, w, 68);
    ctx.fillStyle = '#33322f'; ctx.font = '15px monospace'; ctx.fillText(main.toUpperCase(), x, 511);
  } else {
    const width = w / colors.length;
    colors.forEach((color, index) => {
      ctx.fillStyle = color; ctx.fillRect(x + width * index, y, width + .15, 59);
      ctx.fillStyle = '#494542'; ctx.font = '12px monospace'; ctx.fillText(color.slice(1).toUpperCase(), x + width * index, 497, width - 4);
    });
  }
  ctx.fillStyle = '#332f29'; ctx.font = '600 20px serif'; ctx.fillText(d.title, x, 535, w);
}

function cardEdge(ctx: Ctx, d: GoodsDesign, path: Path2D) {
  // The stamped border catches light independently of the foil printed on the illustration.
  if (d.edge === 'none') return;
  const offset = d.tiltX * 80 + d.tiltY * 55;
  const edge = stops(ctx.createLinearGradient(110 + offset, 25, 461 + offset, 553), d.edge === 'gold' ? [
    [0, '#7b4f21'], [.17, '#ffe69f'], [.35, '#b4833e'], [.50, '#fff4c9'], [.67, '#a67b31'], [.82, '#efd99b'], [1, '#76501c'],
  ] : [
    [0, '#676874'], [.17, '#f2f5fa'], [.35, '#abacb9'], [.50, '#fdfdf7'], [.67, '#a3a2b0'], [.82, '#e3e3e3'], [1, '#737480'],
  ]);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 7; ctx.stroke(path);
}

function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function paintFinish(ctx: Ctx, d: GoodsDesign) {
  if (d.finish === 'matte') return;
  const light = 250 + d.tiltX * 150 - d.tiltY * 65;
  if (d.finish === 'laser' || d.finish === 'shards') {
    const rainbow = ctx.createLinearGradient(light - 250, 75, light + 250, 470);
    for (let i = 0; i <= 12; i++) rainbow.addColorStop(i / 12, `hsla(${i * 67 + d.tiltX * 95},89%,68%,${.16 + .1 * Math.cos(i)})`);
    ctx.fillStyle = rainbow; ctx.fillRect(0, 0, 600, 600);
  }
  const rand = randomSequence(20261108);
  if (d.finish === 'shards') {
    // Adjacent triangles share corners so that the seams form a fixed foil pattern.
    let last: GoodsPoint[] = [];
    for (let row = -1; row < 12; row++) {
      const next = Array.from({ length: 14 }, (_, col) => ({
        x: (col - 1) * 55 + rand() * 27, y: row * 61 + rand() * 30,
      }));
      for (let col = 1; col < next.length && last.length; col++) {
        for (const triangle of [[last[col - 1], last[col], next[col]], [last[col - 1], next[col], next[col - 1]]]) {
          const phase = rand() * Math.PI * 2;
          const shine = Math.pow((Math.sin(phase + d.tiltX * 4 + d.tiltY * 2) + 1) / 2, 3);
          ctx.fillStyle = `hsla(${phase * 57 + light},78%,78%,${shine * .42})`;
          ctx.beginPath(); ctx.moveTo(triangle[0].x, triangle[0].y); ctx.lineTo(triangle[1].x, triangle[1].y);
          ctx.lineTo(triangle[2].x, triangle[2].y); ctx.closePath(); ctx.fill();
        }
      }
      last = next;
    }
  }
  if (d.finish === 'glitter') {
    for (let i = 0; i < 980; i++) {
      const x = rand() * 600, y = rand() * 600, hue = rand() * 360;
      const glint = Math.max(0, Math.sin(hue + d.tiltX * 6 - d.tiltY * 3));
      ctx.fillStyle = `hsla(${hue},80%,82%,${.16 + .72 * glint})`;
      const size = .7 + glint * 1.5;
      ctx.fillRect(x, y, size, size);
      if (i % 31 === 0 && glint > .72) {
        ctx.fillRect(x + size / 2, y - 3, 1, 8); ctx.fillRect(x - 3, y + size / 2, 8, 1);
      }
    }
  }
  const band = stops(ctx.createLinearGradient(light - 130, 80, light + 150, 360), [
    [0, 'transparent'], [.42, 'transparent'], [.51, '#ffffff36'], [.58, '#ffffff0c'], [.7, 'transparent'], [1, 'transparent'],
  ]);
  ctx.fillStyle = band; ctx.fillRect(0, 0, 600, 600);
}

function drawMask(ctx: Ctx, strokes: GoodsStroke[], img: Rect) {
  ctx.save();
  ctx.translate(img.x, img.y); ctx.scale(img.w, img.w);
  const aspect = img.h / img.w;
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const stroke of strokes) {
    if (!stroke.points.length) continue;
    ctx.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over';
    ctx.lineWidth = stroke.radius * 2;
    const first = stroke.points[0];
    if (stroke.points.length === 1) {
      ctx.beginPath(); ctx.arc(first.x, first.y * aspect, stroke.radius, 0, 2 * Math.PI); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(first.x, first.y * aspect);
      for (const p of stroke.points.slice(1)) ctx.lineTo(p.x, p.y * aspect);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function createWorkspace() {
  return { mask: document.createElement('canvas'), finish: document.createElement('canvas') };
}

export function drawGoods(canvas: HTMLCanvasElement, image: HTMLImageElement, d: GoodsDesign, buffers: ReturnType<typeof createWorkspace>) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建周边画布');
  const scale = canvas.width / ART_SIZE, path = silhouette(d), p = project(d), art = placement(image, d);
  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  const applyPlane = (depth: number) => {
    ctx.translate(300 + depth * p.dx, 300 + depth * p.dy);
    ctx.transform(p.a, p.b, 0, p.d, 0, 0); ctx.translate(-300, -300);
  };
  const depth = d.kind === 'badge' ? 14 : 3;
  const wrap = d.kind === 'badge' && !d.back && Math.hypot(p.dx, p.dy) > .02
    ? ctx.createPattern(image, 'no-repeat') : null;
  wrap?.setTransform(new DOMMatrix().translate(art.x, art.y).scale(art.w / image.naturalWidth, art.h / image.naturalHeight));
  for (let layer = depth; layer > 0; layer--) {
    ctx.save(); applyPlane(-layer);
    const shade = 100 + Math.round(78 * Math.sin(Math.PI * layer / (depth + 1)));
    ctx.fillStyle = d.kind === 'palette' ? '#d7d0bd' : `rgb(${shade},${shade + 4},${shade + 8})`;
    ctx.fill(path);
    if (wrap && layer < depth - 1) {
      ctx.clip(path);
      ctx.lineWidth = 5;
      ctx.strokeStyle = wrap; ctx.stroke(path);
      ctx.strokeStyle = `rgba(49,43,47,${.08 + .36 * layer / depth})`; ctx.stroke(path);
    }
    ctx.restore();
  }
  ctx.save(); applyPlane(0); ctx.clip(path);
  if (d.kind === 'badge' && d.back) paintMetalBack(ctx, d);
  else paper(ctx, d);
  if (!d.back) {
    const picture = photoBox(d);
    ctx.save(); ctx.beginPath(); ctx.rect(picture.x, picture.y, picture.w, picture.h); ctx.clip();
    ctx.drawImage(image, art.x, art.y, art.w, art.h);
    ctx.restore();
    if (d.kind === 'palette') paletteFace(ctx, d);
    if (!d.localFoil) paintFinish(ctx, d);
    else if (d.strokes.length && d.finish !== 'matte') {
      const mask = buffers.mask, finish = buffers.finish;
      for (const layer of [mask, finish]) {
        if (layer.width !== canvas.width || layer.height !== canvas.height) { layer.width = canvas.width; layer.height = canvas.height; }
      }
      const m = mask.getContext('2d')!, f = finish.getContext('2d')!;
      m.clearRect(0, 0, mask.width, mask.height); m.save(); m.scale(scale, scale); drawMask(m, d.strokes, art); m.restore();
      f.clearRect(0, 0, finish.width, finish.height); f.save(); f.scale(scale, scale); paintFinish(f, d); f.restore();
      f.save(); f.globalCompositeOperation = 'destination-in'; f.drawImage(mask, 0, 0); f.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(picture.x, picture.y, picture.w, picture.h); ctx.clip();
      ctx.drawImage(finish, 0, 0, 600, 600); ctx.restore();
    }
    if (d.kind === 'badge') {
      const dome = stops(ctx.createRadialGradient(278 + d.tiltX * 18, 264 + d.tiltY * 20, 25, 300, 300, 242), [
        [0, 'transparent'], [.78, 'transparent'], [.9, '#29242b12'], [.95, '#1714213b'], [.978, '#ffffff80'], [1, '#35323bba'],
      ]);
      ctx.fillStyle = dome; ctx.fillRect(0, 0, 600, 600);
      if (d.finish !== 'matte') {
        const lightX = 221 + d.tiltX * 89, lightY = 138 + d.tiltY * 55;
        ctx.save(); ctx.translate(lightX, lightY); ctx.rotate(-.38); ctx.scale(1, .36);
        ctx.fillStyle = stops(ctx.createRadialGradient(0, 0, 0, 0, 0, 142), [[0, '#ffffff50'], [1, 'transparent']]);
        ctx.fillRect(-143, -143, 286, 286); ctx.restore();
      }
    }
  }
  if (d.kind === 'card') cardEdge(ctx, d, path);
  ctx.strokeStyle = '#453d432a'; ctx.lineWidth = 1.8; ctx.stroke(path);
  ctx.restore(); ctx.restore();
}

function rgbHex(r: number, g: number, b: number) {
  return '#' + [r, g, b].map(c => Math.round(c).toString(16).padStart(2, '0')).join('');
}

export function originalColor(image: HTMLImageElement, x: number, y: number) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, bound(Math.floor(x * image.naturalWidth), 0, image.naturalWidth - 1),
    bound(Math.floor(y * image.naturalHeight), 0, image.naturalHeight - 1), 1, 1, 0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return a > 0 ? rgbHex(r, g, b) : null;
}

export function imagePalette(image: HTMLImageElement) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0, 96, 96);
  const data = ctx.getImageData(0, 0, 96, 96).data;
  const histogram = new Map<number, { count: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 96) continue;
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
    let bin = histogram.get(key);
    if (!bin) { bin = { count: 0, r: 0, g: 0, b: 0 }; histogram.set(key, bin); }
    bin.count++; bin.r += r; bin.g += g; bin.b += b;
  }
  const colors: number[][] = [];
  for (const bin of [...histogram.values()].sort((a, b) => b.count - a.count)) {
    const candidate = [bin.r, bin.g, bin.b].map(sum => sum / bin.count);
    if (colors.every(c => Math.hypot(c[0] - candidate[0], c[1] - candidate[1], c[2] - candidate[2]) > 42)) colors.push(candidate);
    if (colors.length === 5) break;
  }
  return colors.map(([r, g, b]) => rgbHex(r, g, b));
}
