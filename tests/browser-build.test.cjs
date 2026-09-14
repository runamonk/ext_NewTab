'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const plain = value => JSON.parse(JSON.stringify(value));

function background(browser, allowed = true) {
  const calls = { opened: 0, fetches: [], requests: [] };
  const overlay = JSON.parse(fs.readFileSync(path.join(root, 'manifests', browser + '.json'), 'utf8'));
  const api = {
    runtime: {
      getManifest: () => overlay,
      openOptionsPage: () => { calls.opened++; },
      onMessage: { addListener: listener => { calls.message = listener; } }
    },
    action: { onClicked: { addListener: listener => { calls.click = listener; } } },
    permissions: {
      contains: async () => allowed,
      request: async permission => { calls.requests.push(plain(permission)); return allowed; }
    }
  };
  const context = vm.createContext({
    ...(browser === 'firefox' ? { browser: api, chrome: {} } : { chrome: api }),
    URL, URLSearchParams,
    fetch: async url => { calls.fetches.push(url); return { ok: true, json: async () => ({ current: { temperature_2m: 20 } }) }; }
  });
  const run = file => vm.runInContext(fs.readFileSync(path.join(root, 'src', file), 'utf8'), context);
  if (browser === 'chromium') context.importScripts = run;
  else run('extension-api.js');
  run('background.js');
  return { calls, context };
}

for (const browser of ['chromium', 'firefox']) {
  test(`${browser}: toolbar opens settings and weather messaging preserves response channel`, async () => {
    const { calls } = background(browser);
    calls.click();
    assert.equal(calls.opened, 1);
    assert.equal(calls.message({ type: 'unrelated' }, {}, () => assert.fail()), false);
    const response = await new Promise(resolve => {
      assert.equal(calls.message({ type: 'get-weather', latitude: 51.5, longitude: -0.1, temperatureUnit: 'fahrenheit' }, {}, resolve), true);
    });
    assert.deepEqual(plain(response), { ok: true, data: { current: { temperature_2m: 20 } } });
    assert.equal(calls.fetches[0].searchParams.get('temperature_unit'), 'fahrenheit');
    assert.equal(calls.fetches[0].searchParams.get('latitude'), '51.5');
  });
}

test('Firefox refuses weather traffic when location consent is denied or revoked', async () => {
  const { calls, context } = background('firefox', false);
  await assert.rejects(context.NewTabWeatherConsent.request(), /Allow location sharing/);
  assert.deepEqual(calls.requests, [{ data_collection: ['locationInfo'] }]);
  const response = await new Promise(resolve => calls.message({ type: 'get-weather', latitude: 51, longitude: 0 }, {}, resolve));
  assert.equal(response.ok, false);
  assert.match(response.error, /Allow location sharing/);
  assert.equal(calls.fetches.length, 0);
});

test('Chromium does not request Firefox-only data permissions', async () => {
  const { calls, context } = background('chromium', false);
  await context.NewTabWeatherConsent.request();
  await context.NewTabWeatherConsent.check();
  assert.equal(calls.requests.length, 0);
});

test('both builds contain shared pages, helper dependencies and separate backgrounds', () => {
  execFileSync(process.execPath, [path.join(root, 'scripts/build.mjs')]);
  const manifests = [];
  for (const browser of ['chromium', 'firefox']) {
    const output = path.join(root, 'dist', browser);
    const manifest = JSON.parse(fs.readFileSync(path.join(output, 'manifest.json'), 'utf8'));
    manifests.push(manifest);
    const entries = [...(manifest.background.scripts || [manifest.background.service_worker])];
    for (const page of [manifest.options_page, manifest.chrome_url_overrides.newtab]) {
      entries.push(page);
      const html = fs.readFileSync(path.join(output, page), 'utf8');
      entries.push(...Array.from(html.matchAll(/(?:src|href)="([^"#]+)"/g), match => match[1]));
      assert.ok(html.indexOf('src="extension-api.js"') < html.indexOf(`src="${page.replace('.html', '.js')}"`));
    }
    for (const entry of new Set(entries)) {
      assert.deepEqual(fs.readFileSync(path.join(output, entry)), fs.readFileSync(path.join(root, 'src', entry)));
    }
    assert.equal(fs.existsSync(path.join(output, 'node_modules')), false);
  }
  assert.equal(manifests[0].version, manifests[1].version);
  assert.equal(manifests[0].background.scripts, undefined);
  assert.equal(manifests[0].browser_specific_settings, undefined);
  assert.equal(manifests[1].background.service_worker, undefined);
  assert.deepEqual(manifests[1].browser_specific_settings.gecko.data_collection_permissions.optional, ['locationInfo']);
});
