(() => {
  const H = (window.Hatsuhino = window.Hatsuhino || {});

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

  function findCity(query) {
    const q = query.toLowerCase();
    return (
      CITIES.find(c => c.id === q || c.short.toLowerCase() === q || c.name.toLowerCase() === q) ||
      CITIES.find(c => c.id.startsWith(q) || c.short.toLowerCase().startsWith(q) || c.name.toLowerCase().startsWith(q)) ||
      CITIES.find(c => c.short.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
    );
  }

  H.CITIES = CITIES;
  H.findCity = findCity;
})();
