/**
 * boardValidate.main.ts -- `npm run board:validate -- <path>`.
 *
 * Runs on one `lykill-board.json` the validation `loadBoard` (`boardLoader.ts`) applies to a board file before it
 * accepts it (`validateBoardFile`, the loader's own entry), and, for a board that points to an njosn, the loader's
 * checks of the `lykill-njosn.json` beside it. No rule is written here. Prints `PASS <path>` or `FAIL <path>` and the loader's own message, one per line; returns the exit
 * code (0 pass, 1 fail, 2 bad use). Reads only.
 */

import { validateNjosn, validateOutlinePlace } from '../../src/data/boardLoader.njosn';
import { validateBoardFile } from '../../src/data/boardLoader.validation';
import { validateSwitchStandard } from '../../src/data/boardSwitchStandard';
import { CATALOG_PART_KINDS } from '../../src/data/partCatalog';
import type { LykillBoard } from '../../src/types/lykillBoard';
import type { LykillNjosn } from '../../src/types/lykillNjosn';

interface BoardValidateIo {
  readText: (file: string) => string;
  log: (line: string) => void;
}

export function runBoardValidate(args: string[], io: BoardValidateIo): number {
  if (args.length !== 1) {
    io.log('usage: npm run board:validate -- <path to a lykill-board.json>');
    return 2;
  }
  const file = args[0];
  let board: LykillBoard;
  try {
    board = JSON.parse(io.readText(file)) as LykillBoard;
  } catch (err) {
    io.log(`FAIL ${file}`);
    io.log(err instanceof Error ? err.message : String(err));
    return 1;
  }
  try {
    validateBoardFile(board, file, CATALOG_PART_KINDS);
    validateSwitchStandard(board, file);
    validateOutlinePlace(board, file);
    if (board.assets.njosnPath) {
      const beside = file.replace(/[^/\\]*$/, 'lykill-njosn.json');
      validateNjosn(JSON.parse(io.readText(beside)) as LykillNjosn, board.id, beside);
    }
  } catch (err) {
    io.log(`FAIL ${file}`);
    io.log(err instanceof Error ? err.message : String(err));
    return 1;
  }
  io.log(`PASS ${file}`);
  return 0;
}
