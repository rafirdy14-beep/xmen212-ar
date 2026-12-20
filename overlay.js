// Animated overlay drawn on a 2D canvas, registered 1:1 on top of the artwork.
// Loop (9 s): color floods out from Wolverine's chest -> three claw slashes rip
// across -> claws gleam -> color drains away -> repeat.
// Coordinates are fractions of the artwork (0..1), so the same code works for
// the AR texture and the camera-free preview.

const W = 864, H = 1332;                // 2x the source art (432 x 666)
const LOOP = 9;                          // seconds
const ORIGIN = [0.52, 0.44];             // flood starts at the chest
const CLAWS = [                          // claw tips to gleam (fractions)
  [0.07, 0.53], [0.10, 0.56], [0.15, 0.585],
  [0.93, 0.70], [0.955, 0.66], [0.965, 0.74],
];
const SLASHES = [                        // three parallel slash marks
  [[0.86, 0.14], [0.18, 0.86]],
  [[0.94, 0.20], [0.26, 0.92]],
  [[0.78, 0.08], [0.10, 0.80]],
];

const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const seg = (t, a, b) => ease((t - a) / (b - a));

export function createOverlay(artImg, opts = {}) {
  const flood = opts.flood !== false;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Pre-render a fully colored version of the art: line art multiplied by
  // a comic palette (gold core, X-Men blue body, deep night edges, red logo).
  const colored = document.createElement('canvas');
  colored.width = W; colored.height = H;
  const c = colored.getContext('2d');
  // palette first (radial body colors + a soft red/gold band for the logo), then multiply the line art in
  const g = c.createRadialGradient(W * ORIGIN[0], H * ORIGIN[1], 20, W * 0.5, H * 0.5, H * 0.75);
  g.addColorStop(0, '#ffd23a');
  g.addColorStop(0.28, '#ffb21a');
  g.addColorStop(0.5, '#2f6bff');
  g.addColorStop(1, '#2a1260');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  const logo = c.createLinearGradient(0, 0, 0, H * 0.26);
  logo.addColorStop(0, 'rgba(255,59,47,1)'); logo.addColorStop(0.6, 'rgba(255,194,26,0.9)'); logo.addColorStop(1, 'rgba(255,194,26,0)');
  c.fillStyle = logo; c.fillRect(0, 0, W, H * 0.26);
  c.globalCompositeOperation = 'multiply';
  c.drawImage(artImg, 0, 0, W, H);
  c.globalCompositeOperation = 'source-over';

  const mask = document.createElement('canvas');
  mask.width = W; mask.height = H;
  const m = mask.getContext('2d');

  function draw(seconds) {
    const t = seconds % LOOP;
    ctx.clearRect(0, 0, W, H);

    // 1. Color flood (0-2.4s in, holds, drains 7.6-8.8s)
    const grow = seg(t, 0.2, 2.4), drain = seg(t, 7.6, 8.8);
    const reach = grow * H * 1.05;
    if (flood && reach > 1 && drain < 1) {
      m.clearRect(0, 0, W, H);
      m.globalCompositeOperation = 'source-over';
      m.drawImage(colored, 0, 0);
      m.globalCompositeOperation = 'destination-in';
      const r = m.createRadialGradient(W * ORIGIN[0], H * ORIGIN[1], Math.max(0, reach - 140), W * ORIGIN[0], H * ORIGIN[1], reach);
      r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(1, 'rgba(0,0,0,0)');
      m.fillStyle = r; m.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1 - drain;
      ctx.drawImage(mask, 0, 0);
      // bright leading edge of the wave
      if (grow < 1) {
        ctx.globalCompositeOperation = 'lighter';
        const edge = ctx.createRadialGradient(W * ORIGIN[0], H * ORIGIN[1], Math.max(0, reach - 60), W * ORIGIN[0], H * ORIGIN[1], reach);
        edge.addColorStop(0, 'rgba(255,220,120,0)'); edge.addColorStop(0.7, 'rgba(255,230,150,0.55)'); edge.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = edge; ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
    }

    // 2. Claw slashes (2.6-4.6s): rip in quickly, glow, fade
    SLASHES.forEach(([a, b], i) => {
      const start = 2.6 + i * 0.12;
      const rip = seg(t, start, start + 0.28);
      const fade = 1 - seg(t, start + 0.9, start + 2.0);
      if (rip <= 0 || fade <= 0) return;
      const x1 = a[0] * W, y1 = a[1] * H;
      const x2 = x1 + (b[0] * W - x1) * rip, y2 = y1 + (b[1] * H - y1) * rip;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.lineCap = 'round';
      ctx.shadowColor = '#9fe7ff'; ctx.shadowBlur = 40;
      ctx.strokeStyle = 'rgba(120,210,255,0.9)'; ctx.lineWidth = 26;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.shadowBlur = 12; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.restore();
    });
    // screen flash as the slashes land
    const flash = seg(t, 2.6, 2.75) * (1 - seg(t, 2.75, 3.3));
    if (flood && flash > 0) { ctx.fillStyle = `rgba(255,255,255,${0.35 * flash})`; ctx.fillRect(0, 0, W, H); }

    // 3. Claw gleam: star glints running along the claw tips (4.2-7.4s, and a soft idle pulse)
    CLAWS.forEach(([x, y], i) => {
      const local = (t - 4.2 - i * 0.18);
      let s = local > 0 && local < 0.7 ? Math.sin(Math.PI * local / 0.7) : 0;
      s = Math.max(s, 0.18 * (0.5 + 0.5 * Math.sin(seconds * 3 + i)));
      if (s <= 0.01) return;
      star(ctx, x * W, y * H, 16 + 70 * s, s);
    });
  }

  return { canvas, draw, aspect: H / W };
}

function star(ctx, x, y, r, a) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 0.5);
  g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(160,220,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke();
  ctx.lineWidth = 2; const d = r * 0.45;
  ctx.beginPath(); ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d); ctx.moveTo(x - d, y + d); ctx.lineTo(x + d, y - d); ctx.stroke();
  ctx.restore();
}
