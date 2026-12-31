(() => {
  const H = (window.Hatsuhino = window.Hatsuhino || {});

  // Music: "Haru no Umi" (Michio Miyagi, 1929 / Public Domain)
  // Score reference: https://github.com/uniskie/msx_music_data/blob/master/ndp/ndp-haru-no-umi.mml
  class HaruNoUmiSynth {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.enabled = true;
      this.playing = false;
      this.timer = null;
      this.step = 0;

      this.m2f = m => 440 * Math.pow(2, (m - 69) / 12);

      const KOTO_A = [52, [59, 62, 64, 69, 71, 69], 64];
      const KOTO_B = [52, [59, 62, 64, 69, 71, 74], 76];
      const KOTO_C = [52, [59, 62, 71, 74, 71, 69], 76];
      const KOTO_D = [52, [59, 62, 76, 71, 69, 65], 64];
      const KOTO_E = [52, [59, 62, 64, 65, 69, 71], 76];

      this.kotoBars = [
        KOTO_A, KOTO_B, KOTO_A, KOTO_B, KOTO_C,
        KOTO_D, KOTO_E, KOTO_D, KOTO_A, KOTO_B
      ];

      this.melodyMap = {
        32: [[74, 0.5, 0], [76, 7.5, 0.5]],
        40: [[79, 3, 0]],
        43: [[76, 0.5, 0], [74, 0.5, 0.5]],
        44: [[71, 2, 0]],
        46: [[69, 2, 0]],
        48: [[71, 14, 0]],
        64: [[64, 12, 0]],
        76: [[62, 1, 0]],
        77: [[64, 1, 0]],
        78: [[67, 1, 0]],
        79: [[69, 1, 0]],
        80: [[71, 7, 0]],
        87: [[69, 1, 0]],
        88: [[71, 12, 0]],
        100: [[76, 2, 0]],
        102: [[74, 0.67, 0], [76, 0.67, 0.67], [74, 0.66, 1.34]],
        104: [[71, 7, 0]],
        111: [[69, 1, 0]],
        112: [[71, 10, 0]],
        124: [[64, 2, 0]],
        126: [[76, 14, 0]],
        140: [[79, 2, 0]],
        142: [[76, 1, 0]],
        143: [[74, 1, 0]],
        144: [[76, 14, 0]]
      };
      this.melodyLength = 160;
      this.stepMs = 275;
    }

    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.22;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume();
      }
    }

    playKoto(midi, time, isAccent = false) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(this.m2f(midi), time);

      const peak = isAccent ? 0.28 : 0.19;
      const decay = isAccent ? 0.9 : 0.42;
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(time);
      osc.stop(time + decay + 0.03);
    }

    playShakuhachi(midi, durSec, time) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = "square";
      const freq = this.m2f(midi);
      const attack = Math.min(0.08, durSec * 0.25);
      osc.frequency.setValueAtTime(freq * (durSec > 0.3 ? 0.975 : 1.0), time);
      osc.frequency.linearRampToValueAtTime(freq, time + attack);

      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 5.0;
      lfoGain.gain.value = durSec > 0.35 ? freq * 0.011 : 0;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      filter.type = "lowpass";
      filter.frequency.value = 1250;

      const releaseStart = Math.max(attack + 0.01, durSec - Math.min(0.12, durSec * 0.3));
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.24, time + attack);
      gain.gain.setValueAtTime(0.21, time + releaseStart);
      gain.gain.exponentialRampToValueAtTime(0.001, time + durSec);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);

      osc.start(time);
      lfo.start(time);
      osc.stop(time + durSec + 0.05);
      lfo.stop(time + durSec + 0.05);
    }

    playSunPopSE(count) {
      if (!this.ctx || !this.enabled) return;
      if (this.ctx.state === "suspended") this.ctx.resume();
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "square";
      const base = 330 + Math.min(count, 20) * 35;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 2.2, now + 0.18);

      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    tick() {
      if (!this.playing) return;
      const now = this.ctx.currentTime + 0.03;
      const pos = this.step % this.melodyLength;
      const barIdx = Math.floor(pos / 16);
      const barPos = pos % 16;
      const stepSec = this.stepMs / 1000;

      const [leadMidi, runNotes, landMidi] = this.kotoBars[barIdx];
      if (barPos === 0) {
        this.playKoto(leadMidi, now, true);
        runNotes.forEach((midi, idx) => {
          const offsetSec = (3.5 + idx * 0.75) * stepSec;
          this.playKoto(midi, now + offsetSec, false);
        });
      } else if (barPos === 8) {
        this.playKoto(landMidi, now, true);
        this.playKoto(52, now, false);
      }

      const notes = this.melodyMap[pos];
      if (notes) {
        for (const [midi, durSteps, offsetSteps] of notes) {
          const startAt = now + offsetSteps * stepSec;
          const durSec = durSteps * stepSec;
          this.playShakuhachi(midi, durSec, startAt);
        }
      }

      this.step++;
    }

    startPlaying() {
      this.init();
      if (this.playing) return;
      this.playing = true;
      if (this.ctx.state === "suspended") {
        this.ctx.resume().then(() => {
          if (this.playing) this.tick();
        });
      } else {
        this.tick();
      }
      this.timer = setInterval(() => this.tick(), this.stepMs);
    }

    stopPlaying() {
      this.playing = false;
      this.step = 0;
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    }

    setEnabled(on) {
      this.enabled = on;
      if (on) {
        this.init();
      } else {
        this.stopPlaying();
      }
    }
  }

  H.HaruNoUmiSynth = HaruNoUmiSynth;
})();
