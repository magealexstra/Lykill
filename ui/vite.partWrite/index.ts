/**
 * The dev server's part write endpoint: the one path the Part fit card's own Save writes a part's folder through. Dev
 * only: a production build has no server to answer it.
 *
 *   POST /api/part-write/fit   { partOptionId, boardSeatXMm, boardSeatYMm, boardSeatZMm }
 *                              writes the three figures into the mount block of the option's `dimensions.json`
 *                              (`part.mount`, or the variant's own `part.variants.<variant>.mount`), with a
 *                              `boardSeatSource` line, and nothing else in the file
 *
 * Fit to Mount's figures are the board's seat in its mount, in the mount's file frame (`partFitStore.ts`): x across
 * (new, optional, a folder without it reads 0), y up and z along. The file is changed by line surgery on its own text
 * (`vite.partWrite.text.ts`): its key order, its indentation, its inline arrays and its other numbers are kept as they
 * are. A part with no mount block is refused with the reason in the reply.
 *
 * Safety: writes land only under `assets/peripherals/`, in the `dimensions.json` of the folder the catalog gives the
 * option; the board files are never touched. The catalog's own watcher takes the changed file: the next page load reads
 * the new figures (the page itself holds the catalog it loaded with, so a reload draws them).
 */

export { registerPartWrite } from './vite.partWrite.register';
