chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type !== 'get-weather') return false;

  const unit = message.temperatureUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: message.latitude,
    longitude: message.longitude,
    current: 'temperature_2m,weather_code',
    temperature_unit: unit
  });

  fetch(url)
    .then(response => {
      if (!response.ok) throw new Error(`Weather request failed (${response.status})`);
      return response.json();
    })
    .then(data => sendResponse({ ok: true, data }))
    .catch(error => sendResponse({ ok: false, error: error.message }));

  return true;
});
