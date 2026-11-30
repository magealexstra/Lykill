/**
 * SelectionGizmo.ghost.ts -- how a ghost is drawn: a member of the selection see-through, as the ghost move carries it
 * and as a part the picker has just added stands until it is placed.
 *
 * THE MEMBER TAG: the group a key or a part is drawn in carries its tag in its `userData` (`MEMBER_TAG`, the value
 * `memberTagOf`), so the ghost move finds what it copies in the scene without asking the renderers.
 *
 * THE GHOST MATERIAL: a material's see-through copy, no depth write, so the ghost never hides what stands behind it.
 *
 * THE GHOST MOVE'S COPIES (`ghostCopiesOf`): the members' drawn groups copied at the scene root where they stand, in
 * the ghost material and out of the pointer's reach; `follow` carries them by the move's offset in the scene, `remove`
 * takes them away. The members themselves stay where they stand until the drop writes them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useLayoutEffect, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SelectionMember } from '@/types/keyboardTypes.selectionSet';

/** The `userData` field a drawn member's group carries its tag in. */
const MEMBER_TAG = 'selectionMember';

/** How see-through a ghost is drawn. */
const GHOST_OPACITY = 0.4;

/** A key's tag: its id, unique across the halves. */
export const keyMemberTag = (id: string): string => `key:${id}`;

/** A part's tag: its id and the half it is drawn on. */
export const partMemberTag = (id: string, side: string): string => `part:${id}:${side}`;

/** A member's tag. */
export const memberTagOf = (member: Pick<SelectionMember, 'id' | 'kind' | 'side'>): string =>
  (member.kind === 'part' ? partMemberTag(member.id, member.side) : keyMemberTag(member.id));

/** The `userData` a member's group wears for its tag. */
export const memberUserData = (tag: string): Record<string, string> => ({ [MEMBER_TAG]: tag });

/** The ghost of `material`. */
function ghostMaterialOf(material: THREE.Material): THREE.Material {
  const ghost = material.clone();
  ghost.transparent = true;
  ghost.opacity = GHOST_OPACITY * material.opacity;
  ghost.depthWrite = false;
  return ghost;
}

/** A drawn object: one that wears a material. */
type Drawn = THREE.Object3D & { material?: THREE.Material | THREE.Material[] };

/** The ghost of what an object wears (one ghost per material, kept in `made`). */
function ghostOfWorn(material: THREE.Material | THREE.Material[], made: Map<THREE.Material, THREE.Material>): THREE.Material | THREE.Material[] {
  const ghostOf = (m: THREE.Material): THREE.Material => {
    let g = made.get(m);
    if (!g) {
      g = ghostMaterialOf(m);
      made.set(m, g);
    }
    return g;
  };
  return Array.isArray(material) ? material.map(ghostOf) : ghostOf(material);
}

/** Every material under `root` swapped for its ghost. */
function wearGhost(root: THREE.Object3D, made: Map<THREE.Material, THREE.Material>): void {
  root.traverse((obj) => {
    const drawn = obj as Drawn;
    if (drawn.material) drawn.material = ghostOfWorn(drawn.material, made);
  });
}

/** The groups under `root` tagged with one of `tags`; a tagged group's own children are not searched. */
function taggedGroupsOf(root: THREE.Object3D, tags: ReadonlySet<string>): THREE.Object3D[] {
  const found: THREE.Object3D[] = [];
  const visit = (obj: THREE.Object3D): void => {
    const tag = obj.userData[MEMBER_TAG];
    if (typeof tag === 'string' && tags.has(tag)) {
      found.push(obj);
      return;
    }
    obj.children.forEach(visit);
  };
  visit(root);
  return found;
}

/** The ghost move's copies (see the header). */
export interface GhostCopies {
  /** Carries the copies by `offset`, the move in the scene's frame. */
  follow: (offset: THREE.Vector3) => void;
  remove: () => void;
}

/** Copies of the members tagged `tags` drawn in `scene`, standing where they stand (see the header). */
export function ghostCopiesOf(scene: THREE.Scene, tags: readonly string[]): GhostCopies {
  const group = new THREE.Group();
  const made = new Map<THREE.Material, THREE.Material>();
  scene.updateMatrixWorld(true);
  for (const source of taggedGroupsOf(scene, new Set(tags))) {
    const copy = source.clone(true);
    copy.matrixAutoUpdate = false;
    copy.matrix.copy(source.matrixWorld);
    copy.traverse((obj) => {
      obj.raycast = () => undefined;
    });
    wearGhost(copy, made);
    group.add(copy);
  }
  scene.add(group);
  return {
    follow: (offset) => {
      group.position.copy(offset);
      group.updateMatrixWorld(true);
    },
    remove: () => {
      scene.remove(group);
      made.forEach((m) => m.dispose());
      made.clear();
    },
  };
}

/**
 * Draws the group `ref` holds as a ghost while `on`: each frame, whatever under it wears a material that is no ghost
 * (a model that loaded since, a material its renderer set again) is given that material's ghost; off, or on the unmount,
 * each is given back what it wore, so what the renderers set stays theirs.
 */
export function useGhostDraw(ref: RefObject<THREE.Object3D | null>, on: boolean): void {
  const state = useRef<{ worn: Map<Drawn, Drawn['material']>; made: Map<THREE.Material, THREE.Material> } | null>(null);
  useFrame(() => {
    const root = ref.current;
    if (!on || !root) return;
    const s = state.current ?? (state.current = { worn: new Map(), made: new Map() });
    const ghosts = new Set(s.made.values());
    root.traverse((obj) => {
      const drawn = obj as Drawn;
      const material = drawn.material;
      if (!material) return;
      const first = Array.isArray(material) ? material[0] : material;
      if (!first || ghosts.has(first)) return;
      s.worn.set(drawn, material);
      drawn.material = ghostOfWorn(material, s.made);
    });
  });
  useLayoutEffect(() => {
    if (!on) return undefined;
    return () => {
      const s = state.current;
      state.current = null;
      if (!s) return;
      s.worn.forEach((material, obj) => {
        obj.material = material;
      });
      s.made.forEach((m) => m.dispose());
    };
  }, [on]);
}
