const LAT = 24.86, LON = 102.77;
const URL = 'https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
  '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,sunshine_duration,weather_code' +
  '&past_days=15&forecast_days=16&timezone=Asia%2FShanghai';

function todayStr() {
  const n = new Date();
  return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
}

async function fetchWeather() {
  const resp = await fetch(URL, { signal: AbortSignal.timeout(15000) });
  if (!resp.ok) throw new Error('Open-Meteo HTTP ' + resp.status);
  const data = await resp.json();
  const d = data.daily;
  if (!d || !d.time || !d.temperature_2m_max || !d.temperature_2m_min ||
      !d.precipitation_sum || !d.sunshine_duration || !d.weather_code) {
    throw new Error('Open-Meteo 返回格式异常');
  }
  const today = todayStr();
  const days = d.time.map((date, i) => ({
    date,
    tmax: d.temperature_2m_max[i],
    tmin: d.temperature_2m_min[i],
    precip: d.precipitation_sum[i],
    sunHours: d.sunshine_duration[i] != null ? Math.round(d.sunshine_duration[i] / 3600 * 10) / 10 : null,
    code: d.weather_code[i],
    isPast: date < today
  }));
  return { location: '斗南/呈贡', days };
}

module.exports = { fetchWeather, URL };
