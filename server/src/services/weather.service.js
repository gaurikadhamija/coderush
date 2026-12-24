const HttpError = require('../utils/http-error');
async function getForecast(latitude, longitude) {
  const lat = Number(latitude), lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat)>90 || Math.abs(lon)>180) {
    throw new HttpError(400, 'Valid latitude and longitude are required.');
  }
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude:String(lat), longitude:String(lon),
    current:'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m',
    daily:'precipitation_sum,temperature_2m_max,temperature_2m_min',
    timezone:'auto', forecast_days:'3'
  });
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new HttpError(502, 'Weather provider is temporarily unavailable.');
  const data = await response.json();
  return { provider:'Open-Meteo', fetchedAt:new Date().toISOString(), coordinates:{latitude:lat,longitude:lon}, current:data.current, daily:data.daily };
}
module.exports = { getForecast };
