/**
 * dead.areas.mjs -- how `npm run dead` groups and filters what knip reports: the dead code tracker's areas
 * (one section each, matched in order by path prefix from `ui/`) and the items
 * kept on purpose, which are never listed.
 *
 * Strictly zero emojis.
 */

/** The tracker's areas, first match wins; the last takes everything else. */
export const AREAS = [
  {
    name: '1. The welled engine',
    prefixes: ['sculpted', 'boardWellPose', 'fingerColumnKinematics', 'kinematics', 'adjacencySolver', 'manifold']
      .map((dir) => `src/components/viewport/${dir}/`),
  },
  {
    name: '2. The flat engine and the case',
    prefixes: ['flat', 'shell', 'CaseMeshRenderer', 'enclosure', 'mountToWall', 'hardwareGauge']
      .map((dir) => `src/components/viewport/${dir}/`),
  },
  { name: '3. The canvas and the rest of the viewport', prefixes: ['src/components/viewport/'] },
  { name: '4. The studio UI and the app shell', prefixes: ['src/components/', 'src/App.tsx', 'src/main.tsx'] },
  { name: '5. Stores, data, types, services, scripts', prefixes: [''] },
];

/** Kept on purpose (the tracker's table): an export by its name and file, a dependency by its name. */
export const KEPT = [
  { name: 'isRemovedNativeSwitch', file: 'src/stores/keyboardStore/keyboardStore.offPcbSwitches.ts' },
  { name: 'BURYANOV_TABLE_I', file: 'src/data/handKinematics/handKinematics.buryanov.ts' },
  { name: 'DEFAULT_TYPING_ROM_DEG', file: 'src/data/handKinematics/handKinematics.typingRom.ts' },
  { name: 'PLACEHOLDER_THUMB_REST_POSE_DEG', file: 'src/data/handKinematics/handKinematics.typingRom.ts' },
  { name: 'DEFAULT_THUMB_COMFORT_ARCS_DEG', file: 'src/data/handKinematics/handKinematics.typingRom.ts' },
  { name: '@tauri-apps/api', file: 'package.json' },
  { name: '@tauri-apps/plugin-shell', file: 'package.json' },
];
