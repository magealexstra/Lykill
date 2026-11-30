# Quickstart & Development Guide: Running Lykill

This guide describes how to launch and develop Lykill, a pure client-side CAD engine and studio for parametric ergonomic mechanical keyboards.

---

## 1. System Overview

Lykill is a 100% client-side application. The entire kinematics solver, parametric lofter, perimeter relaxation engine, and Google Manifold 3D solid modeling kernel run directly in the browser webview via TypeScript, Three.js, and WebAssembly (WASM). There are no backend daemons, external Python runtimes, or IPC servers required.

| Component | Technology | Port / Endpoint | Description |
| :--- | :--- | :--- | :--- |
| **Frontend UI & CAD Engine** | Vite, React 18, Three.js / R3F, Manifold WASM | `http://localhost:5174/` | Interactive 3D viewport, real-time solid modeling, kinematic solvers, and export tools |

---

## 2. Launching Development Server

Ensure your working directory is the `ui` directory:

```bash
cd ui
npm run dev
```

The UI dev server will launch at:
[http://localhost:5174/](http://localhost:5174/)

It listens on every network interface (`host: true` in `ui/vite.config.ts`), so other machines on your network can
reach it, its save endpoints included. Set `host` to `false` there to keep it to your own machine.

---

## 3. Testing and Building

All verification, testing, and production builds are executed via `npm` in the `ui` directory:

### Run the Checks
```bash
cd ui
npm run gate
```

### Compile Production Build
```bash
cd ui
npm run build        # the repository version
npm run build:site   # the site version: static files, no save
```

### Preview Production Build
```bash
cd ui
npm run preview
```

The built copy is served at [http://localhost:5177/](http://localhost:5177/). A built copy has no dev server behind
it, so the repository version's Save buttons write only under `npm run dev`.

---

## 4. Desktop Tauri Development (Planned)

A desktop build, a Tauri v2 wrapper round the same app, is planned and not released. Its configuration is in
`src-tauri/`, and the wrapper can be started for development:

```bash
cd ui
npm run tauri:dev
```

For full desktop packaging and installer build instructions, refer to [DESKTOP_TAURI_GUIDE.md](DESKTOP_TAURI_GUIDE.md).

---

## 5. Troubleshooting & Common Issues

1. **Port 5174 already in use**:
   - Find the process listening on the port: `ss -ltnp | grep 5174` (its `pid=` is at the end of the line)
   - Stop that one process: `kill <pid>`
   - The dev server does not move to another port: it stops and says the port is taken.
2. **Missing or Outdated Dependencies**:
   - Run `npm install` inside the `ui/` directory.
