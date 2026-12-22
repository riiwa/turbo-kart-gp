// Sound, synthesized live with WebAudio — no audio files, nothing to download. An engine
// hum that follows the player's speed, and short blips for pickups, hits and the countdown.
export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();
      return true;
    } catch {
      return false;
    }
  }

  function blip(freq, seconds, type, volume, slideTo) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  return {
    /** Call from a user gesture once; browsers block audio before that. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    engine(speed, top) {
      if (!ensure() || muted || !engineGain) return;
      const ratio = Math.max(0, Math.min(1, speed / top));
      engine.frequency.value = 55 + ratio * 165;
      engineGain.gain.value = 0.028 + ratio * 0.03;
    },
    engineOff() {
      if (engineGain) engineGain.gain.value = 0;
    },
    pickup() {
      blip(660, 0.12, 'sine', 0.16, 990);
    },
    boost() {
      blip(220, 0.35, 'sawtooth', 0.12, 880);
    },
    shell() {
      blip(900, 0.18, 'square', 0.08, 300);
    },
    hit() {
      blip(160, 0.3, 'square', 0.18, 60);
    },
    lap() {
      blip(523, 0.12, 'sine', 0.16);
      setTimeout(() => blip(784, 0.18, 'sine', 0.16), 110);
    },
    count(final) {
      blip(final ? 880 : 440, final ? 0.4 : 0.15, 'sine', 0.2);
    },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.25, 'sine', 0.16), i * 130));
    },
    toggleMute() {
      muted = !muted;
      if (muted) this.engineOff();
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
