const HEESWIJK_DINTHER = {
  latitude: 51.65,
  longitude: 5.48,
};

const CACHE_KEYS = {
  forecast: "heeswijk-forecast-v2",
  history: "heeswijk-history-v2",
};

const weatherDescriptions = {
  0: ["Zonnig", "\u2600"],
  1: ["Meestal zonnig", "\uD83C\uDF24"],
  2: ["Half bewolkt", "\u26C5"],
  3: ["Bewolkt", "\u2601"],
  45: ["Mistig", "\uD83C\uDF2B"],
  48: ["Rijpmist", "\uD83C\uDF2B"],
  51: ["Lichte motregen", "\uD83C\uDF26"],
  53: ["Motregen", "\uD83C\uDF26"],
  55: ["Stevige motregen", "\uD83C\uDF27"],
  61: ["Lichte regen", "\uD83C\uDF26"],
  63: ["Regenachtig", "\uD83C\uDF27"],
  65: ["Veel regen", "\uD83C\uDF27"],
  71: ["Lichte sneeuw", "\uD83C\uDF28"],
  73: ["Sneeuw", "\uD83C\uDF28"],
  75: ["Veel sneeuw", "\u2744"],
  80: ["Korte buien", "\uD83C\uDF26"],
  81: ["Regenbuien", "\uD83C\uDF27"],
  82: ["Felle buien", "\u26C8"],
  95: ["Onweer", "\u26C8"],
  96: ["Onweer met hagel", "\u26C8"],
  99: ["Zwaar onweer", "\u26C8"],
};

const els = {
  todayTemp: document.querySelector("#todayTemp"),
  todaySummary: document.querySelector("#todaySummary"),
  dataSource: document.querySelector("#dataSource"),
  weatherOrb: document.querySelector("#weatherOrb"),
  forecastGrid: document.querySelector("#forecastGrid"),
  temperatureChart: document.querySelector("#temperatureChart"),
  historyChart: document.querySelector("#historyChart"),
  historyMonth: document.querySelector("#historyMonth"),
  historyStats: document.querySelector("#historyStats"),
  historyDays: document.querySelector("#historyDays"),
  refreshButton: document.querySelector("#refreshButton"),
  toast: document.querySelector("#toast"),
};

const formatDay = new Intl.DateTimeFormat("nl-NL", { weekday: "short", day: "numeric", month: "short" });
const formatMonth = new Intl.DateTimeFormat("nl-NL", { month: "long", year: "numeric" });
const apiDate = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};
const weatherDate = (value) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

let historyCache = readCache(CACHE_KEYS.history) ?? {};
let activeMonths = [];

function readCache(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function writeCache(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Some privacy modes block storage. The app still works without it.
  }
}

async function fetchJson(url, tries = 2) {
  let lastError;
  for (let attempt = 0; attempt <= tries; attempt += 1) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
      window.clearTimeout(timeout);
      if (!response.ok) throw new Error("De weerdata kon niet worden opgehaald.");
      return response.json();
    } catch (error) {
      window.clearTimeout(timeout);
      lastError = error;
      await new Promise((resolve) => window.setTimeout(resolve, 450 * (attempt + 1)));
    }
  }
  throw lastError;
}

function getWeather(code) {
  return weatherDescriptions[code] ?? ["Wisselvallig", "\uD83C\uDF08"];
}

function buildForecastUrl() {
  const params = new URLSearchParams({
    latitude: HEESWIJK_DINTHER.latitude,
    longitude: HEESWIJK_DINTHER.longitude,
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum",
    current: "temperature_2m,weather_code",
    timezone: "Europe/Amsterdam",
    forecast_days: "7",
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

function buildArchiveUrl(startDate, endDate) {
  const params = new URLSearchParams({
    latitude: HEESWIJK_DINTHER.latitude,
    longitude: HEESWIJK_DINTHER.longitude,
    start_date: apiDate(startDate),
    end_date: apiDate(endDate),
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum",
    timezone: "Europe/Amsterdam",
  });
  return `https://archive-api.open-meteo.com/v1/archive?${params}`;
}

function fallbackForecast() {
  const today = new Date();
  const time = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + index);
    return apiDate(date);
  });
  return {
    current: { temperature_2m: 18, weather_code: 2 },
    daily: {
      time,
      weather_code: [2, 3, 61, 2, 1, 3, 80],
      temperature_2m_min: [11, 12, 10, 9, 10, 11, 12],
      temperature_2m_max: [19, 20, 17, 18, 22, 19, 18],
      precipitation_sum: [0, 0.5, 4, 0, 0, 1, 3],
    },
  };
}

