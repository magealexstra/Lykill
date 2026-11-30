/**
 * The dev server's board write endpoints: the one path the header's Save and Save As write a board file through, the
 * Thumb tab's Save As Thumb Cluster writes a cluster file through, and the header's Save in a craft writes the craft's
 * file through. Dev only: a production build has no server to answer these.
 *
 *   POST /api/board-write/save            { id, file, saveAs? }  writes `file`, the board file the page built
 *                                         (`src/data/boardBuild`), whole, 2-space JSON
 *                                         (no saveAs: the board's own file, which must exist; saveAs { category,
 *                                         overwrite }: Save As's new layout board at layouts/<category>/<id>/, or with
 *                                         overwrite the existing layout board of that id, in its own folder; a PCB
 *                                         board's id is refused; the reply carries `listed`, the written board's list
 *                                         record, for the open page to list a new board at once)
 *   POST /api/board-write/thumb-cluster/save   { name, hands, overwrite? }  writes assets/thumb_clusters/<slug>/thumb-cluster.json
 *                                         (a taken id is refused with 409 unless overwrite is true; the reply carries `cluster`,
 *                                         the file as written, for the open page to list and load the cluster at once)
 *   POST /api/board-write/smid/save       { id, file }  writes assets/smid/<id>/lykill-smid.json whole, 2-space JSON
 *                                         (the craft must exist; the file must carry that id; a craft is never created here)
 *
 * The board save is a writer only: the page builds the file (the checks, the merge, the derived copies, the loader's
 * own check) and posts it; the writer checks the place and nothing else. A file whose content is the file's already
 * is left with its bytes as they are.
 *
 * Safety: writes land only under `assets/keyboards/` (a cluster's under `assets/thumb_clusters/`, a craft's under
 * `assets/smid/`); ids are lowercase ASCII letters, digits and hyphens; a PCB board's import files (its njosn, models
 * and sources) are never written.
 */

export { registerBoardWrite } from './vite.boardWrite.register';
