# Lykill Desktop Application & Tauri v2 Architecture Guide

This document explains the architecture, setup requirements, and build process for running Lykill as a standalone native desktop application using **Tauri v2**.

**Status:** planned, not released. The desktop build is not part of a release yet; what follows describes the wrapper as it is configured in `src-tauri/`.

---

## 1. System Architecture

Lykill Desktop uses a lightweight native wrapper architecture:

```mermaid
flowchart TB
    subgraph Host ["OS Desktop Window"]
        subgraph TauriApp ["Tauri v2 Application (Rust Core)"]
            Main["Native Window & Menus (WebKitGTK / WebView2)"]
            Plugins["Tauri Plugins (Dialogs, File System, App Lifecycle)"]
        end

        subgraph Frontend ["Embedded Webview (React + Three.js + WASM)"]
            Viewport["3D CAD Viewport (R3F + WebGL)"]
            Kernel["Google Manifold WASM (Solid Modeling & CSG Kernel)"]
            Kinematics["Kinematic Solvers & Procedural Lofters"]
            State["Zustand State & Parameter Controls"]
        end
    end

    Main --> Frontend
    Plugins <-->|"Native IPC"| Frontend
    State --> Viewport
    Viewport <--> Kernel
    Viewport <--> Kinematics
```

* **Frontend & CAD Kernel:** Compiled React 18, Three.js, React Three Fiber, Google Manifold WASM, and Tailwind UI (`ui/dist`). The entire CAD engine runs directly in the webview, executing solid modeling CSG boolean operations, SE(3) kinematic transforms, and procedural mesh generation in WebAssembly at native speeds.
* **Desktop Wrapper:** Tauri v2 in `src-tauri/`, providing native OS window frames, menu bars, native file dialogs, and direct local filesystem export capabilities.
* **Zero External Daemons:** Tauri v2 directly hosts the webview containing the complete client-side Manifold-WASM CAD engine, eliminating external processes, background Python servers, and IPC/WebSocket complexity entirely.

---

## 2. Prerequisites & Toolchain Setup

When you are ready to compile the desktop binary, install the following tools:

### A. Rust Toolchain
Install the official Rust compiler and Cargo:
```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
```

### B. System Dependencies (Linux)

#### Ubuntu / Debian:
```bash
sudo apt update
sudo apt install -y \
  libwebkit2gtk-4.1-dev \
  build-essential \
  curl \
  wget \
  file \
  libxdo-dev \
  libssl-dev \
  libayatana-appindicator3-dev \
  librsvg2-dev
```

#### Fedora / RHEL:
```bash
sudo dnf install -y \
  webkit2gtk4.1-devel \
  openssl-devel \
  curl \
  wget \
  libappindicator-gtk3-devel \
  librsvg2-devel
```

#### Arch Linux:
```bash
sudo pacman -S --needed \
  webkit2gtk-4.1 \
  base-devel \
  curl \
  wget \
  openssl \
  libappindicator-gtk3 \
  librsvg
```

---

## 3. Standalone Client-Side Architecture (No Sidecar Required)

Because Lykill operates as a 100% pure client-side application running Google Manifold WebAssembly directly in the webview, external sidecar binaries and PyInstaller packaging are **completely eliminated**:

* **No Sidecar Binaries:** There is no need to freeze or compile external Python executables, manage target triples, or bundle auxiliary daemons.
* **Zero IPC Latency:** CAD operations and 3D mesh updates happen in-memory within the webview process via WASM, providing immediate 60fps interaction without socket serialization overhead.
* **Lean Distribution:** The packaged application contains only the lightweight Rust Tauri runtime and the bundled web application assets, drastically reducing bundle size and installation complexity.

---

## 4. Tauri Scaffolding Configuration Structure

The project includes the following configured desktop files:

```text
lykill/
|-- src-tauri/
|   |-- Cargo.toml                  # Tauri v2 dependencies and desktop crate manifest
|   |-- tauri.conf.json             # Window config, frontend dist path, and bundle metadata
|   |-- build.rs                    # Tauri v2 build pipeline hook
|   |-- capabilities/
|   |   \-- default.json            # Tauri v2 security capabilities
|   \-- src/
|       |-- main.rs                 # Binary entrypoint
|       \-- lib.rs                  # Application builder & native lifecycle hooks
\-- ui/
    \-- package.json                # Tauri v2 npm scripts and @tauri-apps dependencies
```

### Key Configuration Breakdown

* **`src-tauri/tauri.conf.json`**:
  * Points `beforeDevCommand` to run Vite (`npm --prefix ../ui run dev`).
  * Points `frontendDist` to `../ui/dist` for production releases.
  * Configures native application window properties (1440x900 default, dark theme).
* **`src-tauri/capabilities/default.json`**:
  * Configures desktop window permissions and security policies.
* **`src-tauri/src/lib.rs`**:
  * Sets up the Tauri runtime, native plugins, and application lifecycle.

---

## 5. Development & Build Commands

Once the Rust toolchain is installed:

### Running in Development Mode
```bash
# From the ui directory:
cd ui
npm run tauri:dev

# Or using cargo directly from the project root:
cargo tauri dev
```
In development mode:
1. Tauri starts Vite at `http://localhost:5174`.
2. Tauri opens the desktop window pointing to the dev server with hot module reloading (HMR).
3. The client-side CAD engine runs natively in the webview with zero external dependencies.

### Building Production Installers
```bash
# From the ui directory:
cd ui
npm run tauri:build
```
This builds:
* **Linux:** `.deb` package and `.AppImage` standalone binary in `src-tauri/target/release/bundle/`.
* **Windows:** `.msi` and `.exe` installers.
* **macOS:** `.dmg` and `.app` bundles.
