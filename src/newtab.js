const weatherCodes = {
  0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Foggy', 48: 'Rime fog', 51: 'Light drizzle', 53: 'Drizzle',
  55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain',
  67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow',
  77: 'Snow grains', 80: 'Rain showers', 81: 'Rain showers',
  82: 'Heavy showers', 85: 'Snow showers', 86: 'Heavy snow showers',
  95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail'
};

const thunderCodes = new Set([95, 96, 99]);
const rainCodes = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);

function bothTemperatures(value, unit) {
  const isFahrenheit = unit === '°F';
  const otherValue = isFahrenheit ? (value - 32) * 5 / 9 : value * 9 / 5 + 32;
  return [`${Math.round(value)}${unit}`, `${Math.round(otherValue)}${isFahrenheit ? '°C' : '°F'}`];
}

function dualTemperature(value, unit) {
  return bothTemperatures(value, unit).join(' / ');
}

function weatherIcon(code, isDay) {
  if (code <= 1) return isDay === 0 ? '🌙' : '☀️';
  if (code === 2) return isDay === 0 ? '☁️' : '⛅';
  if (code === 3) return '☁️';
  if (code === 45 || code === 48) return '🌫️';
  if (thunderCodes.has(code)) return '⛈️';
  if (rainCodes.has(code)) return '🌧️';
  if (weatherCodes[code]) return '🌨️';
  return '';
}

function dailySummary(data) {
  if (!data.daily) return weatherCodes[data.current.weather_code] ?? 'Current weather';
  const dailyCode = data.daily.weather_code?.[0];
  const hourlyCodes = data.hourly?.weather_code || [];
  const rainChance = Math.round(data.daily.precipitation_probability_max?.[0] || 0);
  const rainAmount = data.daily.precipitation_sum?.[0] || 0;
  const chance = rainChance ? ` (${rainChance}%)` : '';
  if (thunderCodes.has(dailyCode) || hourlyCodes.some(code => thunderCodes.has(code))) return `Thunderstorms possible${chance}`;
  if (rainCodes.has(dailyCode) || hourlyCodes.some(code => rainCodes.has(code)) || rainAmount > 0) return `Rain possible${chance}`;
  return weatherCodes[data.current.weather_code] ?? 'Current weather';
}

document.querySelector('#settings').addEventListener('click', () => NewTabExtension.runtime.openOptionsPage());

async function searchWeather() {
  const settings = await NewTabExtension.storage.local.get({ locationQuery: '', locationName: '' });
  const location = settings.locationQuery || settings.locationName;
  if (location) {
    await NewTabExtension.search.query({ text: `weather in ${location}`, disposition: 'CURRENT_TAB' });
  }
}

const weatherElement = document.querySelector('#weather');
weatherElement.addEventListener('click', searchWeather);
weatherElement.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    searchWeather();
  }
});

async function loadBackground() {
  const db = await openImageDb();
  const transaction = db.transaction('images', 'readonly');
  const request = transaction.objectStore('images').get('background');
  request.onsuccess = () => {
    if (request.result) document.body.style.backgroundImage = `url("${URL.createObjectURL(request.result)}")`;
  };
}

function openImageDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('blank-new-tab', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('images');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function loadWeather(settings) {
  if (!settings.weatherEnabled) return;
  const weather = document.querySelector('#weather');
  weather.classList.add(`style-${settings.weatherStyle}`);
  if (settings.latitude == null || settings.longitude == null) {
    document.querySelector('#condition').textContent = 'Choose a location in settings';
    weather.hidden = false;
    return;
  }

  try {
    const result = await NewTabExtension.runtime.sendMessage({
      type: 'get-weather',
      latitude: settings.latitude,
      longitude: settings.longitude,
      temperatureUnit: settings.temperatureUnit
    });
    if (!result?.ok) throw new Error(result?.error || 'Weather is unavailable');
    const data = result.data;
    const unit = data.current_units.temperature_2m;
    const high = data.daily?.temperature_2m_max?.[0];
    const low = data.daily?.temperature_2m_min?.[0];
    const feels = data.current.apparent_temperature;
    const detail = settings.weatherDetail;
    const showStandard = detail !== 'compact';
    const showDetailed = detail === 'detailed';
    const [mainTemp, altTemp] = bothTemperatures(data.current.temperature_2m, unit);

    const main = document.createElement('span');
    main.className = 'temp-main';
    main.textContent = mainTemp;
    const alt = document.createElement('span');
    alt.className = 'temp-alt';
    alt.textContent = altTemp;
    document.querySelector('#temperature').replaceChildren(main, alt);
    document.querySelector('#icon').textContent = weatherIcon(data.current.weather_code, data.current.is_day);
    document.querySelector('#condition').textContent = showStandard ? dailySummary(data) : '';
    document.querySelector('#high').textContent = showStandard && Number.isFinite(high) ? `High ${dualTemperature(high, unit)}` : '';
    document.querySelector('#low').textContent = showDetailed && Number.isFinite(low) ? `Low ${dualTemperature(low, unit)}` : '';
    document.querySelector('#feels').textContent = showDetailed && Number.isFinite(feels) ? `Feels like ${dualTemperature(feels, unit)}` : '';
    document.querySelector('#location').textContent = showStandard ? settings.locationName : '';
    weather.hidden = false;
  } catch (error) {
    console.warn(error);
    document.querySelector('#condition').textContent = 'Weather unavailable';
    document.querySelector('#high').textContent = '';
    document.querySelector('#location').textContent = 'Open settings to try again';
    weather.hidden = false;
  }
}

NewTabExtension.storage.local.get({
  weatherEnabled: false,
  temperatureUnit: 'celsius',
  weatherStyle: 'pill',
  weatherDetail: 'standard',
  locationName: '',
  latitude: null,
  longitude: null
}).then(settings => {
  loadBackground().catch(console.warn);
  loadWeather(settings);
});
