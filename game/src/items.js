// Items: the floating boxes karts drive through, and what they hand out — a boost, a
// shell that spins the kart it hits exactly once, or an oil slick dropped behind.
import { ITEMS, ITEM_WEIGHTS, ITEM_RESPAWN, KART } from './config.js';

export function createItems(track, random) {
  const boxes = track.itemBoxes.map((sample) => {
    const s = track.samples[sample];
    return { sample, x: s.x, y: s.y, active: true, timer: 0 };
  });
  const shells = [];
  const oils = [];
  for (let i = 0; i < 8; i += 1) shells.push({ active: false, x: 0, y: 0, angle: 0, life: 0, owner: null });
  for (let i = 0; i < 8; i += 1) oils.push({ active: false, x: 0, y: 0, owner: null });

  function rollItem() {
    const roll = random();
    let acc = 0;
    for (const [item, weight] of ITEM_WEIGHTS) {
      acc += weight;
      if (roll <= acc) return item;
    }
    return ITEMS.BOOST;
  }

  return {
    boxes,
    shells,
    oils,
    rollItem,
    /** Respawn timers tick down; a spent box comes back after ITEM_RESPAWN seconds. */
    step(dt) {
      for (const box of boxes) {
        if (!box.active) {
          box.timer -= dt;
          if (box.timer <= 0) box.active = true;
        }
      }
      for (const shell of shells) {
        if (!shell.active) continue;
        shell.life -= dt;
        if (shell.life <= 0) {
          shell.active = false;
          continue;
        }
        shell.x += Math.cos(shell.angle) * KART.shellSpeed * dt;
        shell.y += Math.sin(shell.angle) * KART.shellSpeed * dt;
        // A shell that leaves the asphalt fizzles: it cannot cross the infield and
        // spin a kart on another straight.
        if (!track.onTrack(shell.x, shell.y, 0)) shell.active = false;
      }
    },
    /** A kart on a live box takes an item; returns the item or null. */
    pickup(kart) {
      for (const box of boxes) {
        if (!box.active || kart.item) continue;
        const dx = box.x - kart.x;
        const dy = box.y - kart.y;
        if (dx * dx + dy * dy < 34 * 34) {
          box.active = false;
          box.timer = ITEM_RESPAWN;
          kart.item = rollItem();
          return kart.item;
        }
      }
      return null;
    },
    fireShell(kart) {
      const shell = shells.find((s) => !s.active);
      if (!shell) return false;
      shell.active = true;
      shell.owner = kart;
      shell.angle = kart.angle;
      shell.x = kart.x + Math.cos(kart.angle) * 30;
      shell.y = kart.y + Math.sin(kart.angle) * 30;
      shell.life = KART.shellLife;
      kart.item = null;
      return true;
    },
    dropOil(kart) {
      const oil = oils.find((o) => !o.active);
      if (!oil) return false;
      oil.active = true;
      oil.owner = kart;
      oil.x = kart.x - Math.cos(kart.angle) * 30;
      oil.y = kart.y - Math.sin(kart.angle) * 30;
      kart.item = null;
      return true;
    },
    useBoost(kart) {
      kart.boost = Math.max(kart.boost, KART.boostSeconds);
      kart.item = null;
    },
  };
}
