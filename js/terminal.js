(() => {
  const H = (window.Hatsuhino = window.Hatsuhino || {});

  function createTerminal({ dom, state, actions }) {
    const { termLog, termForm, termInput, termPrompt, quickCmds } = dom;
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

    function showGeneralHelp() {
      appendLog("city <name>    : sync with world city ('city --help' for list)", "log-dim");
      appendLog("bgm <on|off>   : control chiptune BGM", "log-dim");
      appendLog("sunrise        : trigger sunrise immediately", "log-dim");
      appendLog("reset / clear  : back to real-time sync / clear log", "log-dim");
    }

    function showCityHelp() {
      const now = new Date();
      const nowMs = now.getTime();
      appendLog("usage: city <name>  (e.g. city kiritimati / city tokyo)", "log-dim");
      appendLog("cities: " + H.CITIES.map(c => c.id).join("  "), "log-dim");
      let soonest = null;
      let soonestMs = Infinity;
      for (const c of H.CITIES) {
        const sr = H.getNextSunrise(c, now);
        if (sr - nowMs < soonestMs) {
          soonestMs = sr - nowMs;
          soonest = c;
        }
      }
      if (soonest) {
        const soonestDate = new Date(nowMs + soonestMs);
        const srTime = H.formatCityTime(soonestDate, soonest.tz);
        appendLog(`next sunrise: ${soonest.id} — ${srTime} local (${H.formatCountdown(soonestMs)})`, "log-ok");
      }
    }

    function showCommandHelp(target) {
      switch (target) {
        case "sunrise":
        case "dopagaki":
        case "dopa":
        case "d":
        case "sun":
          appendLog("NAME: sunrise - trigger sunrise immediately", "log-dim");
          appendLog("USAGE: sudo sunrise", "log-dim");
          break;
        case "sudo":
          appendLog("NAME: sudo - execute a command as root", "log-dim");
          appendLog("USAGE: sudo <command>", "log-dim");
          break;
        case "su":
          appendLog("NAME: su - switch user (defaults to root)", "log-dim");
          appendLog("USAGE: su [root | hatsuhino.de]", "log-dim");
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

      let parts = trimmed.split(/\s+/);
      let elevated = state.isRoot;

      if (parts[0].toLowerCase() === "sudo") {
        const subArg = parts.slice(1).join(" ");
        if (!subArg) {
          appendLog("usage: sudo <command>", "log-err");
          return;
        }
        if (subArg === "--help" || subArg === "-h") {
          showCommandHelp("sudo");
          return;
        }
        elevated = true;
        parts = parts.slice(1);
      }

      const cmd = parts[0].toLowerCase();
      const arg = parts.slice(1).join(" ");
      const isHelpFlag = arg === "--help" || arg === "-h";

      actions.unlockAudio();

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
          if (!elevated) {
            appendLog("sunrise: permission denied (try 'sudo sunrise')", "log-err");
            return;
          }
          const count = arg ? parseInt(arg, 10) : 1;
          if (Number.isNaN(count) || count < 1) {
            appendLog("usage: sudo sunrise", "log-err");
            return;
          }
          actions.spawnSuns(count);
          appendLog("sunrise: triggered for DOPAGAKI who can't wait for sunrise", "log-ok");
          break;
        }

        case "su": {
          if (isHelpFlag) {
            showCommandHelp("su");
            return;
          }
          const target = arg.toLowerCase();
          if (!target || target === "-" || target === "root") {
            actions.setRoot(true);
            appendLog("switched to root", "log-ok");
          } else if (target === "hatsuhino.de") {
            actions.setRoot(false);
            appendLog("switched to hatsuhino.de", "log-ok");
          } else {
            appendLog(`su: user ${arg} does not exist`, "log-err");
          }
          break;
        }

        case "exit":
        case "logout": {
          if (state.isRoot) {
            actions.setRoot(false);
            appendLog("logout", "log-dim");
          } else {
            appendLog("cannot exit hatsuhino.de", "log-dim");
          }
          break;
        }

        case "whoami": {
          appendLog(state.isRoot ? "root" : "hatsuhino.de", "log-dim");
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
          const found = H.findCity(arg);
          if (!found) {
            appendLog(`city not found: ${arg} (run 'city --help' for list)`, "log-err");
            return;
          }
          actions.setCity(found);
          const now = new Date();
          const nextSr = H.getNextSunrise(found, now);
          const srTime = H.formatCityTime(new Date(nextSr), found.tz);
          appendLog(`synced to ${found.name} (${found.short}) — ${srTime} local (${H.formatCountdown(nextSr - now.getTime())})`, "log-ok");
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
            const isSunUp = actions.setBgm(true);
            appendLog(isSunUp ? "BGM: ON" : "BGM: ON (waiting for sunrise)", "log-ok");
          } else if (sub === "off") {
            actions.setBgm(false);
            appendLog("BGM: OFF", "log-ok");
          } else {
            appendLog("usage: bgm <on|off>", "log-err");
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
          actions.resetSuns();
          appendLog(`returned to real-time solar sync (${state.selectedCity.short})`, "log-ok");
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

    const BASE_CMDS = ["help", "city", "bgm", "sunrise", "sudo", "su", "reset", "clear", "man"];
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
          if (match) termInput.value = match + (["city", "bgm", "sudo", "man"].includes(match) ? " " : "");
        } else if (parts[0].toLowerCase() === "sudo" && parts.length === 2) {
          const match = ["sunrise", "su", "city", "bgm", "reset"].find(c => c.startsWith(parts[1].toLowerCase()));
          if (match) termInput.value = `sudo ${match}`;
        } else if (parts[0].toLowerCase() === "city" && parts.length === 2) {
          const sub = parts[1].toLowerCase();
          if ("--help".startsWith(sub) && sub.startsWith("-")) {
            termInput.value = "city --help";
          } else {
            const match = H.CITIES.find(c => c.id.startsWith(sub));
            if (match) termInput.value = `city ${match.id}`;
          }
        } else if (parts[0].toLowerCase() === "bgm" && parts.length === 2) {
          const match = ["on", "off"].find(s => s.startsWith(parts[1].toLowerCase()));
          if (match) termInput.value = `bgm ${match}`;
        } else if (parts[0].toLowerCase() === "man" && parts.length === 2) {
          const match = ["city", "bgm", "sunrise", "sudo", "su", "reset", "clear"].find(s => s.startsWith(parts[1].toLowerCase()));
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

    return { appendLog };
  }

  H.createTerminal = createTerminal;
})();
