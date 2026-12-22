// A kart: position, heading, speed and the arcade physics that move it — accelerate,
// steer, drift for a mini-turbo, spin out when hit, and slow down on the grass.
import { KART, TRACK } from './config.js';

export function createKart(driver, slot, skill) {
  return {
    name: driver.name,
    color: driver.color,
    player: !!driver.player,
    x: slot.x,
    y: slot.y,
    angle: slot.angle,
    speed: 0,
    skill,
    topSpeed: KART.topSpeed * skill,
    sample: 0,
    lap: 1,
    progress: 0,
    finished: false,
    finishTime: 0,
    bestLap: 0,
    lapStart: 0,
    item: null,
    boost: 0,
    spin: 0,
    drift: 0,
    driftCharge: 0,
    drifting: false,
    offTrack: false,
    place: 1,
    /** Next checkpoint gate the kart must pass; a lap only counts once all are passed. */
    nextGate: 0,
    useItemTimer: 0,
  };
}

/** Wrap an angle difference into (-PI, PI]. */
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * One fixed step of kart physics. `drive` is { throttle 0..1, brake, steer -1..1, drift }.
 * Returns nothing; the kart's fields move.
 */
export function stepKart(kart, drive, dt, track) {
  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.speed *= 1 - 2.2 * dt;
    kart.angle += 9 * dt;
    kart.x += Math.cos(kart.angle) * kart.speed * dt;
    kart.y += Math.sin(kart.angle) * kart.speed * dt;
    // A spin still moves the kart, so its track position stays current.
    const near = track.nearest(kart.x, kart.y, kart.sample);
    kart.sample = near.index;
    kart.offTrack = near.dist > TRACK.halfWidth + 12;
    return;
  }
  const top = kart.topSpeed * (kart.offTrack ? KART.offTrackFactor : 1) + (kart.boost > 0 ? KART.boostSpeed : 0);
  if (drive.throttle > 0) kart.speed += KART.accel * drive.throttle * dt;
  if (drive.brake) kart.speed -= KART.brake * dt;
  if (drive.throttle === 0 && !drive.brake) kart.speed -= 130 * dt;
  if (kart.speed < -KART.reverseMax) kart.speed = -KART.reverseMax;
  if (kart.speed > top) kart.speed = Math.max(top, kart.speed - 500 * dt);
  if (kart.speed < 0 && !drive.brake) kart.speed = Math.min(0, kart.speed + 200 * dt);

  // Steering bites harder the faster the kart goes, up to a point; drifting turns harder.
  const steerAuthority = Math.min(1, Math.abs(kart.speed) / 220);
  const steerRate = KART.steerRate * steerAuthority * (kart.drifting ? KART.driftSteer : 1);
  kart.angle += drive.steer * steerRate * dt * (kart.speed < 0 ? -1 : 1);

  // Drift: holding drift while steering at speed charges a mini-turbo; releasing it fires.
  const wantDrift = drive.drift && Math.abs(drive.steer) > 0.25 && kart.speed > 240;
  if (wantDrift) {
    kart.drifting = true;
    kart.driftCharge = Math.min(1, kart.driftCharge + KART.driftChargeRate * dt);
  } else if (kart.drifting) {
    kart.drifting = false;
    if (kart.driftCharge >= KART.driftMinCharge) kart.boost = Math.max(kart.boost, KART.boostSeconds * kart.driftCharge);
    kart.driftCharge = 0;
  }
  if (kart.boost > 0) kart.boost -= dt;

  kart.x += Math.cos(kart.angle) * kart.speed * dt;
  kart.y += Math.sin(kart.angle) * kart.speed * dt;

  const near = track.nearest(kart.x, kart.y, kart.sample);
  kart.sample = near.index;
  kart.offTrack = near.dist > TRACK.halfWidth + 12;
}

/** Push two overlapping karts apart so they cannot drive through each other. */
export function separateKarts(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = KART.radius * 2;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const swap = a.speed;
  a.speed = a.speed * 0.92 + b.speed * 0.08;
  b.speed = b.speed * 0.92 + swap * 0.08;
}

/** AI steering: aim at a point ahead on the centreline, brake for sharp corners, and pull
 * back toward the centreline when pushed wide — the lookahead is short on purpose, so the
 * chord to the target never cuts across a corner. */
export function aiDrive(kart, track, dt) {
  const near = track.samples[kart.sample];
  // Signed offset from the centreline: positive is one side, negative the other.
  const nx = Math.cos(near.angle + Math.PI / 2);
  const ny = Math.sin(near.angle + Math.PI / 2);
  const lateral = (kart.x - near.x) * nx + (kart.y - near.y) * ny;
  // Off the asphalt, aim at the nearest point on the line to get back on it.
  const look = kart.offTrack ? 4 : Math.floor(10 + kart.speed * 0.035);
  const target = track.samples[(kart.sample + look) % track.count];
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = angleDiff(want, kart.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4 - lateral * 0.004));
  const sharp = Math.abs(diff) > 0.85;
  return {
    throttle: sharp && kart.speed > 300 ? 0.25 : kart.offTrack ? 0.7 : 1,
    brake: sharp && kart.speed > 380,
    steer,
    drift: Math.abs(diff) > 0.5 && kart.speed > 220 && !kart.offTrack,
  };
}
