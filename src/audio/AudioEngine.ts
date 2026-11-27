import { KALIMBA_TINES } from '../constants/kalimbaData';

/**
 * Physical-modeled Kalimba Audio Engine built on pure Web Audio API.
 * Features:
 * - Zero external sample fetches & ultra-low interactive latency
 * - True polyphony for simultaneous chords & fast arpeggios
 * - Crystalline metal tine synthesis (fundamental + characteristic ~2.98x & 6.1x bell partials)
 * - Mahogany hollow soundbox resonance & subtle thumb-pluck transient
 * - Smooth procedural stereo hall/room Convolution Reverb + master soft limiter
 */
class KalimbaAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.85;
  private muted = false;

  public ensureInitialized(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });

      // Master compressor prevents clipping when plucking 3-4 note chords
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.22;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 0.78;

      this.wetGain = this.ctx.createGain();
      this.wetGain.gain.value = 0.34;

      this.convolver = this.ctx.createConvolver();
      this.convolver.buffer = this.createWarmReverbImpulse(this.ctx, 2.2, 2.8);

      this.dryGain.connect(this.compressor);
      this.convolver.connect(this.wetGain);
      this.wetGain.connect(this.compressor);

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createPluckNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Ignore until next user gesture
      });
    }

    return this.ctx;
  }

  /**
   * Generates a lush, warm stereo impulse response with natural high-frequency air absorption
   */
  private createWarmReverbImpulse(
    ctx: AudioContext,
    durationSeconds: number,
    decayRate: number
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSeconds);
    const impulse = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Exponential decay with slight early-reflection bloom
        const envelope = Math.pow(1 - t, decayRate) * (i < sampleRate * 0.018 ? i / (sampleRate * 0.018) : 1);
        const white = Math.random() * 2 - 1;
        // One-pole lowpass filter progressively damps highs over tail
        const damp = 0.35 + 0.45 * t;
        prev = prev * damp + white * (1 - damp);
        data[i] = prev * envelope * 0.85;
      }
    }

    return impulse;
  }

  /**
   * Short noise burst buffer for authentic thumbnail-on-steel pluck click
   */
  private createPluckNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.04);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, 3);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    return buffer;
  }

  public setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.015
      );
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.015
      );
    }
  }

  /**
   * Pluck a Kalimba tine by index (0..16)
   */
  public pluckTine(tineIndex: number, velocity = 0.9): void {
    const tine = KALIMBA_TINES[tineIndex];
    if (!tine) return;
    this.playFrequency(tine.frequency, tine.index, velocity);
  }

  /**
   * Pluck multiple tines simultaneously (chord) with subtle natural human micro-strum (4ms)
   */
  public pluckChord(tineIndices: number[], velocity = 0.85): void {
    const count = tineIndices.length;
    if (count === 0) return;
    // Scale per-voice velocity gently when playing 3+ note chords so tone stays crystal clear
    const scaledVel = velocity * (count > 1 ? 1 / Math.pow(count, 0.22) : 1);
    tineIndices.forEach((idx, i) => {
      const tine = KALIMBA_TINES[idx];
      if (!tine) return;
      this.playFrequency(tine.frequency, tine.index, scaledVel, i * 0.005);
    });
  }

  /**
   * Subtle soft wooden tick for the 3 - 2 - 1 countdown
   */
  public playCountdownTick(isFinal = false): void {
    const ctx = this.ensureInitialized();
    if (!ctx || !this.dryGain || this.muted) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    const baseFreq = isFinal ? 783.99 : 523.25;
    osc.frequency.setValueAtTime(baseFreq * 1.02, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.04);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.dryGain);
    if (this.convolver) {
      gain.connect(this.convolver);
    }

    osc.start(now);
    osc.stop(now + 0.18);
  }

  private playFrequency(
    freq: number,
    tineIndex: number,
    velocity = 0.9,
    delayOffset = 0
  ): void {
    const ctx = this.ensureInitialized();
    if (!ctx || !this.dryGain || !this.convolver) return;

    const now = ctx.currentTime + delayOffset;

    // Higher tines decay slightly faster than long center tines, matching physical steel tines
    const sustainDuration = Math.max(1.35, 3.1 - (freq - 260) / 780);

    // Subtle stereo pan matching physical tine position (-0.38 left to +0.38 right)
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(((tineIndex - 8) / 8) * 0.36, now);

    // Warm lowpass body filter so high tines stay sweet, never harsh
    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.setValueAtTime(Math.min(11000, freq * 7.5 + 1800), now);
    toneFilter.frequency.exponentialRampToValueAtTime(
      Math.max(1200, freq * 2.4),
      now + sustainDuration * 0.75
    );

    const voiceOut = ctx.createGain();
    voiceOut.gain.setValueAtTime(velocity * 0.42, now);

    toneFilter.connect(panner);
    panner.connect(voiceOut);
    voiceOut.connect(this.dryGain);
    voiceOut.connect(this.convolver);

    // 1. Fundamental Oscillator (Sine with slight micro-pitch release bend)
    const fundOsc = ctx.createOscillator();
    const fundGain = ctx.createGain();
    fundOsc.type = 'sine';
    fundOsc.frequency.setValueAtTime(freq * 1.0045, now);
    fundOsc.frequency.exponentialRampToValueAtTime(freq, now + 0.016);

    fundGain.gain.setValueAtTime(0.0001, now);
    fundGain.gain.linearRampToValueAtTime(0.85, now + 0.004);
    fundGain.gain.exponentialRampToValueAtTime(0.32, now + 0.24);
    fundGain.gain.exponentialRampToValueAtTime(0.0001, now + sustainDuration);

    fundOsc.connect(fundGain);
    fundGain.connect(toneFilter);

    // 2. Warm 2nd Harmonic (Wood hollow soundbox fullness)
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(freq * 2, now);

    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.18, now + 0.005);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + sustainDuration * 0.42);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(toneFilter);

    // 3. Characteristic Kalimba Steel Over-tone (~2.98x slightly inharmonic bell partial)
    const tineBellOsc = ctx.createOscillator();
    const tineBellGain = ctx.createGain();
    tineBellOsc.type = 'sine';
    tineBellOsc.frequency.setValueAtTime(freq * 2.985, now);

    const bellPeak = freq > 800 ? 0.12 : 0.22;
    tineBellGain.gain.setValueAtTime(0.0001, now);
    tineBellGain.gain.linearRampToValueAtTime(bellPeak, now + 0.0025);
    tineBellGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    tineBellOsc.connect(tineBellGain);
    tineBellGain.connect(toneFilter);

    // 4. Crisp High Metallic Sparkle (~6.12x ultra-short attack chime, muted on highest tines)
    let sparkleOsc: OscillatorNode | null = null;
    if (freq * 6.12 < ctx.sampleRate * 0.42) {
      sparkleOsc = ctx.createOscillator();
      const sparkleGain = ctx.createGain();
      sparkleOsc.type = 'sine';
      sparkleOsc.frequency.setValueAtTime(freq * 6.12, now);

      sparkleGain.gain.setValueAtTime(0.0001, now);
      sparkleGain.gain.linearRampToValueAtTime(0.055, now + 0.002);
      sparkleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

      sparkleOsc.connect(sparkleGain);
      sparkleGain.connect(toneFilter);
      sparkleOsc.start(now);
      sparkleOsc.stop(now + 0.08);
    }

    // 5. Thumbnail Pluck Transient + Hollow Soundboard Knock (~290Hz)
    if (this.noiseBuffer) {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.noiseBuffer;

      const knockFilter = ctx.createBiquadFilter();
      knockFilter.type = 'bandpass';
      knockFilter.frequency.setValueAtTime(Math.min(3200, Math.max(380, freq * 1.6)), now);
      knockFilter.Q.setValueAtTime(2.4, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.14, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

      noiseSrc.connect(knockFilter);
      knockFilter.connect(noiseGain);
      noiseGain.connect(toneFilter);
      noiseSrc.start(now);
    }

    const stopAt = now + sustainDuration + 0.05;
    fundOsc.start(now);
    bodyOsc.start(now);
    tineBellOsc.start(now);

    fundOsc.stop(stopAt);
    bodyOsc.stop(stopAt);
    tineBellOsc.stop(now + 0.26);

    // Clean up disconnected audio graph nodes after decay
    fundOsc.onended = () => {
      voiceOut.disconnect();
      panner.disconnect();
      toneFilter.disconnect();
    };
  }
}

export const audioEngine = new KalimbaAudioEngine();
