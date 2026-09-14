'use strict';

globalThis.NewTabExtension = globalThis.browser ?? globalThis.chrome;

globalThis.NewTabWeatherConsent = (() => {
  const needsConsent = NewTabExtension.runtime.getManifest()
    .browser_specific_settings?.gecko?.data_collection_permissions?.optional
    ?.includes('locationInfo') === true;
  const permission = { data_collection: ['locationInfo'] };
  const deniedMessage = 'Allow location sharing for weather in settings, then try again.';
  return {
    // Call directly from a click or submit handler, before any other awaits.
    async request() {
      if (needsConsent && !await NewTabExtension.permissions.request(permission)) {
        throw new Error(deniedMessage);
      }
    },
    async check() {
      if (needsConsent && !await NewTabExtension.permissions.contains(permission)) {
        throw new Error(deniedMessage);
      }
    }
  };
})();
