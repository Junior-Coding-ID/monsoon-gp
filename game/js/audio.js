// Procedural WebAudio: engine hum, brake squeal, collision thud, countdown
// beeps, rain hiss. No audio files, no network. Silent until the first
// key/pointer gesture (browsers require it); screenshot mode never needs it.
export function makeAudio() {
  const audio = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineGain: null,
    noiseBuf: null,
    rainSrc: null,
    rainGain: null,
    muted: false,
    _unlocked: false,
  };

  function ensure() {
    if (audio._unlocked) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = audio.muted ? 0 : 0.5;
      audio.master.connect(audio.ctx.destination);
      // Engine: two detuned saws through a lowpass.
      audio.engineOsc = audio.ctx.createOscillator();
      audio.engineOsc.type = 'sawtooth';
      audio.engineOsc.frequency.value = 60;
      const osc2 = audio.ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.value = 91;
      audio.engineGain = audio.ctx.createGain();
      audio.engineGain.gain.value = 0;
      const lp = audio.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      audio.engineOsc.connect(lp);
      osc2.connect(lp);
      lp.connect(audio.engineGain);
      audio.engineGain.connect(audio.master);
      audio.engineOsc.start();
      osc2.start();
      audio._osc2 = osc2;
      // Rain: looped filtered noise.
      const len = audio.ctx.sampleRate * 2;
      audio.noiseBuf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = audio.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      audio.rainSrc = audio.ctx.createBufferSource();
      audio.rainSrc.buffer = audio.noiseBuf;
      audio.rainSrc.loop = true;
      const bp = audio.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3200;
      bp.Q.value = 0.6;
      audio.rainGain = audio.ctx.createGain();
      audio.rainGain.gain.value = 0.05;
      audio.rainSrc.connect(bp);
      bp.connect(audio.rainGain);
      audio.rainGain.connect(audio.master);
      audio.rainSrc.start();
      audio._unlocked = true;
      return true;
    } catch {
      return false;
    }
  }

  audio.unlock = function unlock() {
    if (ensure() && audio.ctx.state === 'suspended') audio.ctx.resume();
  };

  audio.engine = function engine(speed01, throttle) {
    if (!audio._unlocked || audio.muted) return;
    try {
      const f = 55 + speed01 * 165 + (throttle > 0 ? 12 : 0);
      audio.engineOsc.frequency.setTargetAtTime(f, audio.ctx.currentTime, 0.06);
      audio._osc2.frequency.setTargetAtTime(f * 1.494, audio.ctx.currentTime, 0.06);
      audio.engineGain.gain.setTargetAtTime(0.05 + speed01 * 0.06, audio.ctx.currentTime, 0.08);
    } catch { /* audio is decoration, never fatal */ }
  };

  audio.squeal = function squeal(on) {
    if (!audio._unlocked || audio.muted) return;
    try {
      if (!audio._squeal) {
        const o = audio.ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = 1180;
        const g = audio.ctx.createGain();
        g.gain.value = 0;
        o.connect(g);
        g.connect(audio.master);
        o.start();
        audio._squeal = { o, g };
      }
      audio._squeal.g.gain.setTargetAtTime(on ? 0.035 : 0, audio.ctx.currentTime, 0.05);
    } catch { /* ignore */ }
  };

  audio.thud = function thud() {
    if (!audio._unlocked || audio.muted) return;
    try {
      const o = audio.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(120, audio.ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(38, audio.ctx.currentTime + 0.16);
      const g = audio.ctx.createGain();
      g.gain.setValueAtTime(0.3, audio.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audio.ctx.currentTime + 0.2);
      o.connect(g);
      g.connect(audio.master);
      o.start();
      o.stop(audio.ctx.currentTime + 0.22);
    } catch { /* ignore */ }
  };

  audio.beep = function beep(final) {
    if (!audio._unlocked || audio.muted) return;
    try {
      const o = audio.ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = final ? 880 : 440;
      const g = audio.ctx.createGain();
      g.gain.setValueAtTime(0.12, audio.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audio.ctx.currentTime + (final ? 0.5 : 0.18));
      o.connect(g);
      g.connect(audio.master);
      o.start();
      o.stop(audio.ctx.currentTime + (final ? 0.55 : 0.2));
    } catch { /* ignore */ }
  };

  audio.setMuted = function setMuted(m) {
    audio.muted = m;
    if (audio.master) audio.master.gain.value = m ? 0 : 0.5;
  };

  return audio;
}
