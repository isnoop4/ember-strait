// Sound, all synthesised: the engine note that follows the revs, wind that rises with airspeed, the
// stall horn, and short effects for rings, drops, touchdowns and crashes.

export function createAudio() {
  let context = null;
  let master = null;
  let engine = null;
  let wind = null;
  let horn = null;
  let muted = false;

  function noiseBuffer(seconds) {
    const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = seed / 2147483648 - 1;
    }
    return buffer;
  }

  // Must be called from a key press or tap: browsers keep audio silent until then.
  function start() {
    if (context) return context.resume();
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    context = new Ctor();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(context.destination);

    // Engine: two detuned saws through a low-pass, chopped by the firing rhythm.
    const engineGain = context.createGain();
    engineGain.gain.value = 0;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    const a = context.createOscillator();
    const b = context.createOscillator();
    a.type = 'sawtooth';
    b.type = 'square';
    a.connect(filter);
    b.connect(filter);
    filter.connect(engineGain).connect(master);
    a.start();
    b.start();
    engine = { a, b, filter, gain: engineGain };

    const source = context.createBufferSource();
    source.buffer = noiseBuffer(2);
    source.loop = true;
    const windFilter = context.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 500;
    windFilter.Q.value = 0.6;
    const windGain = context.createGain();
    windGain.gain.value = 0;
    source.connect(windFilter).connect(windGain).connect(master);
    source.start();
    wind = { filter: windFilter, gain: windGain };

    const hornOsc = context.createOscillator();
    hornOsc.type = 'square';
    hornOsc.frequency.value = 780;
    const hornGain = context.createGain();
    hornGain.gain.value = 0;
    hornOsc.connect(hornGain).connect(master);
    hornOsc.start();
    horn = hornGain;
  }

  function tone(frequency, seconds, type = 'sine', level = 0.25, slideTo = frequency, delay = 0) {
    if (!context) return;
    const t = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 20), t + seconds);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + seconds);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + seconds + 0.05);
  }

  function burst(seconds, frequency, level) {
    if (!context) return;
    const t = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer(seconds);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(frequency, t);
    filter.frequency.exponentialRampToValueAtTime(60, t + seconds);
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    source.connect(filter).connect(gain).connect(master);
    source.start(t);
  }

  return {
    start,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    // Called every frame in flight; flying = false fades the continuous sounds out.
    update(aircraft, flying) {
      if (!context) return;
      const t = context.currentTime;
      const rpm = flying ? aircraft.rpm : 0;
      const base = 38 + rpm * 74;
      engine.a.frequency.setTargetAtTime(base, t, 0.08);
      engine.b.frequency.setTargetAtTime(base * 0.5 + 1.5, t, 0.08);
      engine.filter.frequency.setTargetAtTime(260 + rpm * 900, t, 0.1);
      engine.gain.gain.setTargetAtTime(flying ? 0.1 + rpm * 0.16 : 0, t, 0.15);
      const speed = flying ? aircraft.speed : 0;
      wind.gain.gain.setTargetAtTime(Math.min(speed / 70, 1.2) * 0.22, t, 0.2);
      wind.filter.frequency.setTargetAtTime(300 + speed * 14, t, 0.2);
      const warn = flying && aircraft.stalled && !aircraft.onGround && Math.floor(t * 7) % 2 === 0;
      horn.gain.setTargetAtTime(warn ? 0.09 : 0, t, 0.01);
    },
    ring(clean) {
      if (clean) {
        tone(660, 0.18, 'triangle', 0.3);
        tone(990, 0.3, 'triangle', 0.3, 990, 0.09);
      } else {
        tone(220, 0.3, 'sawtooth', 0.25, 110);
        burst(0.25, 1800, 0.3);
      }
    },
    drop() {
      tone(520, 0.35, 'sine', 0.2, 180);
    },
    delivered() {
      for (const [k, f] of [523, 659, 784].entries()) tone(f, 0.25, 'triangle', 0.25, f, k * 0.08);
    },
    touchdown(sinkFpm) {
      burst(0.3, 500 + sinkFpm, Math.min(0.2 + sinkFpm / 1200, 0.7));
      tone(1900, 0.14, 'sawtooth', 0.08, 900);
    },
    crash() {
      burst(1.4, 2600, 0.9);
      tone(90, 1.1, 'sawtooth', 0.5, 30);
    },
    click() {
      tone(880, 0.06, 'square', 0.08);
    },
    fanfare() {
      for (const [k, f] of [392, 523, 659, 784, 1047].entries()) tone(f, 0.4, 'triangle', 0.25, f, k * 0.11);
    },
  };
}
