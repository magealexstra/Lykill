/**
 * The Export tab's files that leave as they are, the same in both versions, each the file a Load reads back:
 * - Export board file (board mode, at the foot of the STL Print Package card): asks for a name (the shared
 *   `SaveNameForm`, the board's id to start; a PCB board's starts on its hand-wired name, as Save As does) and downloads
 *   the project file under it (`exportProjectFile`); a PCB board's carries its hand-wired copy under that name's id.
 * - Export craft file (craft mode, in the craft's Files card): the open craft's file, checked whole, downloaded as
 *   `<id>-lykill-smid.json` (`exportCraftFile`; a refusal is the bar's line).
 * - Export hand profile, beside either: asks for a name (the profile in hand's to start), writes it into the file and
 *   downloads `<id>-lykill-skra.json` (`exportSkra`).
 * The name form's own button reads Save (the shared form's).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { FileBox, Hand, PackageCheck } from 'lucide-react';
import { SliderCard } from '@/components/common/SliderCard';
import { SaveNameForm, type SaveNameCheck, type SaveNameMessages } from '@/components/common/SaveNameForm';
import { showToast } from '@/components/common/Toast';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useCraftStore } from '@/stores/craftStore';
import { exportProjectFile } from '@/stores/projectStore.export';
import { downloadJsonFile, PROJECT_FILE_SUFFIX } from '@/services/projectFileService';
import { isPcbTierBoard, listBoards } from '@/data/boardLoader';
import { FILE_ID_PATTERN, fileIdOf } from '@/data/fileIdSlug';
import { skraNameOf } from '@/data/skraLoader';
import { handWiredNameOf, nameVerdict } from './boardSave/boardSave.name';
import { exportCraftFile } from './craft/craftFile';
import { EXPORT_NAME_MESSAGES, exportSkra, skraExportNameCheck } from './ergonomics/HandMeasurementModal/HandMeasurementModal.save';
import { ExportActionButton } from './export/ExportActionButton';

const BOARD_FILE_TITLE = 'The board and the project as they are shown, as one file (.lykill.json) under a name you give. Load in the header brings it back, beside the boards the app has.';
const PCB_BOARD_FILE_TITLE = 'This PCB board\'s hand-wired copy (a layout board of its own, its switches as the PCB file has them) and the project, as one file (.lykill.json) under a name you give: the name is the copy\'s. Load in the header brings it back.';
const HAND_PROFILE_TITLE = 'The hand profile in hand, its measurements and the ergonomics settings as they stand, as one file (-lykill-skra.json) under the name you give. Load in the header brings it back to the Hand Profile list.';
const CRAFT_FILE_TITLE = 'The open craft\'s file as it is shown (-lykill-smid.json): its size, outline, holes and parts. Load in the header brings it back, beside the crafts the app has.';

/** The board export's name check: a name with a letter or a digit; on a PCB board, not a PCB board's id (Save As's rule). */
function boardExportNameCheck(name: string, boardId: string): SaveNameCheck {
  if (name.trim() === '') return { kind: 'empty' };
  const id = fileIdOf(name.trim());
  if (!FILE_ID_PATTERN.test(id)) return { kind: 'invalid' };
  if (isPcbTierBoard(boardId) && nameVerdict(name, boardId, listBoards()).problem !== null) return { kind: 'refused', id };
  return { kind: 'free', id };
}

const boardMessages = (pcb: boolean): SaveNameMessages => ({
  empty: 'The file needs a name.',
  invalid: 'The name needs at least one letter or digit.',
  refused: (id) => `${id} is a PCB board: the hand-wired copy needs another name.`,
  taken: (id) => `Downloads ${id}${PROJECT_FILE_SUFFIX}`,
  free: (id) => (pcb ? `Downloads the hand-wired copy ${id} as ${id}${PROJECT_FILE_SUFFIX}` : `Downloads ${id}${PROJECT_FILE_SUFFIX}`),
});

/** A refusal under a button. */
const FailLine: React.FC<{ reason: string | null }> = ({ reason }) =>
  reason === null ? null : <div className="text-coral font-mono text-xs">[ FAIL ] {reason}</div>;

