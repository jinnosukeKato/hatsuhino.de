(() => {
  const H = (window.Hatsuhino = window.Hatsuhino || {});

  const COLS = 68;
  const ROWS = 26;
  const HORIZON_ROW = 17;
  const CHAR_ASPECT = 2.05;

  const SKY_KEYS = [
    { alt: -14, top: [2, 3, 8], mid: [5, 8, 20], bot: [10, 16, 32] },
    { alt: -6, top: [8, 12, 30], mid: [20, 28, 60], bot: [46, 36, 70] },
    { alt: -2, top: [18, 24, 52], mid: [78, 38, 72], bot: [195, 72, 42] },
    { alt: 1.5, top: [28, 52, 98], mid: [148, 70, 74], bot: [244, 140, 56] },
    { alt: 7, top: [30, 82, 152], mid: [96, 148, 204], bot: [246, 192, 114] },
    { alt: 16, top: [26, 98, 178], mid: [92, 164, 224], bot: [214, 228, 240] }
  ];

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

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function rgbStr(c) {
    return `rgb(${c[0] | 0}, ${c[1] | 0}, ${c[2] | 0})`;
  }

  function altToRow(alt) {
    // At sunrise (alt = -0.833°), cy ≈ 20.0 so the sun's top edge (radius 3.6 + halo)
    // first touches the row directly above the horizon (y = 16) right at countdown 00:00:00.
    const clamped = Math.max(-8, Math.min(19, alt));
    return HORIZON_ROW + 2.32 - (clamped / 15) * 12.2;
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

  function getSkyColors(alt) {
    let k0 = SKY_KEYS[0];
    let k1 = SKY_KEYS[SKY_KEYS.length - 1];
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

    return {
      top: rgbStr([0, 1, 2].map(i => lerp(k0.top[i], k1.top[i], t))),
      mid: rgbStr([0, 1, 2].map(i => lerp(k0.mid[i], k1.mid[i], t))),
      bot: rgbStr([0, 1, 2].map(i => lerp(k0.bot[i], k1.bot[i], t)))
    };
  }

  function updateSkyGradient(alt) {
    const colors = getSkyColors(alt);
    const root = document.documentElement.style;
    root.setProperty("--bg-top", colors.top);
    root.setProperty("--bg-mid", colors.mid);
    root.setProperty("--bg-bot", colors.bot);
    return colors;
  }

  const faviconEl = document.getElementById("favicon");
  let lastFaviconKey = "";

  function updateFavicon(alt, colors) {
    if (!faviconEl) return;
    const bucket = Math.round(Math.max(-14, Math.min(16, alt)) * 2) / 2;
    const key = String(bucket);
    if (key === lastFaviconKey) return;
    lastFaviconKey = key;

    // Map solar altitude to sun center Y in 16x16 SVG (horizon at y=11, radius=3.4)
    // At alt = -0.833°, sunY = 14.4 so its top edge touches y=11 right at sunrise.
    const sunY = (14.4 - ((Math.max(-0.833, Math.min(18, bucket)) + 0.833) / 18.833) * 9.6).toFixed(1);
    const sunVisible = bucket >= -1.0;
    const isNight = bucket < -3;
    const sunColor = bucket > 4 ? "#ffe066" : "#ff8c42";
    const horColor = bucket > -2 ? "#ffcf87" : "#64748b";

    const starsSvg = isNight
      ? `<rect x="3" y="3" width="1" height="1" fill="#e2e8f0"/><rect x="11" y="5" width="1" height="1" fill="#94a3b8"/>`
      : "";
    const sunSvg = sunVisible
      ? `<circle cx="8" cy="${sunY}" r="3.4" fill="${sunColor}" clip-path="url(#c)"/>`
      : "";
    const refSvg = bucket > -2
      ? `<rect x="5" y="13" width="6" height="1" fill="${sunColor}" opacity="0.75"/><rect x="6" y="14.5" width="4" height="0.8" fill="${sunColor}" opacity="0.45"/>`
      : "";

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">` +
      `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0%" stop-color="${colors.top}"/><stop offset="100%" stop-color="${colors.bot}"/>` +
      `</linearGradient><clipPath id="c"><rect width="16" height="11"/></clipPath></defs>` +
      `<rect width="16" height="16" rx="3" fill="url(#g)"/>` +
      `${starsSvg}${sunSvg}` +
      `<rect y="11" width="16" height="5" fill="#050a16" opacity="0.5"/>` +
      `<rect y="11" width="16" height="1" fill="${horColor}"/>${refSvg}</svg>`;

    faviconEl.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }

  function createRenderer(canvasEl, stageEl) {
    function fitCanvas() {
      const w = stageEl.clientWidth - 8;
      const h = stageEl.clientHeight - 8;
      const byW = w / (COLS * 0.63);
      const byH = h / (ROWS * 1.18);
      const size = Math.max(7, Math.min(20, Math.min(byW, byH)));
      canvasEl.style.fontSize = `${size.toFixed(2)}px`;
    }

    function drawFrame(activeSuns, displayAlt, tSec) {
      const colors = updateSkyGradient(displayAlt);
      updateFavicon(displayAlt, colors);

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
    }

    return { COLS, ROWS, fitCanvas, drawFrame, altToRow, easeOutCubic, lerp };
  }

  H.createRenderer = createRenderer;
})();
