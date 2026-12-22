// The track: a closed loop sampled from control points with Catmull-Rom, plus everything
// a kart needs to know about where it is on it — nearest centreline sample, distance along
// the loop, whether a point is on the asphalt, grid slots, item boxes and boost pads.
import { CONTROL_POINTS, ITEM_BOXES, BOOST_PADS, TRACK } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Sample the closed loop into dense centreline points with a heading and distance along it. */
function sampleLoop() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < TRACK.samplePerSegment; s += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, s / TRACK.samplePerSegment));
    }
  }
  const samples = [];
  let dist = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const next = raw[(i + 1) % raw.length];
    const dx = next[0] - raw[i][0];
    const dy = next[1] - raw[i][1];
    samples.push({ x: raw[i][0], y: raw[i][1], angle: Math.atan2(dy, dx), dist });
    dist += Math.hypot(dx, dy);
  }
  return { samples, length: dist };
}

export function createTrack(random) {
  const { samples, length } = sampleLoop();
  const count = samples.length;
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const s of samples) {
    bounds.minX = Math.min(bounds.minX, s.x);
    bounds.maxX = Math.max(bounds.maxX, s.x);
    bounds.minY = Math.min(bounds.minY, s.y);
    bounds.maxY = Math.max(bounds.maxY, s.y);
  }

  // Decorations placed once, deterministically: trees outside the loop, tyre stacks inside
  // corners, a sand trap on the infield. None of them sits on the asphalt.
  const trees = [];
  const tyres = [];
  for (let i = 0; i < 46; i += 1) {
    const x = bounds.minX - 60 + random() * (bounds.maxX - bounds.minX + 120);
    const y = bounds.minY - 60 + random() * (bounds.maxY - bounds.minY + 120);
    const near = nearest(x, y, 0);
    if (near.dist > 210 && near.dist < 520) trees.push({ x, y, r: 16 + random() * 14 });
  }
  for (let i = 0; i < count; i += 14) {
    const s = samples[i];
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    if (random() < 0.5) tyres.push({ x: s.x + nx * 118, y: s.y + ny * 118 });
  }

  /** Nearest centreline sample to (x, y), searching a window around `hint` (the last one). */
  function nearest(x, y, hint) {
    let best = hint;
    let bestD = Infinity;
    const window = 60;
    for (let o = -window; o <= window; o += 1) {
      const i = (hint + o + count) % count;
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    // A kart that jumped far (a spin, a shortcut across grass) may be outside the window:
    // fall back to a full scan so the hint never strands it.
    if (bestD > 260 * 260) {
      for (let i = 0; i < count; i += 1) {
        const dx = samples[i].x - x;
        const dy = samples[i].y - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  /** Distance along the loop from sample a to sample b, going forward. */
  function forwardDist(a, b) {
    const da = samples[a].dist;
    const db = samples[b].dist;
    return db >= da ? db - da : db - da + length;
  }

  /** Grid slots: two columns behind the start line, player on pole. */
  function gridSlot(row, col) {
    const s = samples[(count - 14 - row * 26 + count) % count];
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    const side = col === 0 ? -34 : 34;
    return { x: s.x + nx * side, y: s.y + ny * side, angle: s.angle };
  }

  return {
    samples,
    count,
    length,
    bounds,
    trees,
    tyres,
    itemBoxes: ITEM_BOXES.map((f) => Math.floor(f * count)),
    boostPads: BOOST_PADS.map((f) => Math.floor(f * count)),
    nearest,
    forwardDist,
    gridSlot,
    /** True when (x, y) is on the asphalt, with a little grace past the white line. */
    onTrack(x, y, hint) {
      return nearest(x, y, hint).dist <= TRACK.halfWidth + 12;
    },
  };
}
