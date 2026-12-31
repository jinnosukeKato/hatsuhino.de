(() => {
  // ============================================================
  // 1. World Cities Preset
  // ============================================================
  const CITIES = [
    { id: "kiritimati", name: "Kiritimati", short: "KIRITIMATI", lat: 1.8721, lon: -157.4278, tz: "Pacific/Kiritimati", utcOffset: 14 },
    { id: "auckland", name: "Auckland", short: "AUCKLAND", lat: -36.8485, lon: 174.7633, tz: "Pacific/Auckland", utcOffset: 13 },
    { id: "sydney", name: "Sydney", short: "SYDNEY", lat: -33.8688, lon: 151.2093, tz: "Australia/Sydney", utcOffset: 11 },
    { id: "tokyo", name: "Tokyo", short: "TOKYO", lat: 35.6762, lon: 139.6503, tz: "Asia/Tokyo", utcOffset: 9 },
    { id: "seoul", name: "Seoul", short: "SEOUL", lat: 37.5665, lon: 126.9780, tz: "Asia/Seoul", utcOffset: 9 },
    { id: "bangkok", name: "Bangkok", short: "BANGKOK", lat: 13.7563, lon: 100.5018, tz: "Asia/Bangkok", utcOffset: 7 },
    { id: "delhi", name: "Delhi", short: "DELHI", lat: 28.6139, lon: 77.2090, tz: "Asia/Kolkata", utcOffset: 5.5 },
    { id: "dubai", name: "Dubai", short: "DUBAI", lat: 25.2048, lon: 55.2708, tz: "Asia/Dubai", utcOffset: 4 },
    { id: "cairo", name: "Cairo", short: "CAIRO", lat: 30.0444, lon: 31.2357, tz: "Africa/Cairo", utcOffset: 2 },
    { id: "paris", name: "Paris", short: "PARIS", lat: 48.8566, lon: 2.3522, tz: "Europe/Paris", utcOffset: 1 },
    { id: "london", name: "London", short: "LONDON", lat: 51.5074, lon: -0.1278, tz: "Europe/London", utcOffset: 0 },
    { id: "saopaulo", name: "Sao Paulo", short: "SAO PAULO", lat: -23.5505, lon: -46.6333, tz: "America/Sao_Paulo", utcOffset: -3 },
    { id: "ny", name: "New York", short: "NEW YORK", lat: 40.7128, lon: -74.0060, tz: "America/New_York", utcOffset: -5 },
    { id: "la", name: "Los Angeles", short: "LOS ANGELES", lat: 34.0522, lon: -118.2437, tz: "America/Los_Angeles", utcOffset: -8 },
    { id: "honolulu", name: "Honolulu", short: "HONOLULU", lat: 21.3069, lon: -157.8583, tz: "Pacific/Honolulu", utcOffset: -10 }
  ];

  // ============================================================
  // 2. Solar Position Calculation (Pure JS, NOAA approx)
  // ============================================================
  const RAD = Math.PI / 180;
  const DEG = 180 / Math.PI;

  function getSolarElevation(date, lat, lon) {
    const jd = date.getTime() / 86400000 + 2440587.5;
    const n = jd - 2451545.0;
    const L = (280.460 + 0.9856474 * n) % 360;
    const g = ((357.528 + 0.9856003 * n) % 360) * RAD;
    const lambda = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD;
    const eps = (23.439 - 0.0000004 * n) * RAD;

    const sinDec = Math.sin(eps) * Math.sin(lambda);
    const dec = Math.asin(sinDec);

    const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
    const gmst = (280.46061837 + 360.98564736629 * n) % 360;
    const lmst = (gmst + lon) * RAD;
    const ha = lmst - ra;

    const latRad = lat * RAD;
    const sinAlt = Math.sin(latRad) * Math.sin(dec) + Math.cos(latRad) * Math.cos(dec) * Math.cos(ha);
    return Math.asin(Math.max(-1, Math.min(1, sinAlt))) * DEG;
  }

  function computeFirstSunrise2027(city) {
    const baseUtc = Date.UTC(2027, 0, 1, 0, 0, 0) - city.utcOffset * 3600000;
    const step = 10 * 60 * 1000;
    const targetAlt = -0.833;

    let prevT = baseUtc;
    let prevAlt = getSolarElevation(new Date(prevT), city.lat, city.lon);

    for (let i = 1; i <= 144; i++) {
      const t = baseUtc + i * step;
      const alt = getSolarElevation(new Date(t), city.lat, city.lon);
      if (prevAlt < targetAlt && alt >= targetAlt) {
        let lo = prevT, hi = t;
        for (let b = 0; b < 20; b++) {
          const mid = (lo + hi) / 2;
          if (getSolarElevation(new Date(mid), city.lat, city.lon) < targetAlt) {
            lo = mid;
          } else {
            hi = mid;
          }
        }
        return (lo + hi) / 2;
      }
      prevT = t;
      prevAlt = alt;
    }
    return baseUtc + 6.5 * 3600000;
  }

  CITIES.forEach(c => {
    c.sunrise2027 = computeFirstSunrise2027(c);
  });

  // ============================================================
  // 3. Cheap 8-bit "Haru no Umi" (春の海) Synthesizer (Web Audio)
  // ============================================================
  class HaruNoUmiSynth {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.enabled = true;
      this.playing = false;
      this.userMuted = false;
      this.timer = null;
      this.step = 0;

      this.m2f = m => 440 * Math.pow(2, (m - 69) / 12);

      // Music: "Haru no Umi" (Michio Miyagi, 1929 / Public Domain)
      // Score reference: https://github.com/uniskie/msx_music_data/blob/master/ndp/ndp-haru-no-umi.mml
      // Opening 10 bars in 16th-note grid (BPM ~64, 1 bar = 16 steps)
      // Koto motif per bar: [leadNote, 6-note run..., landingNote]
      const KOTO_A = [52, [59, 62, 64, 69, 71, 69], 64];
      const KOTO_B = [52, [59, 62, 64, 69, 71, 74], 76];
      const KOTO_C = [52, [59, 62, 71, 74, 71, 69], 76];
      const KOTO_D = [52, [59, 62, 76, 71, 69, 65], 64];
      const KOTO_E = [52, [59, 62, 64, 65, 69, 71], 76];

      this.kotoBars = [
        KOTO_A, // Bar 1 (solo intro)
        KOTO_B, // Bar 2 (solo intro)
        KOTO_A, // Bar 3
        KOTO_B, // Bar 4
        KOTO_C, // Bar 5
        KOTO_D, // Bar 6
        KOTO_E, // Bar 7
        KOTO_D, // Bar 8
        KOTO_A, // Bar 9
        KOTO_B  // Bar 10
      ];

      // Shakuhachi melody: step -> array of [midi, durSteps, offsetSteps]
      // D4=62, E4=64, G4=67, A4=69, B4=71, D5=74, E5=76, G5=79
      this.melodyMap = {
        // Bar 3: d5_e5--- g5. e5 d5 b4 a4
        32: [[74, 0.5, 0], [76, 7.5, 0.5]],
        40: [[79, 3, 0]],
        43: [[76, 0.5, 0], [74, 0.5, 0.5]],
        44: [[71, 2, 0]],
        46: [[69, 2, 0]],
        // Bar 4: b4---
        48: [[71, 14, 0]],
        // Bar 5: e4--- d4 e4 g4 a4
        64: [[64, 12, 0]],
        76: [[62, 1, 0]],
        77: [[64, 1, 0]],
        78: [[67, 1, 0]],
        79: [[69, 1, 0]],
        // Bar 6-7: b4.. a4 b4--- e5 d5-e5-d5(triplet) b4.. a4
        80: [[71, 7, 0]],
        87: [[69, 1, 0]],
        88: [[71, 12, 0]],
        100: [[76, 2, 0]],
        102: [[74, 0.67, 0], [76, 0.67, 0.67], [74, 0.66, 1.34]],
        104: [[71, 7, 0]],
        111: [[69, 1, 0]],
        // Bar 8-9: b4--- (r) e4 e5--- g5 e5 d5
        112: [[71, 10, 0]],
        124: [[64, 2, 0]],
        126: [[76, 14, 0]],
        140: [[79, 2, 0]],
        142: [[76, 1, 0]],
        143: [[74, 1, 0]],
        // Bar 10: e5---
        144: [[76, 14, 0]]
      };
      this.melodyLength = 160;
      this.stepMs = 235; // BPM ~64 (16th note)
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
      if (!this.ctx || this.userMuted) return;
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

      // Koto motif ("ten, ... teteteteteten!")
      const [leadMidi, runNotes, landMidi] = this.kotoBars[barIdx];
      if (barPos === 0) {
        this.playKoto(leadMidi, now, true);
        // Pause 3.5 steps (~0.82s), then 6-note run at 0.75-step intervals leading cleanly into step 8
        runNotes.forEach((midi, idx) => {
          const offsetSec = (3.5 + idx * 0.75) * stepSec;
          this.playKoto(midi, now + offsetSec, false);
        });
      } else if (barPos === 8) {
        this.playKoto(landMidi, now, true);
        this.playKoto(52, now, false);
      }

      // Shakuhachi melody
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
      this.userMuted = !on;
      if (on) {
        this.init();
      } else {
        this.stopPlaying();
      }
    }
  }

  const synth = new HaruNoUmiSynth();

  // ============================================================
  // 4. Sky Gradient Interpolation
  // ============================================================
  const SKY_KEYS = [
    { alt: -14, top: [2, 3, 8], mid: [5, 8, 20], bot: [10, 16, 32] },
    { alt: -6, top: [8, 12, 30], mid: [20, 28, 60], bot: [46, 36, 70] },
    { alt: -2, top: [18, 24, 52], mid: [78, 38, 72], bot: [195, 72, 42] },
    { alt: 1.5, top: [28, 52, 98], mid: [148, 70, 74], bot: [244, 140, 56] },
    { alt: 7, top: [30, 82, 152], mid: [96, 148, 204], bot: [246, 192, 114] },
    { alt: 16, top: [26, 98, 178], mid: [92, 164, 224], bot: [214, 228, 240] }
  ];

  function lerp(a, b, t) { return a + (b - a) * t; }
  function rgbStr(c) { return `rgb(${c[0] | 0}, ${c[1] | 0}, ${c[2] | 0})`; }

  function updateSkyGradient(alt) {
    let k0 = SKY_KEYS[0], k1 = SKY_KEYS[SKY_KEYS.length - 1];
    if (alt <= k0.alt) {
      k1 = k0;
    } else if (alt >= k1.alt) {
      k0 = k1;
    } else {
      for (let i = 0; i < SKY_KEYS.length - 1; i++) {
        if (alt >= SKY_KEYS[i].alt && alt <= SKY_KEYS[i + 1].alt) {
          k0 = SKY_KEYS[i];
          k1 = SKY_KEYS[i + 1];
          break;
        }
      }
    }
    const span = k1.alt - k0.alt;
    const t = span === 0 ? 0 : (alt - k0.alt) / span;

    const top = [0, 1, 2].map(i => lerp(k0.top[i], k1.top[i], t));
    const mid = [0, 1, 2].map(i => lerp(k0.mid[i], k1.mid[i], t));
    const bot = [0, 1, 2].map(i => lerp(k0.bot[i], k1.bot[i], t));

    const root = document.documentElement.style;
    root.setProperty("--bg-top", rgbStr(top));
    root.setProperty("--bg-mid", rgbStr(mid));
    root.setProperty("--bg-bot", rgbStr(bot));
  }

  // ============================================================
  // 5. ASCII Art Renderer
  // ============================================================
  const COLS = 68;
  const ROWS = 26;
  const HORIZON_ROW = 17;
  const CHAR_ASPECT = 2.05;

  const STARS = [];
  for (let i = 0; i < 42; i++) {
    STARS.push({
      x: Math.floor(Math.random() * COLS),
      y: Math.floor(Math.random() * (HORIZON_ROW - 1)),
      ch: [".", ".", "+", "*", "·"][Math.floor(Math.random() * 5)],
      phase: Math.random() * Math.PI * 2,
      speed: 0.8 + Math.random() * 2.2
    });
  }

  let selectedCity = CITIES.find(c => c.id === "tokyo") || CITIES[0];
  let dopagakiSuns = [];

  const canvasEl = document.getElementById("aa-canvas");
  const stageEl = document.getElementById("stage");
  const stMode = document.getElementById("st-mode");
  const stCity = document.getElementById("st-city");
  const stTime = document.getElementById("st-time");
  const stAlt = document.getElementById("st-alt");
  const stCountdown = document.getElementById("st-countdown");
  const stBgm = document.getElementById("st-bgm");
  const termLog = document.getElementById("term-log");
  const termForm = document.getElementById("term-form");
  const termInput = document.getElementById("term-input");
  const termPrompt = document.getElementById("term-prompt");
  const quickCmds = document.getElementById("quick-cmds");
  const qcmdBgm = document.getElementById("qcmd-bgm");
  const qcmdReset = document.getElementById("qcmd-reset");

  function fitCanvas() {
    const w = stageEl.clientWidth - 8;
    const h = stageEl.clientHeight - 8;
    const byW = w / (COLS * 0.63);
    const byH = h / (ROWS * 1.18);
    const size = Math.max(7, Math.min(20, Math.min(byW, byH)));
    canvasEl.style.fontSize = `${size.toFixed(2)}px`;
  }
  window.addEventListener("resize", fitCanvas);
  fitCanvas();

  function altToRow(alt) {
    const clamped = Math.max(-8, Math.min(22, alt));
    return HORIZON_ROW - (clamped / 15) * 12.2 + 0.5;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function escapeHtml(ch) {
    if (ch === "<") return "&lt;";
    if (ch === ">") return "&gt;";
    if (ch === "&") return "&amp;";
    return ch;
  }

  function formatCountdown(ms) {
    if (ms <= 0) {
      if (ms > -3600000 * 3) return "SUNRISE IN PROGRESS";
      return "2027 SUNRISE COMPLETE";
    }
    const totalSec = Math.floor(ms / 1000);
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const pad = n => String(n).padStart(2, "0");
    return d > 0 ? `SUNRISE IN ${d}d ${pad(h)}:${pad(m)}:${pad(s)}` : `SUNRISE IN ${pad(h)}:${pad(m)}:${pad(s)}`;
  }

  function formatCityTime(date, tz) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      }).formatToParts(date);
      const get = type => parts.find(p => p.type === type)?.value ?? "00";
      return `${get("month")}/${get("day")} ${get("hour")}:${get("minute")}:${get("second")}`;
    } catch {
      return date.toTimeString().slice(0, 8);
    }
  }

  function render(nowMs) {
    const now = new Date();
    const tSec = nowMs / 1000;
    const realAlt = getSolarElevation(now, selectedCity.lat, selectedCity.lon);

    const activeSuns = [];
    let displayAlt = realAlt;

    if (dopagakiSuns.length === 0) {
      activeSuns.push({
        cx: COLS / 2,
        cy: altToRow(realAlt),
        radius: 3.6,
        alt: realAlt
      });
    } else {
      let maxAlt = -14;
      for (const s of dopagakiSuns) {
        const p = Math.min(1, (nowMs - s.startTime) / 1000);
        const eased = easeOutCubic(p);
        const curAlt = lerp(-8, s.targetAlt, eased);
        if (curAlt > maxAlt) maxAlt = curAlt;
        activeSuns.push({
          cx: s.cx,
          cy: altToRow(curAlt),
          radius: s.radius,
          alt: curAlt
        });
      }
      displayAlt = maxAlt;
    }

    updateSkyGradient(displayAlt);

    // Play BGM only while the sun is up and BGM is enabled
    const isSunUp = displayAlt >= -0.833 || dopagakiSuns.length > 0;
    if (isSunUp && synth.enabled) {
      if (!synth.playing) {
        synth.startPlaying();
      }
    } else if ((!isSunUp || !synth.enabled) && synth.playing) {
      synth.stopPlaying();
    }

    const starAlpha = Math.max(0, Math.min(1, (-displayAlt - 1) / 8));
    const lines = [];
    const sunChars = [".", ":", "-", "=", "+", "*", "#", "%", "@"];

    for (let y = 0; y < ROWS; y++) {
      let rowHtml = "";
      let curCls = "";
      let buf = "";

      const flush = () => {
        if (!buf) return;
        if (curCls) {
          rowHtml += `<span class="${curCls}">${buf}</span>`;
        } else {
          rowHtml += buf;
        }
        buf = "";
      };

      const pushChar = (ch, cls) => {
        if (cls !== curCls) {
          flush();
          curCls = cls;
        }
        buf += escapeHtml(ch);
      };

      for (let x = 0; x < COLS; x++) {
        if (y < HORIZON_ROW) {
          let intensity = 0;
          for (let i = 0; i < activeSuns.length; i++) {
            const s = activeSuns[i];
            const dx = (x - s.cx) / CHAR_ASPECT;
            const dy = y - s.cy;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < s.radius + 1.3) {
              const v = Math.max(0, 1 - dist / (s.radius + 0.9));
              intensity += v * 1.35;
            }
          }

          if (intensity > 0.14) {
            const clamped = Math.min(1, intensity);
            const idx = Math.min(sunChars.length - 1, Math.floor(clamped * sunChars.length));
            let cls = "c-sun-1";
            if (clamped > 0.82) cls = "c-sun-4";
            else if (clamped > 0.58) cls = "c-sun-3";
            else if (clamped > 0.34) cls = "c-sun-2";
            pushChar(sunChars[idx], cls);
          } else {
            let drawn = false;
            if (starAlpha > 0.05) {
              for (let i = 0; i < STARS.length; i++) {
                const st = STARS[i];
                if (st.x === x && st.y === y) {
                  const tw = 0.5 + 0.5 * Math.sin(tSec * st.speed + st.phase);
                  if (tw * starAlpha > 0.25) {
                    pushChar(st.ch, tw * starAlpha > 0.6 ? "c-star" : "c-star-dim");
                    drawn = true;
                  }
                  break;
                }
              }
            }
            if (!drawn) pushChar(" ", "");
          }
        } else if (y === HORIZON_ROW) {
          let lit = 0;
          for (let i = 0; i < activeSuns.length; i++) {
            const s = activeSuns[i];
            if (s.alt > -5) {
              const dx = Math.abs(x - s.cx);
              const spread = s.radius * CHAR_ASPECT * 1.6;
              if (dx < spread) {
                lit = Math.max(lit, 1 - dx / spread);
              }
            }
          }
          if (lit > 0.45) {
            pushChar("=", "c-hor-lit");
          } else if (lit > 0.15) {
            pushChar("-", "c-hor-lit");
          } else {
            pushChar("-", "c-hor");
          }
        } else {
          const depth = y - HORIZON_ROW;
          let refl = 0;
          for (let i = 0; i < activeSuns.length; i++) {
            const s = activeSuns[i];
            if (s.alt > -3.5) {
              const waveShift = Math.sin(tSec * 2.8 + depth * 1.1 + i * 2.1) * (0.8 + depth * 0.25);
              const dx = Math.abs(x - (s.cx + waveShift));
              const width = (s.radius * CHAR_ASPECT) * (1.05 - depth * 0.04) + 1.2;
              if (dx < width) {
                const vis = Math.min(1, (s.alt + 3.5) / 5);
                const falloff = (1 - dx / width) * (1 - depth / (ROWS - HORIZON_ROW + 3));
                refl += falloff * vis;
              }
            }
          }

          const shimmer = Math.sin(tSec * 4.5 + x * 0.55 + y * 1.7);
          if (refl > 0.16 && shimmer > -0.35) {
            if (refl > 0.62) pushChar("=", "c-ref-hi");
            else if (refl > 0.36) pushChar("~", "c-ref-mid");
            else pushChar("-", "c-ref-dim");
          } else {
            const wv = Math.sin(tSec * 1.4 + x * 0.25 + y * 1.3);
            if (wv > 0.82 && (x + y) % 3 === 0) {
              pushChar("~", "c-sea");
            } else if (wv < -0.88 && (x + y) % 4 === 0) {
              pushChar("-", "c-sea");
            } else {
              pushChar(" ", "");
            }
          }
        }
      }

      flush();
      lines.push(rowHtml);
    }

    canvasEl.innerHTML = lines.join("\n");

    stCity.textContent = selectedCity.short;
    stTime.textContent = formatCityTime(now, selectedCity.tz);
    stAlt.textContent = `${displayAlt >= 0 ? "+" : ""}${displayAlt.toFixed(1)}°`;
    stCountdown.textContent = dopagakiSuns.length > 0
      ? "--:--:--"
      : formatCountdown(selectedCity.sunrise2027 - now.getTime());

    requestAnimationFrame(render);
  }

  // ============================================================
  // 6. Terminal Command Shell
  // ============================================================
  const cmdHistory = [];
  let historyIdx = -1;

  function appendLog(text, cls = "") {
    const div = document.createElement("div");
    div.className = `log-line ${cls}`.trim();
    div.textContent = text;
    termLog.appendChild(div);
    while (termLog.children.length > 40) {
      termLog.removeChild(termLog.firstChild);
    }
    termLog.scrollTop = termLog.scrollHeight;
  }

  function updateStatusUI() {
    if (dopagakiSuns.length > 0) {
      stMode.textContent = "UNSYNC";
      stMode.classList.add("unsync");
      qcmdReset.style.display = "inline-block";
    } else {
      stMode.textContent = "SYNC";
      stMode.classList.remove("unsync");
      qcmdReset.style.display = "none";
    }
    stBgm.textContent = synth.enabled ? "BGM:ON" : "BGM:OFF";
    stBgm.style.color = synth.enabled ? "#fde68a" : "";
    const nextBgmCmd = synth.enabled ? "bgm off" : "bgm on";
    qcmdBgm.dataset.cmd = nextBgmCmd;
    qcmdBgm.textContent = nextBgmCmd;
    termPrompt.textContent = `hatsuhino.de@${selectedCity.id}:~$`;
  }

  function unlockAudio() {
    synth.init();
  }

  function spawnDopagakiSuns(count = 1) {
    const n = Math.max(1, Math.min(20, count));
    for (let i = 0; i < n; i++) {
      const isFirst = dopagakiSuns.length === 0;
      const cx = isFirst ? COLS / 2 : 8 + Math.random() * (COLS - 16);
      const targetAlt = isFirst ? 7.5 : 3.5 + Math.random() * 11.5;
      const radius = isFirst ? 3.6 : 2.6 + Math.random() * 1.5;

      dopagakiSuns.push({
        cx,
        startTime: performance.now() + i * 70,
        targetAlt,
        radius
      });
    }
    if (synth.enabled) {
      synth.startPlaying();
    }
    synth.playSunPopSE(dopagakiSuns.length);
    updateStatusUI();
    appendLog("sunrise: triggered for DOPAGAKI", "log-ok");
  }

  function findCity(query) {
    const q = query.toLowerCase();
    return CITIES.find(c =>
      c.id === q ||
      c.short.toLowerCase() === q ||
      c.name.toLowerCase() === q ||
      c.id.startsWith(q) ||
      c.short.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q)
    );
  }

  function showGeneralHelp() {
    appendLog("city <name>    : sync with world city ('city --help' for list)", "log-dim");
    appendLog("bgm <on|off>   : control chiptune BGM", "log-dim");
    appendLog("sunrise        : trigger instant 1.0s sunrise", "log-dim");
    appendLog("reset / clear  : back to real-time sync / clear log", "log-dim");
  }

  function showCityHelp() {
    const now = Date.now();
    appendLog("usage: city <name>  (e.g. city kiritimati / city tokyo)", "log-dim");
    appendLog("cities: " + CITIES.map(c => c.id).join("  "), "log-dim");
    const next = CITIES.find(c => c.sunrise2027 > now);
    if (next) {
      appendLog(`next 2027 sunrise: ${next.id} (${formatCountdown(next.sunrise2027 - now)})`, "log-ok");
    }
  }

  function showCommandHelp(target) {
    switch (target) {
      case "sunrise":
      case "dopagaki":
      case "dopa":
      case "d":
      case "sun":
        appendLog("NAME: sunrise - trigger instant 1.0s sunrise", "log-dim");
        appendLog("USAGE: sunrise", "log-dim");
        break;
      case "city":
      case "loc":
      case "tz":
      case "cd":
        showCityHelp();
        break;
      case "bgm":
      case "music":
        appendLog("NAME: bgm - control chiptune BGM", "log-dim");
        appendLog("USAGE: bgm on | bgm off", "log-dim");
        break;
      case "reset":
      case "sync":
      case "real":
        appendLog("NAME: reset - clear spawned suns and return to real-time sync", "log-dim");
        appendLog("USAGE: reset", "log-dim");
        break;
      case "clear":
        appendLog("NAME: clear - clear terminal output log", "log-dim");
        appendLog("USAGE: clear", "log-dim");
        break;
      case "":
        appendLog("What manual page do you want? (e.g. man sunrise, man city, man bgm)", "log-dim");
        break;
      default:
        appendLog(`No manual entry for ${target}`, "log-err");
    }
  }

  function executeCommand(raw) {
    const trimmed = raw.trim();
    if (!trimmed) {
      appendLog(`${termPrompt.textContent} `, "log-cmd");
      return;
    }

    if (cmdHistory[cmdHistory.length - 1] !== trimmed) {
      cmdHistory.push(trimmed);
    }
    historyIdx = cmdHistory.length;

    appendLog(`${termPrompt.textContent} ${trimmed}`, "log-cmd");

    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = parts.slice(1).join(" ");
    const isHelpFlag = arg === "--help" || arg === "-h";

    unlockAudio();

    switch (cmd) {
      case "sunrise":
      case "dopagaki":
      case "dopa":
      case "d":
      case "sun":
      case "+1": {
        if (isHelpFlag) {
          showCommandHelp("sunrise");
          return;
        }
        const count = arg ? parseInt(arg, 10) : 1;
        if (Number.isNaN(count) || count < 1) {
          appendLog("usage: sunrise", "log-err");
          return;
        }
        spawnDopagakiSuns(count);
        break;
      }

      case "city":
      case "loc":
      case "tz":
      case "cd": {
        if (isHelpFlag) {
          showCityHelp();
          return;
        }
        if (!arg) {
          appendLog("usage: city <name>  (run 'city --help' for list)", "log-err");
          return;
        }
        const found = findCity(arg);
        if (!found) {
          appendLog(`city not found: ${arg} (run 'city --help' for list)`, "log-err");
          return;
        }
        selectedCity = found;
        updateStatusUI();
        const now = new Date();
        appendLog(`synced to ${found.name} (${found.short}) — ${formatCountdown(found.sunrise2027 - now.getTime())}`, "log-ok");
        break;
      }

      case "bgm":
      case "music": {
        if (isHelpFlag) {
          showCommandHelp("bgm");
          return;
        }
        const sub = arg.toLowerCase();
        if (sub === "on") {
          synth.setEnabled(true);
          const realAlt = getSolarElevation(new Date(), selectedCity.lat, selectedCity.lon);
          const isSunUp = realAlt >= -0.833 || dopagakiSuns.length > 0;
          if (isSunUp) {
            synth.startPlaying();
          }
          updateStatusUI();
          appendLog(isSunUp ? "BGM: ON" : "BGM: ON (waiting for sunrise)", "log-ok");
        } else if (sub === "off") {
          synth.setEnabled(false);
          updateStatusUI();
          appendLog("BGM: OFF", "log-ok");
        } else {
          appendLog("usage: bgm <on|off>", "log-err");
          return;
        }
        break;
      }

      case "reset":
      case "sync":
      case "real": {
        if (isHelpFlag) {
          showCommandHelp("reset");
          return;
        }
        dopagakiSuns = [];
        updateStatusUI();
        appendLog(`returned to real-time solar sync (${selectedCity.short})`, "log-ok");
        break;
      }

      case "clear": {
        if (isHelpFlag) {
          showCommandHelp("clear");
          return;
        }
        termLog.innerHTML = "";
        break;
      }

      case "man": {
        showCommandHelp(arg.toLowerCase());
        break;
      }

      case "help":
      case "?":
      case "h": {
        if (!arg) {
          showGeneralHelp();
        } else {
          showCommandHelp(arg.toLowerCase());
        }
        break;
      }

      default:
        appendLog(`command not found: ${cmd} (type 'help' for commands)`, "log-err");
    }
  }

  // Tab completion
  const BASE_CMDS = ["help", "city", "bgm", "sunrise", "reset", "clear", "man"];
  termInput.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp") {
      if (cmdHistory.length > 0 && historyIdx > 0) {
        e.preventDefault();
        historyIdx--;
        termInput.value = cmdHistory[historyIdx];
      }
    } else if (e.key === "ArrowDown") {
      if (historyIdx < cmdHistory.length - 1) {
        e.preventDefault();
        historyIdx++;
        termInput.value = cmdHistory[historyIdx];
      } else {
        historyIdx = cmdHistory.length;
        termInput.value = "";
      }
    } else if (e.key === "Tab") {
      e.preventDefault();
      const val = termInput.value;
      const parts = val.split(/\s+/);
      if (parts.length === 1) {
        const match = BASE_CMDS.find(c => c.startsWith(parts[0].toLowerCase()));
        if (match) termInput.value = match + (["city", "bgm", "man"].includes(match) ? " " : "");
      } else if (parts[0].toLowerCase() === "city" && parts.length === 2) {
        const sub = parts[1].toLowerCase();
        if ("--help".startsWith(sub) && sub.startsWith("-")) {
          termInput.value = "city --help";
        } else {
          const match = CITIES.find(c => c.id.startsWith(sub));
          if (match) termInput.value = `city ${match.id}`;
        }
      } else if (parts[0].toLowerCase() === "bgm" && parts.length === 2) {
        const match = ["on", "off"].find(s => s.startsWith(parts[1].toLowerCase()));
        if (match) termInput.value = `bgm ${match}`;
      } else if (parts[0].toLowerCase() === "man" && parts.length === 2) {
        const match = ["city", "bgm", "sunrise", "reset", "clear"].find(s => s.startsWith(parts[1].toLowerCase()));
        if (match) termInput.value = `man ${match}`;
      }
    }
  });

  termForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = termInput.value;
    termInput.value = "";
    executeCommand(val);
  });

  quickCmds.addEventListener("click", (e) => {
    const btn = e.target.closest(".qcmd");
    if (!btn) return;
    const cmd = btn.getAttribute("data-cmd");
    if (cmd) executeCommand(cmd);
    termInput.focus();
  });

  // Clicking empty stage focuses terminal input (desktop convenience) & unlocks audio context
  document.addEventListener("pointerdown", (e) => {
    unlockAudio();
    if (!e.target.closest(".terminal") && window.innerWidth > 600) {
      termInput.focus();
    }
  });

  // Initial welcome message
  updateStatusUI();
  appendLog("hatsuhino.de", "log-dim");

  requestAnimationFrame(render);
})();
