(() => {
  const H = (window.Hatsuhino = window.Hatsuhino || {});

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

  function computeNextSunrise(city, fromDate = new Date()) {
    const startMs = fromDate.getTime();
    const step = 10 * 60 * 1000;
    const targetAlt = -0.833;

    let prevT = startMs;
    let prevAlt = getSolarElevation(new Date(prevT), city.lat, city.lon);

    for (let i = 1; i <= 288; i++) {
      const t = startMs + i * step;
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
    return startMs + 24 * 3600000;
  }

  function getNextSunrise(city, now = new Date()) {
    const nowMs = now.getTime();
    if (!city._nextSunrise || nowMs >= city._nextSunrise || city._nextSunrise - nowMs > 48 * 3600000) {
      city._nextSunrise = computeNextSunrise(city, now);
    }
    return city._nextSunrise;
  }

  function formatCountdown(ms) {
    if (ms <= 0) return "SUNRISE IN PROGRESS";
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

  function isNewYearsDay(date, tz) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        month: "2-digit",
        day: "2-digit"
      }).formatToParts(date);
      const get = type => parts.find(p => p.type === type)?.value;
      return get("month") === "01" && get("day") === "01";
    } catch {
      return date.getMonth() === 0 && date.getDate() === 1;
    }
  }

  H.getSolarElevation = getSolarElevation;
  H.getNextSunrise = getNextSunrise;
  H.formatCountdown = formatCountdown;
  H.formatCityTime = formatCityTime;
  H.isNewYearsDay = isNewYearsDay;
})();
