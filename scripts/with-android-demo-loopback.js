const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const resource = 'praktikum_demo_network';
const manifestReference = `@xml/${resource}`;

module.exports = (config) => {
  const usbDemo = process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATOR === 'true'
    && process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST === '127.0.0.1';

  config = withAndroidManifest(config, (mod) => {
    const { $: attributes } = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    const existing = attributes['android:networkSecurityConfig'];
    if (usbDemo) {
      if (existing && existing !== manifestReference) {
        throw new Error('Android demo cannot replace an existing network security config.');
      }
      attributes['android:networkSecurityConfig'] = manifestReference;
    } else if (existing === manifestReference) {
      delete attributes['android:networkSecurityConfig'];
    }
    return mod;
  });

  if (!usbDemo) return config;

  return withDangerousMod(config, ['android', (mod) => {
    const directory = join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, `${resource}.xml`), `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">127.0.0.1</domain>
  </domain-config>
</network-security-config>
`);
    return mod;
  }]);
};
