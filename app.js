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
      this.playing = false;
      this.userMuted = false;
      this.userForcedOn = false;
      this.timer = null;
      this.step = 0;

      this.m2f = m => 440 * Math.pow(2, (m - 69) / 12);

      this.kotoPattern = [
        50, 57, 62, 63, 67, 69, 74, 69,
        67, 63, 62, 57, 50, 55, 57, 62,
        50, 57, 62, 67, 69, 70, 74, 70,
        69, 67, 62, 57, 55, 50, 57, 62
      ];

      this.melodyMap = {
        0: [69, 6],
        6: [70, 2],
        8: [69, 4],
        12: [67, 4],
        16: [62, 8],
        24: [67, 3],
        27: [69, 5],
        32: [74, 6],
        38: [75, 2],
        40: [74, 4],
        44: [70, 4],
        48: [69, 8],
        56: [67, 3],
        59: [63, 2],
        61: [62, 3]
      };
      this.melodyLength = 64;
      this.stepMs = 210;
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

    playKoto(midi, time) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(this.m2f(midi), time);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.28, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.55);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(time);
      osc.stop(time + 0.58);
    }

    playShakuhachi(midi, durSec, time) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = "square";
      const freq = this.m2f(midi);
      osc.frequency.setValueAtTime(freq * 0.97, time);
      osc.frequency.linearRampToValueAtTime(freq, time + 0.08);

      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 5.2;
      lfoGain.gain.value = freq * 0.012;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      filter.type = "lowpass";
      filter.frequency.value = 1400;

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.22, time + 0.12);
      gain.gain.setValueAtTime(0.19, time + Math.max(0.15, durSec - 0.12));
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

      const kotoMidi = this.kotoPattern[this.step % this.kotoPattern.length];
      this.playKoto(kotoMidi, now);

      const mel = this.melodyMap[this.step % this.melodyLength];
      if (mel) {
        this.playShakuhachi(mel[0], (mel[1] * this.stepMs) / 1000, now);
      }

      this.step++;
    }

    start(isUserAction = false) {
      this.init();
      if (isUserAction) {
        this.userMuted = false;
        this.userForcedOn = true;
      }
      if (this.playing) return;
      this.playing = true;
      this.tick();
      this.timer = setInterval(() => this.tick(), this.stepMs);
    }

    stop(isUserAction = true) {
      this.playing = false;
      if (isUserAction) {
        this.userMuted = true;
        this.userForcedOn = false;
      }
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    }

    toggle() {
      if (this.playing) {
        this.stop(true);
      } else {
        this.start();
      }
      return this.playing;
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
  const stSunsWrap = document.getElementById("st-suns-wrap");
  const stSuns = document.getElementById("st-suns");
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

    // Auto-start BGM once the sun rises above the horizon (unless user muted it)
    const isSunUp = displayAlt >= -0.833;
    if (isSunUp && !synth.playing && !synth.userMuted) {
      synth.start(false);
      updateStatusUI();
    } else if (!isSunUp && synth.playing && !synth.userForcedOn) {
      synth.stop(false);
      updateStatusUI();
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
      ? "1.0s INSTANT SUNRISE"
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
      stMode.textContent = `DOPAGAKI x${dopagakiSuns.length}`;
      stMode.classList.add("dopagaki");
      stSunsWrap.style.display = "inline";
      stSuns.textContent = String(dopagakiSuns.length);
      qcmdReset.style.display = "inline-block";
    } else {
      stMode.textContent = "SYNC";
      stMode.classList.remove("dopagaki");
      stSunsWrap.style.display = "none";
      qcmdReset.style.display = "none";
    }
    stBgm.textContent = synth.playing ? "BGM:ON" : "BGM:OFF";
    stBgm.style.color = synth.playing ? "#fde68a" : "";
    const nextBgmCmd = synth.playing ? "bgm off" : "bgm on";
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
    if (!synth.userMuted) {
      synth.start(false);
    }
    synth.playSunPopSE(dopagakiSuns.length);
    updateStatusUI();
    appendLog(`dopagaki: +${n} sun${n > 1 ? "s" : ""} (total: ${dopagakiSuns.length})`, "log-ok");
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
      case "dopagaki":
      case "dopa":
      case "d":
      case "sun":
        appendLog("NAME: dopagaki - trigger instant 1.0s sunrise", "log-dim");
        appendLog("USAGE: dopagaki [count (1-20)]  — spawns additional suns on each run", "log-dim");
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
        appendLog("What manual page do you want? (e.g. man dopagaki, man city, man bgm)", "log-dim");
        break;
      default:
        appendLog(`No manual entry for ${target}`, "log-err");
    }
  }

  function executeCommand(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return;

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
      case "dopagaki":
      case "dopa":
      case "d":
      case "sun":
      case "+1": {
        if (isHelpFlag) {
          showCommandHelp("dopagaki");
          return;
        }
        const count = arg ? parseInt(arg, 10) : 1;
        if (Number.isNaN(count) || count < 1) {
          appendLog("usage: dopagaki [count (1-20)]", "log-err");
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
          synth.start(true);
        } else if (sub === "off") {
          synth.stop(true);
        } else {
          appendLog("usage: bgm <on|off>", "log-err");
          return;
        }
        updateStatusUI();
        appendLog(`BGM: ${synth.playing ? "ON" : "OFF"}`, "log-ok");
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

      default:
        appendLog(`command not found: ${cmd}`, "log-err");
    }
  }

  // Tab completion
  const BASE_CMDS = ["dopagaki", "city", "bgm", "reset", "clear", "man"];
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
        const match = ["dopagaki", "city", "bgm", "reset", "clear"].find(s => s.startsWith(parts[1].toLowerCase()));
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
