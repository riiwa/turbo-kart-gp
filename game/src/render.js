// Drawing: a camera that follows the player's kart, the track with its edges and kerbs,
// the karts, the items, and the HUD — lap, position, time, item slot and a minimap —
// plus the title, countdown, paused and results screens.
import { KART, PALETTE, RACE, TRACK, VIEW, ITEMS } from './config.js';
import { PHASE_COUNTDOWN, PHASE_DONE, PHASE_RACE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function fmtTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  ctx.scale(dpr, dpr);

  let camX = 0;
  let camY = 0;

  function trackPath(track) {
    ctx.beginPath();
    ctx.moveTo(track.samples[0].x, track.samples[0].y);
    for (let i = 1; i < track.samples.length; i += 1) ctx.lineTo(track.samples[i].x, track.samples[i].y);
    ctx.closePath();
  }

  function drawTrack(track, state) {
    // Grass, mown in patches.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(camX - 40, camY - 40, VIEW.width + 80, VIEW.height + 80);
    ctx.fillStyle = PALETTE.grassDark;
    for (let i = 0; i < track.trees.length; i += 1) {
      const t = track.trees[i];
      if (t.x < camX - 60 || t.x > camX + VIEW.width + 60 || t.y < camY - 60 || t.y > camY + VIEW.height + 60) continue;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r + 14, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sand trap on the infield.
    ctx.fillStyle = PALETTE.sand;
    ctx.beginPath();
    ctx.ellipse(2150, 1250, 260, 150, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Asphalt: a wide white edge first, then the asphalt on top of it.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    trackPath(track);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = TRACK.halfWidth * 2 + 6;
    ctx.setLineDash([]);
    ctx.stroke();
    trackPath(track);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK.halfWidth * 2;
    ctx.stroke();
    // Centre dashes.
    trackPath(track);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Red/white kerbs on the outside of the two tightest corners.
    for (const at of [0.30, 0.62]) {
      const idx = Math.floor(at * track.count);
      for (let o = -6; o <= 6; o += 1) {
        const s = track.samples[(idx + o + track.count) % track.count];
        const nx = Math.cos(s.angle + Math.PI / 2);
        const ny = Math.sin(s.angle + Math.PI / 2);
        ctx.fillStyle = o % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
        ctx.fillRect(s.x + nx * (TRACK.halfWidth - 2) - 7, s.y + ny * (TRACK.halfWidth - 2) - 7, 14, 14);
      }
    }

    // Start/finish: a checkered band across the asphalt at sample 0.
    const s0 = track.samples[0];
    const nx = Math.cos(s0.angle + Math.PI / 2);
    const ny = Math.sin(s0.angle + Math.PI / 2);
    for (let r = -4; r < 4; r += 1) {
      for (let c = 0; c < 2; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? PALETTE.startWhite : PALETTE.startBlack;
        ctx.fillRect(s0.x + nx * (r * 20) - 10, s0.y + ny * (r * 20) - 10 + c * 20 - 10, 20, 20);
      }
    }

    // Boost pads: cyan chevrons on the inside line.
    for (const pad of track.boostPads) {
      const s = track.samples[pad];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = PALETTE.boostPad;
      ctx.beginPath();
      ctx.moveTo(-16, -26);
      ctx.lineTo(10, 0);
      ctx.lineTo(-16, 26);
      ctx.lineTo(-4, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Tyre stacks marking the corners.
    ctx.fillStyle = PALETTE.tire;
    for (const t of track.tyres) {
      if (t.x < camX - 40 || t.x > camX + VIEW.width + 40 || t.y < camY - 40 || t.y > camY + VIEW.height + 40) continue;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4a4d55';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    // Trees on top of the grass.
    for (const t of track.trees) {
      if (t.x < camX - 60 || t.x > camX + VIEW.width + 60 || t.y < camY - 60 || t.y > camY + VIEW.height + 60) continue;
      ctx.fillStyle = PALETTE.tree;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.treeLight;
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // Item boxes: floating golden cubes that bob.
    const bob = Math.sin(state.elapsed * 3) * 4;
    for (const box of state.items.boxes) {
      if (!box.active) continue;
      ctx.save();
      ctx.translate(box.x, box.y + bob);
      ctx.rotate(0.15);
      ctx.fillStyle = PALETTE.itemBox;
      ctx.strokeStyle = PALETTE.itemBoxEdge;
      ctx.lineWidth = 3;
      ctx.fillRect(-15, -15, 30, 30);
      ctx.strokeRect(-15, -15, 30, 30);
      ctx.fillStyle = PALETTE.itemBoxEdge;
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 1);
      ctx.restore();
    }
    // Oil slicks.
    for (const oil of state.items.oils) {
      if (!oil.active) continue;
      ctx.fillStyle = 'rgba(20, 16, 30, 0.9)';
      ctx.beginPath();
      ctx.ellipse(oil.x, oil.y, 22, 14, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(120, 90, 200, 0.55)';
      ctx.beginPath();
      ctx.ellipse(oil.x - 4, oil.y - 3, 10, 5, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawKart(kart, elapsed) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    if (kart.spin > 0) ctx.rotate(kart.angle + (KART.spinSeconds - kart.spin) * 14);
    else ctx.rotate(kart.angle);
    // Boost flames, flickering on a fixed rhythm so staged shots are reproducible.
    if (kart.boost > 0) {
      const flick = 30 + 8 * Math.sin(elapsed * 31 + kart.x * 0.05);
      ctx.fillStyle = '#ff9d00';
      ctx.beginPath();
      ctx.moveTo(-20, -10);
      ctx.lineTo(-20 - flick, 0);
      ctx.lineTo(-20, 10);
      ctx.closePath();
      ctx.fill();
    }
    // Wheels.
    ctx.fillStyle = '#14161a';
    ctx.fillRect(-13, -19, 12, 6);
    ctx.fillRect(-13, 13, 12, 6);
    ctx.fillRect(6, -19, 12, 6);
    ctx.fillRect(6, 13, 12, 6);
    // Body: a rounded kart in the driver's colour, nose forward.
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-19, -14, 40, 28, 9);
    ctx.fill();
    ctx.stroke();
    // Nose stripe and driver helmet.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(8, -4, 10, 8);
    ctx.fillStyle = '#f4f6f8';
    ctx.beginPath();
    ctx.arc(-2, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kart.color;
    ctx.beginPath();
    ctx.arc(-2, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    // Drift smoke.
    if (kart.drifting) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(-22, -12, 6, 0, Math.PI * 2);
      ctx.arc(-24, 12, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawShells(state) {
    for (const shell of state.items.shells) {
      if (!shell.active) continue;
      ctx.fillStyle = '#ff4d6d';
      ctx.strokeStyle = '#7a1030';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(shell.x, shell.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(shell.x - 3, shell.y - 3, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHud(state, screen, best) {
    const p = state.player;
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap and race time.
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(16, 14, 250, 74, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${Math.min(p.lap, RACE.laps)}/${RACE.laps}`, 30, 46);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(fmtTime(state.elapsed), 30, 74);
    // Top-centre: position, big.
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(VIEW.width / 2 - 90, 14, 180, 74, 10);
    ctx.fill();
    ctx.fillStyle = p.place === 1 ? PALETTE.gold : PALETTE.text;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ordinal(p.place), VIEW.width / 2, 66);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('POSITION', VIEW.width / 2, 82);
    // Top-right: item slot.
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(VIEW.width - 186, 14, 170, 74, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const label = p.item === ITEMS.BOOST ? 'BOOST' : p.item === ITEMS.SHELL ? 'SHELL' : p.item === ITEMS.OIL ? 'OIL' : '—';
    ctx.fillText(label, VIEW.width - 101, 48);
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(p.item ? 'E to use' : 'drive over ?', VIEW.width - 101, 72);
    // Bottom-left: speed.
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(16, VIEW.height - 66, 150, 52, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(Math.abs(p.speed) * 0.55)} km/h`, 30, VIEW.height - 30);
    // Drift charge bar.
    if (p.driftCharge > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(180, VIEW.height - 48, 120, 12);
      ctx.fillStyle = p.driftCharge >= KART.driftMinCharge ? '#19c2ff' : '#ffd23e';
      ctx.fillRect(180, VIEW.height - 48, 120 * p.driftCharge, 12);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText('DRIFT', 180, VIEW.height - 54);
    }
    // Minimap, bottom-right: the loop, the karts as dots, the player gold.
    const mw = 190;
    const mh = 120;
    const mx = VIEW.width - mw - 16;
    const my = VIEW.height - mh - 16;
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(mx - 8, my - 8, mw + 16, mh + 16, 10);
    ctx.fill();
    const bounds = state.track.bounds;
    const sx = mw / (bounds.maxX - bounds.minX);
    const sy = mh / (bounds.maxY - bounds.minY);
    const sc = Math.min(sx, sy);
    const ox = mx + (mw - (bounds.maxX - bounds.minX) * sc) / 2;
    const oy = my + (mh - (bounds.maxY - bounds.minY) * sc) / 2;
    ctx.strokeStyle = '#9aa0ab';
    ctx.lineWidth = 5;
    ctx.beginPath();
    state.track.samples.forEach((s, i) => {
      const x = ox + (s.x - bounds.minX) * sc;
      const y = oy + (s.y - bounds.minY) * sc;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    for (const kart of state.karts) {
      ctx.fillStyle = kart.player ? PALETTE.gold : kart.color;
      ctx.beginPath();
      ctx.arc(ox + (kart.x - bounds.minX) * sc, oy + (kart.y - bounds.minY) * sc, kart.player ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Centre flash message (lap changes, final lap).
    if (state.messageTimer > 0 && state.message) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 12;
      ctx.fillText(state.message, VIEW.width / 2, 170);
      ctx.shadowBlur = 0;
    }
    // Countdown numbers.
    if (state.phase === PHASE_COUNTDOWN) {
      const n = Math.ceil(state.countdown);
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 110px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 16;
      ctx.fillText(n > 0 ? String(n) : 'GO!', VIEW.width / 2, VIEW.height / 2 + 30);
      ctx.shadowBlur = 0;
    }
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(10, 12, 18, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent || PALETTE.text;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(title, VIEW.width / 2, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '22px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, VIEW.width / 2, 310 + i * 34);
    });
  }

  return {
    draw(state, screen, best, track) {
      const p = state.player;
      // Camera follows the player, clamped to the world.
      const tx = Math.max(0, Math.min(track.bounds.maxX + 120 - VIEW.width, p.x - VIEW.width / 2));
      const ty = Math.max(0, Math.min(track.bounds.maxY + 120 - VIEW.height, p.y - VIEW.height / 2));
      camX = tx;
      camY = ty;
      ctx.save();
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      ctx.translate(-camX, -camY);
      drawTrack(track, state);
      for (const kart of [...state.karts].sort((a, b) => (a.player ? 1 : 0) - (b.player ? 1 : 0))) drawKart(kart, state.elapsed);
      drawShells(state);
      ctx.restore();

      if (screen === SCREEN_TITLE) {
        overlay('TURBO KART GP', [
          '3 laps · 8 karts · items, drift boost, shells and oil',
          'Arrows / WASD to drive · Space to drift · E to use an item · P to pause',
          'Beat the pack and cross the line first.',
          '',
          'Press Enter or click to race',
        ], PALETTE.gold);
      } else if (screen === SCREEN_PAUSED) {
        overlay('PAUSED', ['Press P or Enter to keep racing', 'M to mute the sound']);
      } else if (screen === SCREEN_OVER) {
        const order = [...state.karts].sort((a, b) => a.place - b.place);
        const lines = order.map((k) => `${ordinal(k.place)}  ${k.name}   ${k.finished ? fmtTime(k.finishTime) : `Lap ${k.lap}/3`}`);
        lines.push('');
        lines.push(`Your time: ${fmtTime(p.finishTime)}   Best lap: ${fmtTime(p.bestLap)}`);
        if (best > 0) lines.push(`Best race: ${fmtTime(best)}`);
        lines.push('Press Enter to race again');
        overlay(p.place === 1 ? 'YOU WIN!' : `FINISHED ${ordinal(p.place).toUpperCase()}`, lines, p.place === 1 ? PALETTE.gold : PALETTE.text);
      }
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, screen, best);
    },
  };
}
