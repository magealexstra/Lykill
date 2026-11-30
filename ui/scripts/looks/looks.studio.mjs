/**
 * looks.studio -- one test for each look of the studio that the dev API cannot reach, in a desktop headless
 * browser on the running dev server: undo and redo, a project's save and load, the board dropdown, the socket
 * variants, five studio tabs following the store both ways, and the export.
 *
 *   npm run looks:studio            (APP_URL=http://localhost:5175/ to read another server)
 *
 * Each test prints PASS or FAIL with what it read. A browser run waits for the user's go each time.
 */
/* global console, document, setTimeout */
import { closeApp, openApp } from './looks.browser.mjs';

const app = await openApp();
const { page, run, store, tab } = app;

const verdict = (name, pass, detail) => console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
// Everything the pane shows: its markup (text, classes, styles) and each input's live value.
const paneState = () => page.evaluate(() => {
  const pane = document.querySelector('aside');
  const inputs = [...pane.querySelectorAll('input,select,textarea')].map((x) => `${x.type}:${x.type === 'checkbox' ? x.checked : x.value}`).join(',');
  return pane.innerHTML + '##' + inputs;
});
const paneText = () => page.evaluate(() => document.querySelector('aside').innerText.replace(/\n+/g, ' | '));

// ---------- 1. the header's undo and redo ----------
{
  const btn = (t) => page.evaluate((title) => {
    const x = document.querySelector(`button[title^="${title}"]`);
    return x ? !x.disabled : null;
  }, t);
  const before = await store((S) => ({ past: S.getState().past.length, draft: S.getState().draftAngle }));
  const undo0 = await btn('Undo');
  await store((S, v) => S.getState().updateParams({ draftAngle: v }), before.draft + 2);
  await page.waitForTimeout(600);
  let mid = await store((S) => ({ past: S.getState().past.length, draft: S.getState().draftAngle }));
  if (mid.past === before.past) {
    await store((S, v) => { S.getState().pushSnapshot(); S.getState().updateParams({ draftAngle: v }); }, before.draft + 3);
    await page.waitForTimeout(600);
    mid = await store((S) => ({ past: S.getState().past.length, draft: S.getState().draftAngle }));
  }
  const undo1 = await btn('Undo');
  await page.click('button[title^="Undo"]').catch(() => {});
  await page.waitForTimeout(600);
  const afterUndo = await store((S) => ({ draft: S.getState().draftAngle, future: S.getState().future.length }));
  const redo1 = await btn('Redo');
  await page.click('button[title^="Redo"]').catch(() => {});
  await page.waitForTimeout(600);
  const afterRedo = await store((S) => S.getState().draftAngle);
  const undo2 = await btn('Undo');
  const pass = undo0 === false && undo1 === true && afterUndo.draft === before.draft && redo1 === true && afterRedo === mid.draft && undo2 === true;
  verdict('undo and redo', pass, `undo button ${undo0} -> ${undo1}; draft ${before.draft} -> ${mid.draft} -> undo ${afterUndo.draft} -> redo ${afterRedo}; redo button lit after undo: ${redo1}`);
  await store((S, v) => S.getState().updateParams({ draftAngle: v }), before.draft);
}

