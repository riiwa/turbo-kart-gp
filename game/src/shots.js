// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh race for a fixed time, steered by an autopilot that drives the
// player's kart along the racing line, drifts the corners and fires its items, so the
// frame is what a real race looks like and the same seed always gives the same frame.
import { STEP, RACE } from './config.js';
import { aiDrive } from './kart.js';
import { EVENT_FINISH } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** The autopilot is the AI driver, plus item use on straights. `pace` scales the
 * throttle: the play scene paces the player so the pack stays in the frame. */
function autopilot(world, dt, pace = 1) {
  const player = world.state.player;
  const drive = aiDrive(player, world.state.track, dt);
  drive.throttle *= pace;
  let useItem = false;
  if (player.item && player.boost <= 0 && Math.abs(drive.steer) < 0.3) useItem = true;
  return { drive, useItem };
}

/** Run the race forward for `seconds` of game time, or until the player finishes. */
function simulate(world, seconds, pace = 1) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const { drive, useItem } = autopilot(world, STEP, pace);
    const events = world.step(STEP, drive, useItem);
    if (events & EVENT_FINISH) break;
  }
}

/**
 * Set the world to the named scene (start, play or end; any other name is start) and
 * return the screen to draw over it and the best race time to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // The grid, lined up behind the line, under the title screen.
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Mid-race: lap 2, paced so a rival rides right beside the player and an item
    // box sits just ahead on the track.
    simulate(world, 40, 0.7);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // The finish: the autopilot races all 3 laps to the line, results screen on top.
  simulate(world, 600);
  return { screen: SCREEN_OVER, best: world.state.player.finishTime };
}
