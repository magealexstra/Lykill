/**
 * partThumbs.run.mjs -- `npm run parts:thumbs`.
 *
 * Renders every catalog entry the part picker can show (the switches/, encoders/, joysticks/, sockets/ and buttons/ entries
 * of the app's catalog, `src/data/peripheralCatalog.ts`, that have a GLB) to one small PNG saved in the entry's own storehouse
 * folder (`assets/peripherals/<relPath>/thumb.png`). Square, transparent, the part lit plainly from a three-quarter
 * view above and framed to its own bounds. ONE GREY: every model gives up the materials its GLB carries and wears the one
 * neutral material, as the viewport dresses every part in its one part material. Re-run when a part is added; the catalog
 * names the new image (`thumbPath`) the next time Vite builds it.
 *
 * The renderer is Playwright's Chromium (software GL) with three.js, on a private static server (random port).
 * The wall parts (the picker's wall-part kinds, declared by the part folders and read through `src/data/partCatalog.ts`)
 * are rendered one per MODEL, because one storehouse folder holds several options: the option's model to the file its
 * `thumb` names, else `<model name>.thumb.png` beside the model; and each mount (not a rotary part's socket, which has its own folder) to `<mount name>.thumb.png`.
 * An option with no model of its own has none and its card keeps the no-image mark. Pass entry relPaths (or a wall
 * part's model path) as arguments to render only those.
 *
 * Strictly zero emojis.
 */

/* global Buffer, console, process, document, window */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const uiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = path.resolve(uiRoot, '..');
const SIZE = 256;
const THUMB_NAME = 'thumb.png';
const KINDS = ['switches', 'encoders', 'joysticks', 'sockets', 'buttons'];
const PAGE = `<!doctype html><html><body style="margin:0;background:transparent">
<script type="importmap">{"imports":{"three":"/ui/node_modules/three/build/three.module.js","three/addons/":"/ui/node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const SIZE = ${SIZE};
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(SIZE, SIZE);
renderer.setClearColor(0x000000, 0);
document.body.appendChild(renderer.domElement);

const NEUTRAL = new THREE.MeshStandardMaterial({ color: 0x9aa3b2, roughness: 0.65, metalness: 0.05 });

// frame: { up, front } in the model's own axes (the part's declared up from the PCB, and the way its mouth or lever faces,
// where it declares one). The part is turned to stand z up, and about z so that its front faces -y, toward the camera.
window.renderThumb = async (url, frame) => {
  const gltf = await new GLTFLoader().loadAsync(url);
  const scene = new THREE.Scene();
  const part = gltf.scene;
  part.traverse((o) => {
    if (!o.isMesh) return;
    // A GLB exported without normals (the Choc V2 switch) takes no light: compute them.
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    // One grey (see the header): whatever the GLB carries gives way.
    o.material = Array.isArray(o.material) ? o.material.map(() => NEUTRAL) : NEUTRAL;
  });
  if (frame) {
    const standUp = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...frame.up), new THREE.Vector3(0, 0, 1));
    part.quaternion.copy(standUp);
    if (frame.front) {
      const f = new THREE.Vector3(...frame.front).applyQuaternion(standUp);
      if (Math.hypot(f.x, f.y) > 1e-6) {
        part.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2 - Math.atan2(f.y, f.x)));
      }
    }
  }
  scene.add(part);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6b7280, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-0.5, -0.8, 1.2);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.6);
  fill.position.set(1, 0.4, 0.3);
  scene.add(fill);

  // Three-quarter view from above (Z up, mm): azimuth 35 deg off the -Y axis, elevation 35 deg.
  const az = (35 * Math.PI) / 180;
  const el = (35 * Math.PI) / 180;
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
  part.updateMatrixWorld(true);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 5000);
  cam.up.set(0, 0, 1);
  const centre = new THREE.Box3().setFromObject(part, true).getCenter(new THREE.Vector3());
  cam.position.copy(centre).addScaledVector(dir, 1000);
  cam.lookAt(centre);
  cam.updateMatrixWorld(true);

  // Frame to the part's own projected vertices.
  const inv = cam.matrixWorldInverse;
  const v = new THREE.Vector3();
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  part.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv);
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
    }
  });
  const half = (Math.max(maxX - minX, maxY - minY) / 2) * 1.1;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  cam.left = cx - half;
  cam.right = cx + half;
  cam.bottom = cy - half;
  cam.top = cy + half;
  cam.updateProjectionMatrix();

  renderer.render(scene, cam);
  return renderer.domElement.toDataURL('image/png');
};
document.title = 'ready';
</script></body></html>`;