// ---------- 2. the project's save and load ----------
{
  const r = await page.evaluate(async () => {
    const { useProjectStore: P } = await import('/src/stores/projectStore.ts');
    const { useKeyboardStore: S } = await import('/src/stores/keyboardStore/index.ts');
    const out = {};
    P.getState().setProjectName('Look Test');
    await new Promise((res) => setTimeout(res, 400));
    out.nameShown = [...document.querySelectorAll('button,input')].some((x) => (x.innerText || x.value || '').includes('Look Test'));
    const wall0 = S.getState().wallThicknessMm;
    S.getState().updateParams({ wallThicknessMm: wall0 + 0.7 });
    await new Promise((res) => setTimeout(res, 400));
    out.dirtyAfterEdit = P.getState().isDirty;
    const file = JSON.parse(JSON.stringify(P.getState().serializeProject()));
    out.fileKeys = Object.keys(file);
    const state = file.state ?? file.keyboard ?? file.data ?? {};
    out.savedFields = Object.keys(state).length;
    out.savedWall = state.wallThicknessMm;
    P.getState().markClean();
    out.cleanAfterSave = P.getState().isDirty === false;
    S.getState().updateParams({ wallThicknessMm: wall0 + 2.1, draftAngle: 9 });
    await new Promise((res) => setTimeout(res, 300));
    let loadError = null;
    try { P.getState().hydrateProject(file); } catch (e) { loadError = String(e.message || e); }
    const dirtyRightAfter = P.getState().isDirty;
    await new Promise((res) => setTimeout(res, 800));
    out.dirtyRightAfter = dirtyRightAfter;
    out.loadError = loadError;
    out.dirtyAtOnce = P.getState().isDirty;
    out.wallAfterLoad = S.getState().wallThicknessMm;
    out.wallSaved = wall0 + 0.7;
    out.nameAfterLoad = P.getState().projectName;
    out.dirtyAfterLoad = P.getState().isDirty;
    out.formatVersion = file.formatVersion;
    S.getState().updateParams({ wallThicknessMm: wall0 });
    return out;
  });
  const pass = r.nameShown && r.dirtyAfterEdit && r.cleanAfterSave && !r.loadError && Math.abs(r.wallAfterLoad - r.wallSaved) < 1e-9
    && r.nameAfterLoad === 'Look Test' && r.dirtyAfterLoad === false;
  verdict('project save and load', pass, `name shown ${r.nameShown}; dirty after an edit ${r.dirtyAfterEdit}; clean after save ${r.cleanAfterSave}; `
    + `file keys [${r.fileKeys.join(',')}] format ${r.formatVersion}, ${r.savedFields} saved fields; wall saved ${r.wallSaved} -> after load ${r.wallAfterLoad}; `
    + `name after load "${r.nameAfterLoad}"; unsaved flag right after the load ${r.dirtyRightAfter}, 0.8 s later ${r.dirtyAfterLoad}; load error ${r.loadError}`);
}

// ---------- 3. the board dropdown ----------
{
  await tab('Matrix');
  const badge = (await paneText()).match(/KEYBOARD \| (.*?\[Split\]|.*?\]) \|/)?.[1] ?? (await paneText()).slice(0, 200);
  const opened = await page.evaluate(() => {
    const pane = document.querySelector('aside');
    const trigger = [...pane.querySelectorAll('button')].find((x) => /Lily58 Pro/.test(x.innerText));
    trigger?.click();
    return Boolean(trigger);
  });
  await page.waitForTimeout(900);
  const rowsNow = () => page.evaluate(() => {
    const search = document.querySelector('input[name$="_search"]') ?? document.querySelector('aside input[type="text"], aside input[type="search"]');
    if (!search) return { hasSearch: false, rows: 0, first: [], inputs: [...document.querySelectorAll('input')].map((x) => x.type + ':' + x.name).join(',') };
    let box = search.parentElement;
    const long = (el) => [...el.querySelectorAll('button')].map((x) => x.innerText.replace(/\n+/g, ' | ').trim()).filter((t) => t.length > 12);
    while (box && box.tagName !== 'ASIDE' && long(box).length < 4) box = box.parentElement;
    const rows = box ? long(box) : [];
    return { hasSearch: true, rows: rows.length, first: rows.slice(0, 2), name: search.name };
  });
  const list = await rowsNow();
  let filtered = null;
  if (list.hasSearch) {
    const sel = list.name ? `input[name="${list.name}"]` : 'aside input[type="text"]';
    await page.fill(sel, 'corne');
    await page.waitForTimeout(700);
    filtered = (await rowsNow()).rows;
    await page.fill(sel, '');
    await page.keyboard.press('Escape');
  }
  const pass = opened && list.hasSearch && list.rows > 3 && filtered !== null && filtered < list.rows && /Key\]/.test(badge);
  verdict('board dropdown', pass, `badge "${badge.slice(0, 120)}"; opened ${opened}; search box ${list.hasSearch}${list.inputs ? ' (inputs: ' + list.inputs + ')' : ''}; ${list.rows} entries, search "corne" leaves ${filtered}; an entry: "${(list.first[0] || '').slice(0, 120)}"`);
  await page.mouse.click(1200, 500);
  await page.waitForTimeout(400);
}

