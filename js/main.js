(() => {
  const H = window.Hatsuhino;

  // DOM references
  const dom = {
    canvasEl: document.getElementById("aa-canvas"),
    stageEl: document.getElementById("stage"),
    stMode: document.getElementById("st-mode"),
    stCity: document.getElementById("st-city"),
    stTime: document.getElementById("st-time"),
    stAlt: document.getElementById("st-alt"),
    stCountdown: document.getElementById("st-countdown"),
    stBgm: document.getElementById("st-bgm"),
    termLog: document.getElementById("term-log"),
    termForm: document.getElementById("term-form"),
    termInput: document.getElementById("term-input"),
    termPrompt: document.getElementById("term-prompt"),
    quickCmds: document.getElementById("quick-cmds"),
    qcmdBgm: document.getElementById("qcmd-bgm"),
    qcmdReset: document.getElementById("qcmd-reset")
  };

  // App state
  const state = {
    selectedCity: H.CITIES.find(c => c.id === "tokyo") || H.CITIES[0],
    dopagakiSuns: [],
    prevRealSunUp: null,
    sunriseTriggered: false
  };

  const synth = new H.HaruNoUmiSynth();
  const renderer = H.createRenderer(dom.canvasEl, dom.stageEl);

  window.addEventListener("resize", renderer.fitCanvas);
  renderer.fitCanvas();

  function updateStatusUI() {
    if (state.dopagakiSuns.length > 0) {
      dom.stMode.textContent = "UNSYNC";
      dom.stMode.classList.add("unsync");
      dom.qcmdReset.style.display = "inline-block";
    } else {
      dom.stMode.textContent = "SYNC";
      dom.stMode.classList.remove("unsync");
      dom.qcmdReset.style.display = "none";
    }
    dom.stBgm.textContent = synth.enabled ? "BGM:ON" : "BGM:OFF";
    dom.stBgm.style.color = synth.enabled ? "#fde68a" : "";
    const nextBgmCmd = synth.enabled ? "bgm off" : "bgm on";
    dom.qcmdBgm.dataset.cmd = nextBgmCmd;
    dom.qcmdBgm.textContent = nextBgmCmd;
    dom.termPrompt.textContent = `hatsuhino.de@${state.selectedCity.id}:~$`;
  }

  const actions = {
    unlockAudio() {
      synth.init();
    },
    spawnSuns(count = 1) {
      const n = Math.max(1, Math.min(20, count));
      for (let i = 0; i < n; i++) {
        const isFirst = state.dopagakiSuns.length === 0;
        const cx = isFirst ? renderer.COLS / 2 : 8 + Math.random() * (renderer.COLS - 16);
        const targetAlt = isFirst ? 10.0 : 6.0 + Math.random() * 11.5;
        const radius = isFirst ? 3.6 : 2.6 + Math.random() * 1.5;

        state.dopagakiSuns.push({
          cx,
          startTime: performance.now() + i * 70,
          targetAlt,
          radius
        });
      }
      state.sunriseTriggered = true;
      if (synth.enabled) {
        synth.startPlaying();
      }
      synth.playSunPopSE(state.dopagakiSuns.length);
      updateStatusUI();
    },
    setCity(city) {
      state.selectedCity = city;
      state.prevRealSunUp = null;
      if (state.dopagakiSuns.length === 0) {
        state.sunriseTriggered = false;
        synth.stopPlaying();
      }
      updateStatusUI();
    },
    setBgm(on) {
      synth.setEnabled(on);
      if (on && state.sunriseTriggered) {
        synth.startPlaying();
      }
      updateStatusUI();
      return state.sunriseTriggered;
    },
    resetSuns() {
      state.dopagakiSuns = [];
      state.prevRealSunUp = null;
      state.sunriseTriggered = false;
      synth.stopPlaying();
      updateStatusUI();
    }
  };

  const terminal = H.createTerminal({ dom, state, actions });

  // Unlock audio on first pointer interaction
  document.addEventListener("pointerdown", () => {
    actions.unlockAudio();
  });

  // Focus terminal input when clicking anywhere (unless selecting text)
  document.addEventListener("click", () => {
    if (window.getSelection && window.getSelection().toString()) return;
    dom.termInput.focus();
  });

  function render(nowMs) {
    const now = new Date();
    const tSec = nowMs / 1000;
    const realAlt = H.getSolarElevation(now, state.selectedCity.lat, state.selectedCity.lon);

    const activeSuns = [];
    let displayAlt = realAlt;

    if (state.dopagakiSuns.length === 0) {
      activeSuns.push({
        cx: renderer.COLS / 2,
        cy: renderer.altToRow(realAlt),
        radius: 3.6,
        alt: realAlt
      });
    } else {
      let maxAlt = -14;
      for (const s of state.dopagakiSuns) {
        const p = Math.min(1, (nowMs - s.startTime) / 1000);
        const eased = renderer.easeOutCubic(p);
        const curAlt = renderer.lerp(-4, s.targetAlt, eased);
        if (curAlt > maxAlt) maxAlt = curAlt;
        activeSuns.push({
          cx: s.cx,
          cy: renderer.altToRow(curAlt),
          radius: s.radius,
          alt: curAlt
        });
      }
      displayAlt = maxAlt;
    }

    renderer.drawFrame(activeSuns, displayAlt, tSec);

    // Trigger BGM only when the sun crosses from below to above the horizon (or via sunrise command)
    if (state.dopagakiSuns.length === 0) {
      const realSunUp = realAlt >= -0.833;
      if (state.prevRealSunUp === false && realSunUp) {
        state.sunriseTriggered = true;
      } else if (!realSunUp) {
        state.sunriseTriggered = false;
      }
      state.prevRealSunUp = realSunUp;
    }

    if (state.sunriseTriggered && synth.enabled) {
      if (!synth.playing) {
        synth.startPlaying();
      }
    } else if ((!state.sunriseTriggered || !synth.enabled) && synth.playing) {
      synth.stopPlaying();
    }

    dom.stCity.textContent = state.selectedCity.short;
    dom.stTime.textContent = H.formatCityTime(now, state.selectedCity.tz);
    dom.stAlt.textContent = `${displayAlt >= 0 ? "+" : ""}${displayAlt.toFixed(1)}°`;
    if (state.dopagakiSuns.length > 0) {
      dom.stCountdown.textContent = "--:--:--";
    } else if (realAlt >= -0.833 && realAlt < 1.5 && state.sunriseTriggered) {
      dom.stCountdown.textContent = "SUNRISE IN PROGRESS";
    } else {
      const nextSr = H.getNextSunrise(state.selectedCity, now);
      dom.stCountdown.textContent = H.formatCountdown(nextSr - now.getTime());
    }

    requestAnimationFrame(render);
  }

  // Initial welcome message
  updateStatusUI();
  terminal.appendLog("hatsuhino.de", "log-dim");
  dom.termInput.focus();

  requestAnimationFrame(render);
})();
