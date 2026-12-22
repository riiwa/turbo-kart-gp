// The race: countdown, laps, positions, item hits and the finish. No drawing and no
// browser in here — step() advances one fixed step and returns what happened as bit flags.
import { DRIVERS, ITEMS, KART, RACE, STEP, TRACK } from './config.js';
import { createKart, stepKart, separateKarts, aiDrive } from './kart.js';
import { createItems } from './items.js';

export const EVENT_PICKUP = 1;
export const EVENT_SHELL_HIT = 2;
export const EVENT_OIL_HIT = 4;
export const EVENT_BOOST = 8;
export const EVENT_LAP = 16;
export const EVENT_FINISH = 32;
export const EVENT_COUNT = 64;

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_DONE = 'done';

export function createWorld(random, track) {
  const karts = DRIVERS.map((driver, i) => {
    const slot = track.gridSlot(Math.floor(i / 2), i % 2);
    // Pole first, then back: the player starts on pole, rivals behind by skill.
    const skill = driver.player ? 1.0 : 0.96 + random() * 0.05;
    const kart = createKart(driver, slot, skill);
    kart.sample = track.nearest(kart.x, kart.y, 0).index;
    return kart;
  });
  const items = createItems(track, random);
  const state = {
    karts,
    items,
    track,
    phase: PHASE_COUNTDOWN,
    countdown: 3.2,
    elapsed: 0,
    player: karts[0],
    lastLapFlash: 0,
    message: '',
    messageTimer: 0,
  };

  function reset() {
    karts.forEach((kart, i) => {
      const slot = track.gridSlot(Math.floor(i / 2), i % 2);
      kart.x = slot.x;
      kart.y = slot.y;
      kart.angle = slot.angle;
      kart.speed = 0;
      kart.sample = track.nearest(kart.x, kart.y, 0).index;
      kart.lap = 1;
      kart.progress = 0;
      kart.finished = false;
      kart.finishTime = 0;
      kart.bestLap = 0;
      kart.lapStart = 0;
      kart.item = null;
      kart.boost = 0;
      kart.spin = 0;
      kart.drift = 0;
      kart.driftCharge = 0;
      kart.drifting = false;
      kart.offTrack = false;
      kart.place = i + 1;
      kart.nextGate = 0;
      kart.useItemTimer = 1 + random() * 3;
    });
    for (const box of items.boxes) {
      box.active = true;
      box.timer = 0;
    }
    for (const shell of items.shells) shell.active = false;
    for (const oil of items.oils) oil.active = false;
    state.phase = PHASE_COUNTDOWN;
    state.countdown = 3.2;
    state.elapsed = 0;
    state.message = '';
    state.messageTimer = 0;
  }

  function rankKarts() {
    const order = [...karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      const pa = (a.lap - 1) * track.length + track.forwardDist(0, a.sample);
      const pb = (b.lap - 1) * track.length + track.forwardDist(0, b.sample);
      return pb - pa;
    });
    order.forEach((kart, i) => {
      kart.place = i + 1;
    });
    return order;
  }

  function lapTime(kart) {
    return state.elapsed - kart.lapStart;
  }

  /** Checkpoints around the loop, one every TRACK.checkpointEvery samples. */
  const gateCount = Math.floor(track.count / TRACK.checkpointEvery);
  function gateSample(gate) {
    return (gate % gateCount) * TRACK.checkpointEvery;
  }

  /** Advance the kart's next gate when it drives forward over the gate's sample. */
  function passGate(kart, prevSample) {
    const moved = track.forwardDist(prevSample, kart.sample);
    if (moved >= 50) return; // reversing, or a jump: not a forward gate pass
    const toGate = track.forwardDist(prevSample, gateSample(kart.nextGate));
    if (toGate <= moved) kart.nextGate += 1;
  }

  function crossStart(kart, prevSample) {
    // Crossing the start line forward: sample wraps from the end of the loop to the start.
    return prevSample > track.count * 0.8 && kart.sample < track.count * 0.2;
  }

  function step(dt, playerDrive, useItem) {
    let events = 0;
    if (state.messageTimer > 0) state.messageTimer -= dt;
    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = PHASE_RACE;
        state.elapsed = 0;
        for (const kart of karts) kart.lapStart = 0;
        events |= EVENT_COUNT;
      }
      return events;
    }
    if (state.phase === PHASE_DONE) return events;
    state.elapsed += dt;

    // The player drives; rivals drive themselves, with a little rubber-banding so the
    // pack stays a race: karts far behind the player run slightly faster, and vice versa.
    for (const kart of karts) {
      const prevSample = kart.sample;
      if (kart.finished) continue;
      let drive;
      if (kart.player) {
        drive = playerDrive;
      } else {
        drive = aiDrive(kart, track, dt);
        const gap = state.player.progress - kart.progress;
        if (gap > 700) drive.throttle = 1;
        if (kart.speed > kart.topSpeed * 1.04) drive.throttle = 0.4;
      }
      stepKart(kart, drive, dt, track);
      kart.progress = (kart.lap - 1) * track.length + track.forwardDist(0, kart.sample);
      passGate(kart, prevSample);

      // Boost pads on the inside line fire when a kart rolls over one.
      for (const pad of track.boostPads) {
        const s = track.samples[pad];
        const dx = s.x - kart.x;
        const dy = s.y - kart.y;
        if (dx * dx + dy * dy < 30 * 30 && kart.boost <= 0.2) {
          kart.boost = Math.max(kart.boost, 0.9);
          if (kart.player) events |= EVENT_BOOST;
        }
      }

      // Lap counting: crossing the line forward, after at least a few seconds a lap,
      // and only once every checkpoint gate around the loop has been passed — cutting
      // across the infield near the line earns no lap.
      if (crossStart(kart, prevSample) && state.elapsed - kart.lapStart > 8 && kart.nextGate >= gateCount) {
        const t = lapTime(kart);
        if (kart.lap > 1 || state.elapsed > 8) {
          if (kart.bestLap === 0 || t < kart.bestLap) kart.bestLap = t;
        }
        kart.lap += 1;
        kart.lapStart = state.elapsed;
        kart.nextGate = 1; // the start line (gate 0) was just crossed
        if (kart.player) {
          events |= EVENT_LAP;
          state.lastLapFlash = 1.6;
          state.message = kart.lap > RACE.laps ? 'Final lap!' : `Lap ${kart.lap} of ${RACE.laps}`;
          state.messageTimer = 1.6;
        }
        if (kart.lap > RACE.laps) {
          kart.finished = true;
          kart.finishTime = state.elapsed;
          if (kart.player) {
            events |= EVENT_FINISH;
            state.phase = PHASE_DONE;
          }
        }
      }
    }
    // The race is over the moment the player finishes: nothing else resolves this step.
    if (state.phase === PHASE_DONE) {
      rankKarts();
      return events;
    }

    // Kart-to-kart contact.
    for (let i = 0; i < karts.length; i += 1) {
      for (let j = i + 1; j < karts.length; j += 1) {
        separateKarts(karts[i], karts[j]);
      }
    }

    // Item boxes.
    for (const kart of karts) {
      if (kart.finished) continue;
      const got = items.pickup(kart);
      if (got && kart.player) events |= EVENT_PICKUP;
    }

    // The player uses an item; rivals use theirs on a timer, usually after a straight.
    // Only a boost plays the boost sound — a shell or oil slick must not.
    if (useItem && state.player.item && !state.player.finished) {
      const wasBoost = state.player.item === ITEMS.BOOST;
      usePlayerItem(state.player);
      if (wasBoost) events |= EVENT_BOOST;
    }
    for (const kart of karts) {
      if (kart.player || !kart.item || kart.finished) continue;
      kart.useItemTimer -= dt;
      if (kart.useItemTimer <= 0) {
        usePlayerItem(kart);
        kart.useItemTimer = 2 + random() * 4;
      }
    }

    // Shells fly and spin the first kart they touch that is not their owner.
    for (const shell of items.shells) {
      if (!shell.active) continue;
      for (const kart of karts) {
        if (kart === shell.owner || kart.spin > 0 || kart.finished) continue;
        const dx = shell.x - kart.x;
        const dy = shell.y - kart.y;
        if (dx * dx + dy * dy < (KART.radius + 12) * (KART.radius + 12)) {
          kart.spin = KART.spinSeconds;
          kart.speed *= 0.25;
          shell.active = false;
          if (kart.player) events |= EVENT_SHELL_HIT;
          break;
        }
      }
    }
    // Oil slicks spin any kart that drives over one, then wash away — never the
    // kart that dropped it.
    for (const oil of items.oils) {
      if (!oil.active) continue;
      for (const kart of karts) {
        if (kart === oil.owner || kart.spin > 0 || kart.finished) continue;
        const dx = oil.x - kart.x;
        const dy = oil.y - kart.y;
        if (dx * dx + dy * dy < (KART.radius + 14) * (KART.radius + 14)) {
          kart.spin = KART.spinSeconds;
          kart.speed *= 0.3;
          oil.active = false;
          if (kart.player) events |= EVENT_OIL_HIT;
          break;
        }
      }
    }

    items.step(dt);
    rankKarts();
    if (state.lastLapFlash > 0) state.lastLapFlash -= dt;
    return events;
  }

  function usePlayerItem(kart) {
    if (kart.item === ITEMS.BOOST) items.useBoost(kart);
    else if (kart.item === ITEMS.SHELL) items.fireShell(kart);
    else if (kart.item === ITEMS.OIL) items.dropOil(kart);
  }

  return { state, reset, step, rankKarts };
}
