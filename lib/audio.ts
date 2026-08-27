"use client";

class AudioDirector {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private rain: AudioBufferSourceNode | null = null;
  private volume = 0.42;
  private muted = false;

  private ensure(): AudioContext | null {
    if (typeof window === "undefined") return null;
    this.context ??= new AudioContext();
    if (!this.master) {
      this.master = this.context.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === "suspended") void this.context.resume();
    return this.context;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.ensure();
    this.master?.gain.setTargetAtTime(muted ? 0 : this.volume, this.context!.currentTime, 0.04);
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (!this.muted) this.master?.gain.setTargetAtTime(this.volume, this.context!.currentTime, 0.04);
  }

  startRain(): void {
    const context = this.ensure();
    if (!context || this.rain) return;
    const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.985 + white * 0.015;
      data[i] = last * 0.75 + white * 0.035;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1800;
    const gain = context.createGain();
    gain.gain.value = 0.22;
    source.connect(filter).connect(gain).connect(this.master!);
    source.start();
    this.rain = source;
  }

  private tone(frequency: number, duration: number, gainValue: number, type: OscillatorType = "sine", delay = 0): void {
    const context = this.ensure();
    if (!context || !this.master) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    const start = context.currentTime + delay;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }

  bell(): void {
    this.tone(110, 3.8, 0.55);
    this.tone(221, 3.1, 0.28, "sine", 0.015);
    this.tone(329, 2.2, 0.16, "sine", 0.03);
    this.tone(443, 1.7, 0.08, "triangle", 0.02);
  }

  clue(): void {
    this.tone(392, 0.75, 0.12);
    this.tone(587, 0.9, 0.08, "sine", 0.12);
  }

  success(): void {
    [262, 330, 392, 523].forEach((frequency, index) => this.tone(frequency, 1.1, 0.1, "sine", index * 0.11));
  }

  failure(): void {
    this.tone(146, 0.65, 0.14, "sawtooth");
    this.tone(117, 0.8, 0.1, "triangle", 0.08);
  }
}

export const audioDirector = new AudioDirector();
