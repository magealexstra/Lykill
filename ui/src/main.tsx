import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './styles/index.css';
import { installLogCapture } from './components/viewport/validation/logReadout/logReadout.capture';
import { appendLog } from './stores/logStore';
import { catalogWarningLines } from './data/peripheralCatalog';
import { openLaunchBoardAtRandom } from './stores/keyboardStore/keyboardStore.launch';
import { configureTextBuilder } from 'troika-three-text';

installLogCapture();
// The keycap legends' text is laid out in the page, not in the worker the renderer would otherwise start from a
// script it writes (a blob: address, which the site's policy then would have to allow).
configureTextBuilder({ useWorker: false });
// A part folder that is not whole is left out of the catalog: named in the log at start, one line a folder.
for (const message of catalogWarningLines()) appendLog({ level: 'warn', source: 'engine', message });

if (import.meta.env.DEV) void import('./dev/lykillApi').then((api) => api.installLykillApi()); // the dev channel

// Every launch opens a board drawn at random from the catalog; nothing is restored at page load.
openLaunchBoardAtRandom();

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
