/* Each sustained sound runs on the audio clock. Driving changes its pitch and gain. */
(() => {
  'use strict';
  function holdGain(level, now) {
    if (level.cancelAndHoldAtTime) level.cancelAndHoldAtTime(now);
    else {
      const value = level.value;
      level.cancelScheduledValues(now);
      level.setValueAtTime(value, now);
    }
  }
  const itemCues = {
    pickup:  {sample:'pickItem', gain:.39, gap:.14},
    launch:  {sample:'throwFly', gain:.44, gap:.09},
    warning: {sample:'flyApproach', gain:.44, gap:.48},
    deploy:  {sample:'layPeel', gain:.53, gap:.08},
    shield:  {sample:'raiseShield', gain:.40, gap:.12},
    boost:   {sample:'itemBoost', gain:.40, gap:.16},
    block:   {sample:'blockItem', gain:.49, gap:.10},
    flyHit:  {sample:'flyHit', gain:.48, gap:.10},
    slip:    {sample:'slidePeel', gain:.45, gap:.10},
    pop:     {sample:'bubblePop', gain:.47, gap:.08},
    grip:    {sample:'catchGrip', gain:.30, gap:.12}
  };
  function cueFor(kind, item) {
    if (kind === 'hit') return item === 'fly' ? itemCues.flyHit : item === 'banana' ? itemCues.slip : null;
    if (kind === 'release') return item === 'fly' ? itemCues.pop : item === 'banana' ? itemCues.grip : null;
    return itemCues[kind];
  }
  class GameMusic {
    constructor(audio) {
      this.audio = audio;
      this.round = null;
      this.volume = .55;
    }
    select(track, loadScript) {
      const song = track.music[Math.floor(Math.random() * track.music.length)];
      this.selectSong(song, loadScript);
    }
    selectSong(song, loadScript) {
      this.end();
      this.round = {song, loadScript, buffer:null, pending:null, source:null, gain:null, offset:0, wanted:false, completed:false};
    }
    preload() {
      const round = this.round, ctx = this.audio.context;
      if (!round || !ctx || !this.volume || round.pending || round.buffer) return;
      round.pending = round.loadScript('assets/audio/music/' + round.song.id + '.js').then(tag => {
        if (this.round !== round) return;
        // Each script owns its payload, including under file://. Drop the
        // encoded string as soon as the decoder has its own bytes.
        const encoded = tag.kartMusic;
        delete tag.kartMusic;
        let bytes;
        if (Uint8Array.fromBase64) bytes = Uint8Array.fromBase64(encoded);
        else {
          const binary = atob(encoded);
          bytes = new Uint8Array(binary.length);
          for (let i=0; i<binary.length; i++) bytes[i] = binary.charCodeAt(i);
        }
        return ctx.decodeAudioData(bytes.buffer);
      }).then(buffer => {
        if (this.round !== round || !buffer) return;
        // Some original cuts end mid-wave. Match the two boundary samples
        // over 2 ms on either side without moving a beat or inserting silence.
        const edge = round.song.loop === false ? 0 : Math.min(Math.round(buffer.sampleRate * .002), Math.floor(buffer.length / 2));
        for (let ch=0; ch<buffer.numberOfChannels && edge>1; ch++) {
          const pcm = buffer.getChannelData(ch), last = pcm.length - 1;
          const difference = (pcm[last] - pcm[0]) * .5;
          for (let i=0; i<edge; i++) {
            const shift = difference * (.5 + .5 * Math.cos(Math.PI * i / (edge - 1)));
            pcm[i] += shift;
            pcm[last - i] -= shift;
          }
        }
        round.buffer = buffer;
        if (round.wanted) this.play();
      }).catch(error => {
        if (this.round === round) console.warn('背景音乐载入失败', round.song.id, error);
      }).finally(() => { round.pending = null; });
    }
    play() {
      const round = this.round, ctx = this.audio.context;
      if (!round || !ctx || round.completed) return;
      round.wanted = true;
      if (round.source || !this.volume) return;
      if (!round.buffer) { this.preload(); return; }
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      const now = ctx.currentTime;
      source.buffer = round.buffer;
      source.loop = round.song.loop !== false;
      source.connect(gain).connect(ctx.destination);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(this.volume * round.song.trim, now + .09);
      source.onended = () => {
        source.disconnect(); gain.disconnect();
        if (round.source === source) {
          round.source = round.gain = null;
          round.completed = true; round.wanted = false;
        }
      };
      source.start(now, round.offset);
      round.startedAt = now; round.source = source; round.gain = gain;
    }
    setVolume(value) {
      if (!Number.isFinite(value)) return;
      this.volume = Math.max(0, Math.min(1, value));
      const round = this.round;
      if (round?.source) {
        const now = this.audio.context.currentTime, level = round.gain.gain;
        holdGain(level, now);
        level.linearRampToValueAtTime(this.volume * round.song.trim, now + .045);
      } else if (round?.wanted) this.play();
    }
    pause() {
      const round = this.round;
      if (!round) return;
      round.wanted = false;
      if (!round.source) return;
      const now = this.audio.context.currentTime, level = round.gain.gain;
      const elapsed = round.offset + now - round.startedAt;
      const duration = round.buffer.duration;
      round.completed = !round.source.loop && elapsed >= duration;
      round.offset = round.source.loop ? elapsed % duration : Math.min(elapsed, duration);
      holdGain(level, now);
      level.linearRampToValueAtTime(0, now + .025);
      round.source.stop(now + .03);
      round.source = round.gain = null;
    }
    end() {
      this.pause();
      this.round = null;
    }
  }
  class KartAudio {
    constructor() {
      this.context = null;
      this.buffers = {};
      this.voices = new Set();
      this.itemVoices = new Set();
      this.lastItemCues = new Map();
      this.itemBus = null;
      this.motor = null;
      this.drift = null;
      this.music = new GameMusic(this);
    }
    ensureContext() {
      try {
        if (!this.context) {
          const AudioEngine = window.AudioContext || window.webkitAudioContext;
          this.context = new AudioEngine({latencyHint: 'interactive'});
        }
      } catch { /* Audio output can be unavailable in an embedded browser. */ }
      return this.context;
    }
    unlock() {
      if (!this.ensureContext()) return;
      try {
        if (!this.buffers.motor) {
          const bank = {...window.KartSamples, ...window.KartItemSamples};
          for (const [name, encoded] of Object.entries(bank)) {
            const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
            const samples = new DataView(bytes.buffer);
            const buffer = this.context.createBuffer(1, bytes.length / 2, 22050);
            const channel = buffer.getChannelData(0);
            for (let i = 0; i < channel.length; i++) channel[i] = samples.getInt16(i * 2, true) / 32768;
            this.buffers[name] = buffer;
          }
        }
        if (this.context.state !== 'running') this.context.resume().catch(() => {});
      } catch { /* The race can run with browser audio disabled. */ }
    }
    connect(source, output = this.context.destination, pan) {
      const gain = this.context.createGain();
      const panner = pan !== undefined && this.context.createStereoPanner ? this.context.createStereoPanner() : null;
      source.connect(gain);
      if (panner) {
        panner.pan.value = pan;
        gain.connect(panner).connect(output);
      } else gain.connect(output);
      const voice = {source, gain};
      this.voices.add(voice);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        panner?.disconnect();
        this.voices.delete(voice);
        this.itemVoices.delete(voice);
      };
      return voice;
    }
    fadeItemVoice(voice) {
      const now = this.context.currentTime;
      holdGain(voice.gain.gain, now);
      voice.gain.gain.linearRampToValueAtTime(0, now + .03);
      voice.source.stop(now + .033);
      this.itemVoices.delete(voice);
    }
    endItemBoost(car) {
      for (const voice of this.itemVoices) {
        if (voice.boostCar === car) this.fadeItemVoice(voice);
      }
    }
    itemCue(kind, item, {volume=1, pan=0, owner}={}) {
      const ctx = this.context, cue = cueFor(kind, item);
      if (!ctx || ctx.state !== 'running' || !cue || !this.buffers[cue.sample] || !(volume > .01)) return;
      const now = ctx.currentTime, strength = Math.min(volume, 1);
      const previous = this.lastItemCues.get(cue);
      if (previous && now - previous.time < cue.gap && strength <= previous.strength * 1.3) return;
      if (kind === 'boost' && owner) this.endItemBoost(owner);
      // Leave room for a nearby action when several rivals use items together.
      if (this.itemVoices.size >= 5) {
        let quietest;
        for (const active of this.itemVoices) {
          if (!quietest || active.strength < quietest.strength) quietest = active;
        }
        if (quietest.strength > strength) return;
        this.fadeItemVoice(quietest);
      }
      if (!this.itemBus) {
        const bus = ctx.createDynamicsCompressor();
        bus.threshold.value = -16; bus.knee.value = 8; bus.ratio.value = 3;
        bus.attack.value = .004; bus.release.value = .11;
        bus.connect(ctx.destination);
        this.itemBus = bus;
      }
      const source = ctx.createBufferSource();
      source.buffer = this.buffers[cue.sample];
      const voice = this.connect(source, this.itemBus, Math.max(-1, Math.min(1, pan)) || 0);
      if (kind === 'boost') voice.boostCar = owner;
      voice.strength = strength;
      voice.gain.gain.value = strength * cue.gain;
      this.itemVoices.add(voice);
      this.lastItemCues.set(cue, {time:now, strength});
      source.start(now);
    }
    sample(name, volume, loop = false, rate = 1, loopStart = 0) {
      if (!this.context || !this.buffers[name]) return null;
      const source = this.context.createBufferSource();
      source.buffer = this.buffers[name];
      source.loop = loop;
      source.loopStart = loopStart;
      source.playbackRate.value = rate;
      const voice = this.connect(source);
      voice.gain.gain.value = volume;
      source.start();
      return voice;
    }
    updateDrift(skidding, now) {
      const volume = .29;
      if (this.drift && now >= this.drift.releaseEnd) {
        this.drift.source.stop();
        this.drift = null;
      }
      if (!this.drift) {
        if (!skidding) return;
        // Play the recorded attack once, then loop only the sustained tire sound.
        this.drift = this.sample('drift', volume, true, 1, window.KartDriftLoopStart);
        if (this.drift) this.drift.releaseEnd = Infinity;
        return;
      }
      const level = this.drift.gain.gain;
      if (skidding && Number.isFinite(this.drift.releaseEnd)) {
        holdGain(level, now);
        level.linearRampToValueAtTime(volume, now + .035);
        this.drift.releaseEnd = Infinity;
      } else if (!skidding && this.drift.releaseEnd === Infinity) {
        // Brief gaps between slides keep the same voice and playback position.
        level.setValueAtTime(volume, now + .10);
        this.drift.releaseEnd = now + .23;
        level.linearRampToValueAtTime(0, this.drift.releaseEnd);
      }
    }
    raceSound(race) {
      if (!this.context || this.context.state !== 'running') return;
      const now = this.context.currentTime, speed = Math.abs(race.speed);
      const pitch = Math.min(1.5, .25 + speed * 3 / 256);
      this.motor ??= this.sample('motor', 0, true, pitch);
      if (this.motor && Math.abs(pitch - (this.motor.pitch ?? -1)) > .001) {
        this.motor.source.playbackRate.setTargetAtTime(pitch, now, .12);
        this.motor.gain.gain.setTargetAtTime(.32 * Math.min(1, pitch), now, .08);
        this.motor.pitch = pitch;
      }
      this.updateDrift(Boolean(race.drift), now);
    }
    beep(frequency, duration, volume) {
      if (!this.context || this.context.state !== 'running') return;
      const now = this.context.currentTime, source = this.context.createOscillator();
      source.frequency.value = frequency;
      const {gain} = this.connect(source);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(volume, now + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
      source.start(now);
      source.stop(now + duration);
    }
    stop() {
      this.music.pause();
      if (!this.context) return;
      const now = this.context.currentTime;
      for (const voice of this.voices) {
        const level = voice.gain.gain;
        holdGain(level, now);
        level.linearRampToValueAtTime(0, now + .025);
        voice.source.stop(now + .03);
      }
      this.motor = this.drift = null;
      this.itemVoices.clear();
      this.lastItemCues.clear();
    }
  }
  window.KartAudio = KartAudio;
})();
