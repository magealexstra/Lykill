/**
 * hardwareGauge.catalog.ts -- the gauge's items and the picker's tree, read off the catalogs alone:
 * every heat-set insert size in `SCREW_HARDWARE_SPECS`, then the mount leg's larger inserts in `MOUNT_INSERT_SPECS`
 * and its 1/4-20 insert (`TRIPOD_MOUNT_SPEC`), every magnet in `MAGNET_HARDWARE_SPECS`, and
 * every socket variant in `SOCKET_VARIANT_OPTIONS` that the app has a model for, per switch standard it
 * supports. New hardware in a catalog appears here with no change.
 * A magnet is ONE cell per size (a tolerance test; one seat serves every magnet of that size): the baseplate's
 * through seat (no top over the magnet) at the production ring. Every item's code and the label cut beside the
 * gauge are the size alone (`labelText`: `3x2`, `M2`, `MX-M`); the 1/4-20's code is `TRIPOD`, its label `1/4-20`.
 *
 * A socket's depth is its declared one (`socketModelHeightMmOf`), the depth the case's socket band is built to,
 * not its model's own: a socket GLB may stop short of the measured part.
 *
 * Socket codes are derived, not tabled: the switch standard's first two letters, a dash, then the
 * initials of the variant id's words that do not name the switch (`plum_twist` on MX is "PT"). Two items that would share a code get a digit.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { MAGNET_HARDWARE_SPECS, MAGNET_SIDE_RING_MM, MOUNT_INSERT_SPECS, SCREW_HARDWARE_SPECS, TRIPOD_MOUNT_SPEC } from '@/data/hardwareCatalog';
import { SOCKET_VARIANT_OPTIONS, resolveSocketSeatAboveMm } from '@/data/socketVariants';
import { socketModelHeightMmOf } from '@/data/switchGeometry';
import type { SwitchType } from '@/types/keyboardTypes';
import type { GaugeItem, GaugeSocketItem, GaugeTreeNode } from './hardwareGauge.types';
import { resolveSocketModelPath } from '../keyModels/keyModels.socketPaths';

/** The socket model the gauge seats: the left half's (LED orientation `auto_hand`). */
const GAUGE_SOCKET_SIDE = 'left';

function socketCode(variantId: string, switchType: SwitchType): string {
  const sw = switchType.toLowerCase();
  const words = variantId.split('_').filter((w) => w && !sw.includes(w.toLowerCase()));
  const initials = (words.length ? words : [variantId]).map((w) => w[0].toUpperCase()).join('');
  return `${switchType.slice(0, 2).toUpperCase()}-${initials}`;
}

/** Every socket (variant, switch standard) pair with a model of its own. A pair whose model and
 * height repeat an earlier pair's (the One-for-All on each standard it takes: one GLB, one body) is
 * the same gauge and is left out. */
function listSocketItems(): GaugeSocketItem[] {
  const seen = new Set<string>();
  const out: GaugeSocketItem[] = [];
  for (const option of SOCKET_VARIANT_OPTIONS) {
    for (const switchType of option.supportedSwitches) {
      const modelPath = resolveSocketModelPath(option.id, switchType, GAUGE_SOCKET_SIDE, 'auto_hand');
      if (!modelPath) continue;
      const modelHeightMm = socketModelHeightMmOf(option.id, switchType);
      const key = `${modelPath}|${modelHeightMm}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        kind: 'socket',
        id: `socket:${switchType}:${option.id}`,
        code: socketCode(option.id, switchType),
        labelText: '',
        label: option.label,
        estimated: false,
        switchType,
        modelPath,
        modelHeightMm,
        switchSeatMm: resolveSocketSeatAboveMm(option.id),
      });
    }
  }
  return out;
}

/** Every gauge item, screws then magnets then sockets, each in catalog order, codes made unique. */
export function listGaugeItems(): GaugeItem[] {
  const items: GaugeItem[] = [
    ...[...Object.values(SCREW_HARDWARE_SPECS), ...Object.values(MOUNT_INSERT_SPECS)].map((spec): GaugeItem => ({
      kind: 'screw',
      id: `screw:${spec.screwSize}`,
      code: spec.screwSize,
      labelText: spec.screwSize,
      label: `${spec.screwSize} heat-set insert`,
      estimated: spec.confidence === 'estimated',
      insert: spec.screwSize,
    })),
    {
      kind: 'screw',
      id: 'screw:tripod',
      code: 'TRIPOD',
      labelText: '1/4-20',
      label: '1/4-20 camera-mount insert',
      estimated: TRIPOD_MOUNT_SPEC.confidence === 'estimated',
      insert: 'tripod',
    },
    // One gauge per magnet size: the baseplate's through seat (no top prints over the magnet), at the production ring.
    ...Object.values(MAGNET_HARDWARE_SPECS).map((spec): GaugeItem => ({
      kind: 'magnet',
      id: `magnet:${spec.size}`,
      code: spec.size,
      labelText: spec.size,
      label: `${spec.diameterMm} x ${spec.thicknessMm} mm magnet`,
      estimated: spec.confidence === 'estimated',
      spec,
      ringMm: MAGNET_SIDE_RING_MM,
    })),
    ...listSocketItems(),
  ];
  const used = new Map<string, number>();
  for (const item of items) {
    const n = (used.get(item.code) ?? 0) + 1;
    used.set(item.code, n);
    if (n > 1) item.code = `${item.code}${n}`;
    if (item.kind === 'socket') item.labelText = item.code;
  }
  return items;
}

/** The picker's tree: All screws, All magnets, All sockets (by switch standard). */
export function buildGaugeTree(): GaugeTreeNode[] {
  const items = listGaugeItems();
  const sockets = items.filter((i): i is GaugeSocketItem => i.kind === 'socket');
  const standards = [...new Set(sockets.map((s) => s.switchType))];
  return [
    { id: 'screws', label: 'All screws', items: items.filter((i) => i.kind === 'screw'), children: [] },
    { id: 'magnets', label: 'All magnets', items: items.filter((i) => i.kind === 'magnet'), children: [] },
    {
      id: 'sockets',
      label: 'All sockets',
      items: [],
      children: standards.map((sw) => ({
        id: `sockets:${sw}`,
        label: sw,
        items: sockets.filter((s) => s.switchType === sw),
        children: [],
      })),
    },
  ].filter((node) => node.items.length > 0 || node.children.some((c) => c.items.length > 0));
}

/** Every item id under a tree node. */
export function gaugeNodeItemIds(node: GaugeTreeNode): string[] {
  return [...node.items.map((i) => i.id), ...node.children.flatMap(gaugeNodeItemIds)];
}
