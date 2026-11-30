/**
 * looks.browser -- the shared start of every look script: a desktop headless Chromium on the running dev server,
 * and the three ways a script reaches into the page.
 *
 * The scripts drive the app INSIDE the page: the dev API's own command table (`run`) and the stores (`store`),
 * both by a dynamic import of the page's modules. The dev server's command queue is not used, so an app open on
 * another device is not disturbed.
 *
 * `APP_URL` names the server (default `http://localhost:5174/`). To compare a build before and after a change,
 * serve the older commit from a working tree on another port and run the same script against each.
 *
 * A fresh page opens the default board in FLAT mode: a welled look sets the mode on the store first.
 *
 * Not a command itself; imported by the look scripts.
 */
/* global process, console, document */
import { chromium } from 'playwright';

export const APP_URL = process.env.APP_URL || 'http://localhost:5174/';

/** Opens the app and waits for its viewport. Page and console errors are collected in `errors`. */
export async function openApp({ width = 1600, height = 1000 } = {}) {
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 240)));
  page.on('crash', () => errors.push('PAGE CRASHED'));
  page.on('console', (m) => {
    const text = m.text();
    if (m.type() === 'error' && !/WebSocket|\[vite\]|your current setup|\(browser\)/.test(text)) errors.push('console: ' + text.slice(0, 240));
  });
  await page.goto(APP_URL, { waitUntil: 'load', timeout: 120000 });
  await page.waitForSelector('canvas', { timeout: 120000 });
  await page.waitForTimeout(5000);

  /** A dev API command, run by the page's own command table. */
  const run = (name, args = []) => page.evaluate(async ([n, a]) => {
    const m = await import('/src/dev/lykillApi/lykillApi.commands.ts');
    return m.runCommand({ id: 0, name: n, args: a });
  }, [name, args]);

  /** `fn(useKeyboardStore, arg)` run in the page; `fn` is sent as text, so it reads nothing from this file. */
  const store = (fn, arg) => page.evaluate(async ([src, a]) => {
    const m = await import('/src/stores/keyboardStore/index.ts');
    return new Function('S', 'a', `return (${src})(S, a)`)(m.useKeyboardStore, a);
  }, [fn.toString(), arg]);

  /** Clicks the studio pane's tab of that label. */
  const tab = async (label) => {
    await page.evaluate((l) => {
      const pane = document.querySelector('aside');
      [...pane.querySelectorAll('button')].find((x) => x.innerText.trim() === l)?.click();
    }, label);
    await page.waitForTimeout(900);
  };

  return { browser, page, errors, run, store, tab };
}

/** Prints the collected page errors and closes the browser. */
export async function closeApp({ browser, errors }) {
  console.log('--- page errors ---');
  console.log(errors.slice(0, 12).join('\n') || 'none');
  await browser.close();
}
