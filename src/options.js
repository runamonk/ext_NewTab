const form = document.querySelector('#settings-form');
const weatherEnabled = document.querySelector('#weather-enabled');
const weatherFields = document.querySelector('#weather-fields');
const city = document.querySelector('#city');
const temperatureUnit = document.querySelector('#temperature-unit');
const weatherStyle = document.querySelector('#weather-style');
const weatherDetail = document.querySelector('#weather-detail');
const testWeatherButton = document.querySelector('#test-weather');
const weatherTestResult = document.querySelector('#weather-test-result');
const imageInput = document.querySelector('#background-image');
const preview = document.querySelector('#preview');
const removeImage = document.querySelector('#remove-image');
const status = document.querySelector('#status');
let selectedImage;
let shouldRemoveImage = false;
let testedLocation;

function openImageDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('blank-new-tab', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('images');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function imageOperation(mode, value) {
  return openImageDb().then(db => new Promise((resolve, reject) => {
    const transaction = db.transaction('images', mode === 'get' ? 'readonly' : 'readwrite');
    const store = transaction.objectStore('images');
    const request = mode === 'get' ? store.get('background') : mode === 'put' ? store.put(value, 'background') : store.delete('background');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
}

function showPreview(blob) {
  preview.style.backgroundImage = blob ? `url("${URL.createObjectURL(blob)}")` : '';
  preview.replaceChildren();
  if (!blob) {
    const placeholder = document.createElement('span');
    placeholder.textContent = 'No image';
    preview.append(placeholder);
  }
}

weatherEnabled.addEventListener('change', () => weatherFields.classList.toggle('disabled', !weatherEnabled.checked));
city.addEventListener('input', () => { testedLocation = undefined; });
imageInput.addEventListener('change', () => {
  selectedImage = imageInput.files[0];
  shouldRemoveImage = false;
  if (selectedImage) showPreview(selectedImage);
});
removeImage.addEventListener('click', () => {
  selectedImage = undefined;
  imageInput.value = '';
  shouldRemoveImage = true;
  showPreview();
});

async function geocode(place) {
  await NewTabWeatherConsent.check();
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.search = new URLSearchParams({ name: place, count: 1, language: 'en', format: 'json' });
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not look up that location.');
  const data = await response.json();
  if (!data.results?.length) throw new Error('Location not found. Try a nearby city.');
  return data.results[0];
}

async function testWeather(place, temperature) {
  const result = await NewTabExtension.runtime.sendMessage({
    type: 'get-weather',
    latitude: place.latitude,
    longitude: place.longitude,
    temperatureUnit: temperature
  });
  if (!result?.ok) throw new Error(result?.error || 'Weather is unavailable right now.');
  return result.data;
}

testWeatherButton.addEventListener('click', async () => {
  const query = city.value.trim();
  weatherTestResult.classList.remove('error');
  if (!query) {
    weatherTestResult.textContent = 'Enter a city or place first.';
    weatherTestResult.classList.add('error');
    city.focus();
    return;
  }

  testWeatherButton.disabled = true;
  testWeatherButton.textContent = 'Testing…';
  weatherTestResult.textContent = 'Looking up location…';
  try {
    await NewTabWeatherConsent.request();
    const place = await geocode(query);
    const data = await testWeather(place, temperatureUnit.value);
    const location = [place.name, place.admin1, place.country_code].filter(Boolean).join(', ');
    const temperature = Math.round(data.current.temperature_2m);
    const unit = data.current_units.temperature_2m;
    const otherTemperature = unit === '°F' ? Math.round((temperature - 32) * 5 / 9) : Math.round(temperature * 9 / 5 + 32);
    const otherUnit = unit === '°F' ? '°C' : '°F';
    testedLocation = { query, place };
    await NewTabExtension.storage.local.set({
      weatherEnabled: weatherEnabled.checked,
      temperatureUnit: temperatureUnit.value,
      locationName: [place.name, place.country_code].filter(Boolean).join(', '),
      locationQuery: query,
      latitude: place.latitude,
      longitude: place.longitude
    });
    weatherTestResult.textContent = `Found ${location} · ${temperature}${unit} / ${otherTemperature}${otherUnit} · Ready on new tabs`;
  } catch (error) {
    weatherTestResult.textContent = error.message;
    weatherTestResult.classList.add('error');
  } finally {
    testWeatherButton.disabled = false;
    testWeatherButton.textContent = 'Test';
  }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  status.textContent = 'Saving…';
  try {
    const settings = {
      weatherEnabled: weatherEnabled.checked,
      temperatureUnit: temperatureUnit.value,
      weatherStyle: weatherStyle.value,
      weatherDetail: weatherDetail.value
    };
    if (weatherEnabled.checked) {
      if (!city.value.trim()) throw new Error('Enter a city to show weather.');
      await NewTabWeatherConsent.request();
      const query = city.value.trim();
      const place = testedLocation?.query === query ? testedLocation.place : await geocode(query);
      settings.locationName = [place.name, place.country_code].filter(Boolean).join(', ');
      settings.locationQuery = query;
      settings.latitude = place.latitude;
      settings.longitude = place.longitude;
      await testWeather(place, temperatureUnit.value);
    }
    await NewTabExtension.storage.local.set(settings);
    if (selectedImage) await imageOperation('put', selectedImage);
    else if (shouldRemoveImage) await imageOperation('delete');
    status.textContent = 'Saved';
    setTimeout(() => { status.textContent = ''; }, 2500);
  } catch (error) {
    status.textContent = error.message;
  }
});

async function restore() {
  const settings = await NewTabExtension.storage.local.get({
    weatherEnabled: false,
    temperatureUnit: 'celsius',
    weatherStyle: 'pill',
    weatherDetail: 'standard',
    locationQuery: ''
  });
  weatherEnabled.checked = settings.weatherEnabled;
  temperatureUnit.value = settings.temperatureUnit;
  weatherStyle.value = settings.weatherStyle;
  weatherDetail.value = settings.weatherDetail;
  city.value = settings.locationQuery;
  weatherFields.classList.toggle('disabled', !weatherEnabled.checked);
  showPreview(await imageOperation('get'));
}

restore().catch(error => { status.textContent = error.message; });
