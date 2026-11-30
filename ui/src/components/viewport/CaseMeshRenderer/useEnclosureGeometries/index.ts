/**
 * The flat engine's enclosure and plate geometry for one half: its build, memoization and Three.js disposal, and the
 * engine each half takes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 *
 * --- Module layout ---
 *
 *   `useEnclosureGeometries.types.ts`         -- UseEnclosureGeometriesProps.
 *   `useEnclosureGeometries.halfEngine.ts`    -- selectHalfEngine and useHalfEngine (which engine builds a half,
 *                                                 from the user's mode).
 *   `useEnclosureGeometries.flatTest.ts`      -- flatPlaneRefusal (the plate's refusal of a key off the plane, with the keys it names).
 *   `useEnclosureGeometries.disposal.ts`      -- disposeBufferGeometry and the (module-internal) Three.js
 *                                                 disposal helpers for enclosure/baseplate
 *                                                 geometries.
 *   `useEnclosureGeometries.pcbColumns.ts`    -- resolvePcbColumnDatum (the PCB standoff column gate and
 *                                                 datum).
 *   `useEnclosureGeometries.sideBuilder/`     -- buildSideEnclosure (case shell: sidewalls, wall
 *                                                 bosses/bolsters, PCB mounting columns, port cutouts) and
 *                                                 its screw solve.
 *   `useEnclosureGeometries.outlineGrowth.ts` -- useHalfOutlineGrowth (module-internal): the derived
 *                                                 outline grown for the screws.
 *   `useEnclosureGeometries.stageKeys.ts`     -- the half's stage cache and the key of what each stage reads
 *                                                 (module-internal).
 *   `useEnclosureGeometries.baseplate.ts`     -- useHalfBaseplate (module-internal): the baseplate build
 *                                                 and its Manifold drilling.
 *   `useEnclosureGeometries.hook.ts`          -- useEnclosureGeometries, a short composition of the stage
 *                                                 sub-hooks below, in the order they run; it runs for a flat
 *                                                 half only.
 *   `useEnclosureGeometries.<stage>.hook.ts`  -- one sub-hook per stage: settings, perimeter
 *                                                 (PCB boundary, collar datum), manifold,
 *                                                 flatOutline, plateDatums, socketBody, halfInput,
 *                                                 outlineGrowth, fasteners, walls (with the drag
 *                                                 hold), plate, bossChecks, feet, baseplate,
 *                                                 union (the walls' join and the final Manifold union),
 *                                                 disposal.
 */

export { disposeBufferGeometry } from './useEnclosureGeometries.disposal';

export { useEnclosureGeometries } from './useEnclosureGeometries.hook';

export { useHalfEngine } from './useEnclosureGeometries.halfEngine';