function fallbackHistory(month) {
  const days = month.end.getDate();
  const time = [];
  const weather_code = [];
  const temperature_2m_min = [];
  const temperature_2m_max = [];
  const precipitation_sum = [];

  for (let day = 1; day <= days; day += 1) {
    const date = new Date(month.start.getFullYear(), month.start.getMonth(), day);
    const wave = Math.sin(day / 4);
    const rainy = day % 6 === 0 || day % 11 === 0;
    time.push(apiDate(date));
    weather_code.push(rainy ? 61 : day % 5 === 0 ? 3 : 2);
    temperature_2m_min.push(Math.round(8 + wave * 3 + day / 12));
    temperature_2m_max.push(Math.round(16 + wave * 4 + day / 10));
    precipitation_sum.push(rainy ? 3 + (day % 4) : 0);
  }

  return { daily: { time, weather_code, temperature_2m_min, temperature_2m_max, precipitation_sum } };
}

function drawTemperatureChart(canvas, labels, minTemps, maxTemps, options = {}) {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const pad = options.compact ? 34 : 58;
  const bottomPad = options.compact ? 34 : 58;
  const allTemps = [...minTemps, ...maxTemps].filter(Number.isFinite);
  const min = Math.floor(Math.min(...allTemps) - 2);
  const max = Math.ceil(Math.max(...allTemps) + 2);
  const range = Math.max(1, max - min);
  const plotW = width - pad * 2;
  const plotH = height - pad - bottomPad;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "#e7edf5";
  ctx.lineWidth = 2;
  ctx.font = options.compact ? "18px system-ui" : "20px system-ui";
  ctx.fillStyle = "#64748b";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";

  for (let i = 0; i <= 4; i += 1) {
    const value = min + (range / 4) * i;
    const y = pad + plotH - ((value - min) / range) * plotH;
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(width - pad, y);
    ctx.stroke();
    if (!options.compact) ctx.fillText(`${Math.round(value)}\u00b0`, pad - 12, y);
  }

  const xFor = (index) => pad + (plotW / Math.max(1, labels.length - 1)) * index;
  const yFor = (value) => pad + plotH - ((value - min) / range) * plotH;

  function drawLine(values, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = options.compact ? 5 : 6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    values.forEach((value, index) => {
      const x = xFor(index);
      const y = yFor(value);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    values.forEach((value, index) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(xFor(index), yFor(value), options.compact ? 5 : 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(xFor(index), yFor(value), options.compact ? 2 : 3, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  drawLine(maxTemps, "#ff5b62");
  drawLine(minTemps, "#1a9bd7");

  ctx.fillStyle = "#42526b";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = options.compact ? "16px system-ui" : "20px system-ui";
  labels.forEach((label, index) => {
    ctx.fillText(label, xFor(index), height - bottomPad + 20);
  });
}

function renderForecast(data, sourceText) {
  const daily = data.daily;
  const todayWeather = getWeather(data.current.weather_code);
  els.todayTemp.textContent = `${Math.round(data.current.temperature_2m)}\u00b0`;
  els.todaySummary.textContent = `${todayWeather[0]} in Heeswijk-Dinther. Deze week loopt de maximumtemperatuur van ${Math.round(Math.min(...daily.temperature_2m_max))}\u00b0 tot ${Math.round(Math.max(...daily.temperature_2m_max))}\u00b0.`;
  els.dataSource.textContent = sourceText;
  els.weatherOrb.textContent = todayWeather[1];

  const labels = daily.time.map((value) => formatDay.format(weatherDate(value)).replace(".", ""));
  drawTemperatureChart(els.temperatureChart, labels, daily.temperature_2m_min, daily.temperature_2m_max);

  els.forecastGrid.innerHTML = daily.time
    .map((value, index) => {
      const weather = getWeather(daily.weather_code[index]);
      return `
        <article class="day-card">
          <div>
            <strong>${formatDay.format(weatherDate(value))}</strong>
            <div class="day-icon" aria-hidden="true">${weather[1]}</div>
            <span>${weather[0]}</span>
          </div>
          <div class="temp-row">
            <span>${Math.round(daily.temperature_2m_min[index])}\u00b0</span>
            <span>${Math.round(daily.temperature_2m_max[index])}\u00b0</span>
          </div>
        </article>
      `;
    })
    .join("");
}

function monthOptions() {
  const months = [];
  const now = new Date();
  for (let i = 1; i <= 12; i += 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const start = new Date(date.getFullYear(), date.getMonth(), 1);
    const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
    months.push({ label: formatMonth.format(start), start, end });
  }
  return months;
}

function setupMonths() {
  activeMonths = monthOptions();
  els.historyMonth.innerHTML = activeMonths
    .map((month, index) => `<option value="${index}">${month.label}</option>`)
    .join("");
  els.historyMonth.addEventListener("change", () => loadHistory(activeMonths[Number(els.historyMonth.value)]));
  return activeMonths[0];
}

function average(values) {
  const clean = values.filter(Number.isFinite);
  return clean.reduce((sum, value) => sum + value, 0) / Math.max(1, clean.length);
}

function renderHistory(month, data) {
  const daily = data.daily;
  const avgMax = average(daily.temperature_2m_max);
  const avgMin = average(daily.temperature_2m_min);
  const rain = daily.precipitation_sum.reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0);

  els.historyStats.innerHTML = `
    <article><span>Gem. max</span><strong>${avgMax.toFixed(1)}\u00b0</strong></article>
    <article><span>Gem. min</span><strong>${avgMin.toFixed(1)}\u00b0</strong></article>
    <article><span>Regen</span><strong>${rain.toFixed(0)} mm</strong></article>
  `;

  const sampleIndexes = daily.time
    .map((_, index) => index)
    .filter((index) => index % Math.ceil(daily.time.length / 8) === 0 || index === daily.time.length - 1);
  drawTemperatureChart(
    els.historyChart,
    sampleIndexes.map((index) => weatherDate(daily.time[index]).getDate().toString()),
    sampleIndexes.map((index) => daily.temperature_2m_min[index]),
    sampleIndexes.map((index) => daily.temperature_2m_max[index]),
    { compact: true },
  );

  els.historyDays.innerHTML = daily.time
    .map((value, index) => {
      const weather = getWeather(daily.weather_code[index]);
      return `
        <article class="history-day">
          <div>
            <strong>${formatDay.format(weatherDate(value))}</strong>
            <span>${weather[0]} ${weather[1]}</span>
          </div>
          <strong>${Math.round(daily.temperature_2m_min[index])}\u00b0 / ${Math.round(daily.temperature_2m_max[index])}\u00b0</strong>
        </article>
      `;
    })
    .join("");
}

async function loadHistory(month) {
  const cacheKey = apiDate(month.start);
  try {
    if (historyCache[cacheKey]) renderHistory(month, historyCache[cacheKey]);
    const data = await fetchJson(buildArchiveUrl(month.start, month.end));
    historyCache[cacheKey] = data;
    writeCache(CACHE_KEYS.history, historyCache);
    renderHistory(month, data);
  } catch {
    const fallback = historyCache[cacheKey] ?? fallbackHistory(month);
    renderHistory(month, fallback);
    showToast("Historie tijdelijk uit cache of reserve geladen.");
  }
}

async function loadForecast({ silent = false } = {}) {
  const cached = readCache(CACHE_KEYS.forecast);
  if (cached?.data) {
    renderForecast(cached.data, `Laatst bijgewerkt: ${cached.savedAt}`);
  } else {
    renderForecast(fallbackForecast(), "Reservevoorspelling");
  }

  try {
    if (!silent) showToast("Verse verwachting ophalen...");
    const data = await fetchJson(buildForecastUrl());
    const savedAt = new Intl.DateTimeFormat("nl-NL", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());
    writeCache(CACHE_KEYS.forecast, { data, savedAt });
    renderForecast(data, `Live bijgewerkt: ${savedAt}`);
    if (!silent) showToast("Weer bijgewerkt voor Heeswijk-Dinther.");
  } catch {
    showToast("Live weer niet bereikbaar. De app blijft werken met cache of reserve.");
  }
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("is-visible");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => els.toast.classList.remove("is-visible"), 3200);
}

els.refreshButton.addEventListener("click", () => loadForecast());
window.addEventListener("online", () => {
  showToast("Verbinding terug. Weerdata verversen...");
  loadForecast({ silent: true });
  loadHistory(activeMonths[Number(els.historyMonth.value)] ?? activeMonths[0]);
});

const firstMonth = setupMonths();
loadForecast();
loadHistory(firstMonth);
