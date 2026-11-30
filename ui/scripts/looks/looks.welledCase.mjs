/**
 * looks.welledCase -- a welled board built through Hardware in a desktop headless browser, with the changes that
 * stress the welled workers: two tent changes, a switch to another board and back, a tent change after the return.
 * The headless plate check builds neither the welled baseplate nor anything a hook decides; this does.
 *
 *   npm run looks:welled            (APP_URL=http://localhost:5175/ to read another server)
 *
 * Each step prints one line a half: the engine, the stage reached, whether it is still building or failed, and
 * the failure kinds. Run it on two servers to compare a build before and after a change: the lines should match.
 * A browser run waits for the user's go each time.
 */
/* global console */
import { closeApp, openApp } from './looks.browser.mjs';

const WELLED_BOARD = 'chocofi-handwired';
const OTHER_BOARD = 'ferris-sweep';

const app = await openApp({ width: 1400, height: 900 });
const { page, run, store } = app;

const t0 = Date.now();
const at = () => `${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s`;

const workerLog = () => page.evaluate(async () => {
  const m = await import('/src/stores/logStore.ts');
  return m.useLogStore.getState().entries
    .filter((e) => e.level === 'error' || e.source === 'worker')
    .map((e) => `${e.level} ${e.source} ${e.message}`.slice(0, 200));
});

/** A fresh page opens flat: put the board in welled mode at tent 12. */
const welled = async (label) => {
  const before = (await run('state')).engine;
  if (before === 'flat') {
    await store((S) => {
      S.getState().setErgonomicMode('ergonomic');
      S.getState().updateParams({ ergonomicsTentingDeg: 12 });
    });
    await page.waitForTimeout(3000);
  }
  console.log(`${at()} ${label}: engine ${before} -> ${(await run('state')).engine}`);
};

const brief = (c) => ['left', 'right'].map((h) => {
  const s = c[h]?.shown;
  if (!s) return `${h}: none`;
  return `${h}: ${s.engine} ${s.stage}${s.building ? ' building' : ''}${s.failed ? ' FAILED' : ''}`
    + ` [${(c[h].failures ?? []).map((f) => (f.kind === 'baseplate_fit' ? (f.message.match(/shares [0-9.]+ mm3/)?.[0] ?? f.kind) : f.kind)).join(',')}]`;
}).join(' / ');

/** Waits until both halves stand at `wantStage` (or failed) and nothing is building, then reads the case. */
async function settle(label, wantStage, limitS = 240) {
  const start = Date.now();
  let c = null;
  for (;;) {
    await page.waitForTimeout(1500);
    c = await run('case');
    const sides = ['left', 'right'].map((h) => c[h]?.shown).filter(Boolean);
    const busy = sides.some((s) => s.building);
    const there = sides.length > 0 && sides.every((s) => s.stage === wantStage || s.failed);
    if (!busy && there) break;
    if ((Date.now() - start) / 1000 > limitS) { console.log(`${at()} ${label}: NOT SETTLED after ${limitS}s`); break; }
  }
  const took = ((Date.now() - start) / 1000).toFixed(0);
  // A second read after a wait: the right half is built again once the left's bosses are known.
  await page.waitForTimeout(8000);
  c = await run('case');
  console.log(`${at()} ${label}: ${brief(c)} (${took}s)`);
  return c;
}

const step = async (label, name, args) => {
  const r = await run(name, args);
  if (r?.error) console.log(`${at()} ${label}: ERROR ${r.error}`);
};

console.log(`${at()} page up; state: ${JSON.stringify(await run('state'))}`);

await step('load the welled board', 'loadBoard', [WELLED_BOARD]);
await page.waitForTimeout(6000);
await welled('welled mode');
await step('hardware on', 'stage', ['hardware', 'on']);
await settle(`1 ${WELLED_BOARD} hardware`, 'hardware');

await step('tent 16', 'setTent', ['16']);
await page.waitForTimeout(2500);
await settle(`2 ${WELLED_BOARD} tent 16`, 'hardware');

await step('tent 12', 'setTent', ['12']);
await page.waitForTimeout(2500);
await settle(`3 ${WELLED_BOARD} tent 12`, 'hardware');

await step('load the other board', 'loadBoard', [OTHER_BOARD]);
await page.waitForTimeout(6000);
await step('walls on', 'stage', ['walls', 'on']);
await settle(`4 ${OTHER_BOARD} walls`, 'walls');

await step('load the welled board again', 'loadBoard', [WELLED_BOARD]);
await page.waitForTimeout(6000);
await welled('welled mode on the return');
await step('hardware on', 'stage', ['hardware', 'on']);
await settle(`5 ${WELLED_BOARD} hardware again`, 'hardware');

await step('tent 13', 'setTent', ['13']);
await page.waitForTimeout(2500);
await settle(`6 ${WELLED_BOARD} tent 13 after the return`, 'hardware');

console.log('--- worker and error lines in the app log ---');
console.log((await workerLog()).join('\n') || 'none');
await closeApp(app);