/** Export board file (see the file's head). */
export const BoardFileExport: React.FC = () => {
  const boardId = useBoardStore((s) => s.activeBoardId);
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const pcb = isPcbTierBoard(boardId);

  const save = async (given: string): Promise<void> => {
    setBusy(true);
    const outcome = await exportProjectFile(given);
    setBusy(false);
    if (!outcome.ok) {
      setRefusal(outcome.reason);
      return;
    }
    const fileName = `${fileIdOf(given.trim())}${PROJECT_FILE_SUFFIX}`;
    downloadJsonFile(outcome.file, fileName);
    setName(null);
    showToast('saved', `Downloaded ${fileName}`);
  };

  return (
    <>
      {name === null ? (
        <ExportActionButton
          icon={PackageCheck}
          tone="aurora"
          name="Export board file"
          hint={pcb ? 'The hand-wired copy and the project (.lykill.json), under a name you give' : 'The board and the project (.lykill.json), under a name you give'}
          title={pcb ? PCB_BOARD_FILE_TITLE : BOARD_FILE_TITLE}
          disabled={boardId === null}
          onClick={() => { setRefusal(null); setName(boardId === null ? '' : pcb ? handWiredNameOf(boardId) : boardId); }}
        />
      ) : (
        <SaveNameForm
          inputId="export-board-file-name"
          label="Board File Name"
          tone="aurora"
          name={name}
          check={boardId === null ? { kind: 'empty' } : boardExportNameCheck(name, boardId)}
          messages={boardMessages(pcb)}
          busy={busy}
          actionLabel="Export"
          onNameChange={(next) => { setName(next); setRefusal(null); }}
          onCancel={() => setName(null)}
          onSave={() => void save(name)}
        />
      )}
      <FailLine reason={refusal} />
    </>
  );
};

/** Export hand profile (see the file's head). */
export const HandProfileExport: React.FC = () => {
  const skraId = useKeyboardStore((s) => s.skraId);
  const [name, setName] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);

  const save = (given: string): void => {
    const outcome = exportSkra(given);
    if (!outcome.ok) {
      setRefusal(outcome.reason);
      return;
    }
    setName(null);
    showToast('saved', `Downloaded ${outcome.skraId}-lykill-skra.json`);
  };

  return (
    <>
      {name === null ? (
        <ExportActionButton
          icon={Hand}
          tone="amethyst"
          name="Export hand profile"
          hint="The hand profile in hand (-lykill-skra.json), under a name you give"
          title={HAND_PROFILE_TITLE}
          onClick={() => { setRefusal(null); setName(skraNameOf(skraId)); }}
        />
      ) : (
        <SaveNameForm
          inputId="export-hand-profile-name"
          label="Profile Name"
          tone="amethyst"
          name={name}
          check={skraExportNameCheck(name)}
          messages={EXPORT_NAME_MESSAGES}
          busy={false}
          actionLabel="Export"
          onNameChange={(next) => { setName(next); setRefusal(null); }}
          onCancel={() => setName(null)}
          onSave={() => save(name)}
        />
      )}
      <FailLine reason={refusal} />
    </>
  );
};

const CRAFT_FILES_INFO = 'The files that leave as they are, each one Load in the header brings back: the open craft\'s file, and the hand profile in hand.';

/** Craft mode's Files card: Export craft file, and Export hand profile beside it. */
export const CraftFilesCard: React.FC = () => {
  const loaded = useCraftStore((s) => (s.open?.file ?? null) !== null);
  const run = (): void => {
    const outcome = exportCraftFile();
    if (outcome.ok) showToast('saved', `Downloaded ${outcome.name}`);
  };
  return (
    <SliderCard title="Files" icon={FileBox} info={{ content: CRAFT_FILES_INFO }} colorTheme="rust">
      <ExportActionButton
        icon={PackageCheck}
        tone="aurora"
        name="Export craft file"
        hint={loaded ? 'The craft\'s own file (-lykill-smid.json)' : 'No craft is loaded'}
        title={CRAFT_FILE_TITLE}
        disabled={!loaded}
        onClick={run}
      />
      <HandProfileExport />
    </SliderCard>
  );
};