// ---------- 4. the socket variant ----------
{
  const r = await page.evaluate(async () => {
    const sv = await import('/src/data/socketVariants.ts');
    const { useKeyboardStore: S } = await import('/src/stores/keyboardStore/index.ts');
    // The picker's own board-wide socket write; a socket the standard does not take is never offered, so it is skipped.
    const start = S.getState().socketVariant;
    const sw = S.getState().switchType;
    const ids = (sv.SOCKET_VARIANT_OPTIONS ?? []).map((o) => o.id).filter((id) => sv.isSocketVariantCompatible(id, sw));
    const rows = [];
    for (const id of ids) {
      S.getState().updateParams({ socketVariant: id });
      await new Promise((res) => setTimeout(res, 1200));
      const now = S.getState().socketVariant;
      let h;
      try { h = sv.resolveSocketModelHeightMm(now, sw); } catch (e) { h = 'throws ' + String(e.message).slice(0, 60); }
      rows.push(`${id}${now === id ? '' : ' (kept ' + now + ')'}: ${typeof h === 'number' ? h.toFixed(2) + ' mm' : h}`);
    }
    S.getState().updateParams({ socketVariant: start });
    await new Promise((res) => setTimeout(res, 800));
    return { start, sw, rows, back: S.getState().socketVariant };
  });
  const col = await run('collisions');
  const pass = r.rows.length > 0 && r.rows.every((x) => !/throws|null|undefined/.test(x)) && r.back === r.start && col.validated === true;
  verdict('socket variant', pass, `switch ${r.sw}, from ${r.start}; ${r.rows.join('; ')}; back to ${r.back}; the viewport still validates: ${col.validated}`);
}

// ---------- 5. the studio tabs follow the store, both ways ----------
{
  const cases = [
    ['Walls', 'draftAngle', (v) => v + 2],
    ['Base', 'baseplateScrewSize', (v) => (v === 'M3' ? 'M2' : 'M3')],
    ['Matrix', 'boardHalves', (v) => (v === 'left' ? 'both' : 'left')],
    ['Export', 'parts', (v) => (v.length > 0 ? [] : [{ id: 'mcu_1', kind: 'mcu', type: 'nice_nano', halves: 'both', mount: 'top', components: 'up', cut: true }])],
  ];
  for (const [label, field, change] of cases) {
    await tab(label);
    const v0 = await store((S, f) => S.getState()[f], field);
    const s0 = await paneState();
    const v1 = change(v0);
    await store((S, [f, v]) => S.setState({ [f]: v }), [field, v1]);
    await page.waitForTimeout(700);
    const s1 = await paneState();
    await store((S, [f, v]) => S.setState({ [f]: v }), [field, v0]);
    await page.waitForTimeout(700);
    const s2 = await paneState();
    verdict(`tab ${label}`, s1 !== s0 && s2 === s0, `${field} ${JSON.stringify(v0)} -> ${JSON.stringify(v1)}: the pane ${s1 !== s0 ? 'changed' : 'DID NOT CHANGE'}; set back: the pane ${s2 === s0 ? 'returned exactly' : 'DID NOT RETURN'}`);
  }
}

// ---------- 6. the export ----------
{
  await run('stage', ['hardware', 'on']);
  for (let i = 0; i < 80; i++) {
    await page.waitForTimeout(1500);
    const c = await run('case');
    const sides = ['left', 'right'].map((h) => c[h]?.shown).filter(Boolean);
    if (sides.length && sides.every((s) => !s.building && (s.stage === 'hardware' || s.failed))) break;
  }
  await tab('Export');
  const board = (await run('state')).boardId;
  const dl = page.waitForEvent('download', { timeout: 120000 }).catch(() => null);
  const clicked = await page.evaluate(() => {
    const pane = document.querySelector('aside');
    const x = [...pane.querySelectorAll('button')].find((y) => /STL Binary Mesh Archive/.test(y.innerText));
    x?.click();
    return Boolean(x);
  });
  await page.waitForTimeout(2500);
  // The first export of a board with no controller picked asks first: take its bypass and go on.
  const dialog = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"]');
    if (!d) return null;
    const text = d.innerText.replace(/\n+/g, ' | ').slice(0, 260);
    const box = d.querySelector('input[type="checkbox"]');
    if (box && !box.checked) box.click();
    return text;
  });
  if (dialog) {
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const d = document.querySelector('[role="dialog"]');
      const go = [...d.querySelectorAll('button')].find((y) => /export/i.test(y.innerText) && !y.disabled) ?? [...d.querySelectorAll('button')].filter((y) => !y.disabled).pop();
      go?.click();
    });
  }
  const got = await dl;
  const name = got ? got.suggestedFilename() : null;
  const status = (await paneText()).match(/(Nothing was exported[^|]*|Exported[^|]*|export[^|]*failed[^|]*)/i)?.[1] ?? '';
  verdict('export', name === `lykill_${board}_stl_bundle.zip`, `button found ${clicked}; dialog: ${dialog ? '"' + dialog + '"' : 'none'}; file "${name}" (expected "lykill_${board}_stl_bundle.zip") ${status}`);
}

await closeApp(app);