function startServer() {
  const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.html': 'text/html' };
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
    if (urlPath === '/thumb.html') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(PAGE);
      return;
    }
    const full = path.join(repoRoot, urlPath);
    if (!full.startsWith(repoRoot) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'content-type': types[path.extname(full)] ?? 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const loader = await createServer({
  root: uiRoot,
  configFile: path.join(uiRoot, 'vite.scripts.config.ts'),
  logLevel: 'warn',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});
const { PERIPHERAL_CATALOG: catalog } = await loader.ssrLoadModule('/src/data/peripheralCatalog.ts');
const { CATALOG_PART_KINDS: partKinds } = await loader.ssrLoadModule('/src/data/partCatalog.ts');
await loader.close();
// The wall parts' own models and their mounts, from the declared parts, each once. A model in its mount's own axes
// (`modelFrame: 'mount'`, y up from the board's underside) and every mount is stood up (y to z) before the Z-up camera
// sees it; an MCU's model is already z up, and a socket's switch is in the socket's axes (z through the socket, the
// button toward +z), which the camera sees face on as it is. A mount that declares `mounting` is a socket set in the
// faceplate (the power switches', the joystick's) and is in those axes too, its front face toward +z: it stands as drawn,
// where a breakout's mount is turned y to z. `out`: the file the part's `thumb` names, where it names one.
const WALL_PART_MODELS = new Map();
// A part's declared stance, read from its folder's `dimensions.json`: `upFromPcb` (default the frame's own up: +y for a mount
// frame, +z for a board frame) and the first port's `axis` (the way its mouth faces; `portFacts.axis` where the folder declares
// no port profile) where it declares one, both in the model's own axes.
function declaredFrame(glbPath, modelFrame) {
  const file = path.join(repoRoot, path.dirname(glbPath), 'dimensions.json');
  const dims = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const front = (Array.isArray(dims.ports) ? dims.ports[0]?.axis : undefined) ?? dims.portFacts?.axis;
  return { up: dims.upFromPcb ?? (modelFrame === 'mount' ? [0, 1, 0] : [0, 0, 1]), ...(front ? { front } : {}) };
}
for (const option of partKinds.flatMap((kind) => kind.options)) {
  if (option.glbPath) WALL_PART_MODELS.set(option.glbPath, { glb: option.glbPath, frame: option.socket ? undefined : declaredFrame(option.glbPath, option.modelFrame), out: option.thumbPath });
  if (option.mount && !option.socket) WALL_PART_MODELS.set(option.mount.glbPath, { glb: option.mount.glbPath, frame: { up: option.mounting && option.mounting.rule !== 'plateThickness' ? [0, 0, 1] : [0, 1, 0] } });
}
const only = new Set(process.argv.slice(2));
const entries = Object.values(catalog).filter(
  (e) => KINDS.includes(e.relPath.split('/')[0]) && e.glbPath && (only.size === 0 || only.has(e.relPath)),
);
const jobs = [
  ...entries.map((e) => ({ label: e.relPath, glb: e.glbPath, out: path.join(repoRoot, 'assets/peripherals', e.relPath, THUMB_NAME) })),
  ...[...WALL_PART_MODELS.values()].filter((m) => only.size === 0 || only.has(m.glb)).map((m) => ({
    label: m.glb,
    glb: m.glb,
    frame: m.frame,
    out: path.join(repoRoot, m.out ?? m.glb.replace(/\.glb$/, '.thumb.png')),
  })),
];

const server = await startServer();
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
page.on('pageerror', (err) => console.log(`  page error: ${err.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/thumb.html`);
await page.waitForFunction(() => document.title === 'ready');

let written = 0;
let bytes = 0;
const failed = [];
for (const job of jobs) {
  try {
    const dataUrl = await page.evaluate(([url, frame]) => window.renderThumb(url, frame), [job.glb, job.frame ?? null]);
    const png = Buffer.from(dataUrl.split(',')[1], 'base64');
    fs.writeFileSync(job.out, png);
    written += 1;
    bytes += png.length;
    console.log(`  ${job.label}  ${png.length} B`);
  } catch (err) {
    failed.push(job.label);
    console.log(`  FAILED ${job.label}: ${err.message}`);
  }
}
await browser.close();
server.close();
console.log(`partThumbs: ${written} written, ${failed.length} failed, ${bytes} bytes on disk (${jobs.length} images)`);
process.exit(failed.length ? 1 : 0);
