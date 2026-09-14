# Blank New Tab

A minimal Manifest V3 extension for Chromium browsers and Firefox desktop 140+.
It replaces the new tab page with an empty canvas and offers optional weather
and a locally stored background image.

## Install locally

Install Node.js 22+, then build both targets:

```sh
npm ci
npm run build
```

### Chrome / Edge

1. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select `dist/chromium`.
4. Open a new tab. Use the settings gear or click the extension toolbar icon.

If you previously loaded this project root, note your weather settings and keep
the original background image before removing the old installation. Loading
from the new folder can create a different extension ID with separate storage;
re-enter settings and choose the image again if needed.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on**, then select `dist/firefox/manifest.json`.
3. Open a new tab and accept Firefox's new-tab replacement prompt if shown.

Temporary installations last until Firefox restarts. For permanent installation,
submit the Firefox ZIP to Mozilla for signing, publicly listed or unlisted, then
install the signed XPI. Creating a ZIP does not sign it.

## Shared development

- `src/`: shared JavaScript, HTML and CSS. Edit features here once for both browsers.
- `manifests/base.json`: common manifest and the single extension version number.
- `manifests/chromium.json`: Chromium service worker declaration.
- `manifests/firefox.json`: Firefox background scripts, stable add-on ID and permissions.
- `scripts/build.mjs`: copies shared source and applies top-level manifest overrides.
- `tests/`: background/API compatibility, permission and package checks.

```sh
npm test
npm run lint:firefox
npm run package
```

Builds recreate `dist/chromium` and `dist/firefox`. Packaging also rebuilds both,
then writes versioned ZIPs to `artifacts/chromium` and `artifacts/firefox`.
Generated files are ignored by Git; never edit them directly. Dependencies and
tests are excluded from extension packages.

After editing source, rebuild and reload the extension in each browser's
extension manager, then open a fresh new tab. Before releasing, increase the
version in `manifests/base.json`, run the checks above, and test both browsers:

- New-tab replacement and opening settings through the gear and toolbar icon.
- Weather disabled, location lookup/Test, saving, temperature units and network errors.
- Firefox location permission allowed, denied and revoked; backgrounds work without it.
- Clicking weather or pressing Enter/Space searches using the browser's default engine.
- Background image selection, preview, persistence after reopening and removal.

Publish packages from the same Git commit. Keep the Firefox ID stable after
initial publication; store submissions and Mozilla signing are separate steps.
The Firefox target is intended for desktop; mobile behaviour has not been tested.

## Weather and privacy

Weather data and place search are provided by [Open-Meteo](https://open-meteo.com/). No API key is required.

Testing or enabling weather sends the place you enter and its coordinates to
Open-Meteo. New tabs with weather enabled request a forecast for the saved
coordinates. Clicking weather sends a weather search to your default search engine.

Firefox declares optional location-data sharing and asks for it when you Test
or save enabled weather if it has not already been granted. Denying or revoking
it prevents subsequent Open-Meteo requests. You can still use the blank page and
local background. See Mozilla's [data consent documentation](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/).

Settings and background images are stored locally, separately in each browser.
Images are not uploaded. No analytics are included.

The pinned `web-ext` development dependency currently has three npm audit
findings through its image parser dependency. This tooling is not shipped in
the extension ZIPs.
