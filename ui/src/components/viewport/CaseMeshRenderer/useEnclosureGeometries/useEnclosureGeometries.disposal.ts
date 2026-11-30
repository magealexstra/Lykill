import * as THREE from 'three';
import {
  buildBaseplateGeometry,
  EnclosureGeometryResult,
} from '../../enclosure';

export const disposeBufferGeometry = (geo?: THREE.BufferGeometry | null) => geo?.dispose();

/** The enclosure's three geometries. */
export const enclosureGeometriesOf = (enc?: EnclosureGeometryResult | null): THREE.BufferGeometry[] =>
  (enc ? [enc.sidewallGeometry, enc.screwBossesGeometry, enc.bolsterGeometry] : []);

/** Disposes the enclosure's geometries but those in `kept` (held by the value that replaced it). */
export const disposeEnclosureGeometries = (enc?: EnclosureGeometryResult | null, kept?: ReadonlySet<THREE.BufferGeometry>) => {
  enclosureGeometriesOf(enc).forEach((geo) => { if (!kept?.has(geo)) disposeBufferGeometry(geo); });
};

export const disposeBaseplateGeometries = (b?: ReturnType<typeof buildBaseplateGeometry> | null) => {
  if (!b) return;
  [b.baseplateGeometry, b.rubberFeetGeometry, b.tripodBossGeometry].forEach(disposeBufferGeometry);
};
