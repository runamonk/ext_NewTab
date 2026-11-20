// Chromium uses a worker; Firefox loads the helper through its manifest.
if (typeof importScripts === 'function') importScripts('extension-api.js');

NewTabExtension.action.onClicked.addListener(() => NewTabExtension.runtime.openOptionsPage());

NewTabExtension.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type !== 'get-weather') return false;

  const unit = message.temperatureUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: message.latitude,
    longitude: message.longitude,
    current: 'temperature_2m,apparent_temperature,weather_code,is_day',
    hourly: 'weather_code,precipitation_probability',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum',
    temperature_unit: unit,
    forecast_days: '1',
    timezone: 'auto'
  });

  NewTabWeatherConsent.check()
    .then(() => fetch(url))
    .then(response => {
      if (!response.ok) throw new Error(`Weather request failed (${response.status})`);
      return response.json();
    })
    .then(data => sendResponse({ ok: true, data }))
    .catch(error => sendResponse({ ok: false, error: error.message }));

  return true;
});
