/**
 * Production Export Service for Lykill.
 *
 * The export pipeline for the binary STL bundle: each body of each half in play (the switch plate or the
 * sculpted case, the walls, the baseplate with its legs, the tenting wedge, the wrist rest), the manifest and the
 * project file, packed in an uncompressed zip and handed to the browser as a download; and the faceplate test fit of a
 * welled board (Print Faceplate for Sizing): each welled half's plate with its sockets, a zip of its own.
 *
 * Strictly zero emojis.
 */

export { type ExportResult } from './exportService.types';

export { exportedSides } from './exportService.sides';

export { exportBufferGeometryToBinarySTL } from './exportService.mesh';

export { buildZipArchive, downloadBlob } from './exportService.zip';

export { exportService } from './exportService.service';

export { exportFaceplateBundle } from './exportService.faceplate';

export { exportCaseComponent, caseComponentHoldReason, type DownloadableComponent } from './exportService.caseComponent';
