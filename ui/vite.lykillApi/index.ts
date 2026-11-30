/**
 * The lykill dev channel: a shell drives and reads the running app through the
 * dev server. DEV ONLY: registered from `configureServer`, so a build has none of it; the app side is
 * `src/dev/lykillApi/`, installed behind `import.meta.env.DEV`. The server listens on the LAN (`host: true`); no
 * token (a dev channel).
 *
 *   GET  /api/lykill/state     the store's settings as JSON (the app answers it as the `state` command)
 *   POST /api/lykill/command   { name, args }: queued; the reply is the app's result, or { timeout: true } after 10 s
 *   GET  /api/lykill/poll      the app's long-poll: { command } when one is queued, or {} after 30 s
 *   POST /api/lykill/result    { id, result }: the app's outcome of a command
 *   POST /api/lykill/pose      the app's pose block (text); the server keeps the last one in memory
 *   POST /api/lykill/log       the app's log (text); likewise
 *   GET  /api/lykill/pose      text/plain, the last posted; 404 before any
 *   GET  /api/lykill/log       likewise
 *   POST /api/lykill/shot      the app's viewport as a PNG data URL (the `shot` command); the server keeps the last
 *   GET  /api/lykill/shot      image/png, the last posted; 404 before any
 *   POST /api/lykill/bake      { sourceId, id, name?, seats }: a board file whose stored pose is the source board's keys
 *                              as the app drew them (the app's `bake` command posts it; `vite.lykillApi.bake.ts`)
 * The commands the app answers besides the setters: `nudge <dx> <dy> <dz>` (the selected keys moved, mm), `state`, `collisions`, `parts`, `case`, `shot`, `sendPose`,
 * `sendLog`, `stage <walls|hardware> <on|off>` (the case stage pills), `setLayout <language> [arrangement]` (the keymap
 * overlay's dropdowns), `keymap` (the open board's keymap with each cap's legend), `board` (the board store's load state),
 * `addPart <kind:type> <halves> [body]` (the picker's Add), `setHoleBuilt <side> <njosn> on|off`, `addHole <side> <njosn> on|off`, `marks on|off` and
 * `tab <id>`, `socket <id>` (the socket strip), `undo`, `camera` (the orbit target), `preset <view>`, `zoom <in|out|home|state>`,
 * `pane [studio|viewport]`, `zones <left|right>` (the Marks' zones of a half), `dots [on|off]`, `pickDot` and `dot` (the fingertip
 * dots) (`src/dev/lykillApi/lykillApi.commands.ts`).
 */

export { registerLykillApi } from './vite.lykillApi.register';
