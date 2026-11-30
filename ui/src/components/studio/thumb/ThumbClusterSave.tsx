/**
 * The Thumb view's "Save As Thumb Cluster" card: ONE button that saves the shown board's thumb, as edited with the
 * normal tools, as a thumb cluster file under a name the user gives (`ThumbClusterSave.write.ts`). The new file is
 * listed in the Thumb Cluster card's dropdown at once (the list follows the files). On the shared slider card
 * (`common/SliderCard`), which has no Reset here: a save has no declared value.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { SliderCard } from '@/components/common/SliderCard';
import { SaveNameForm, type SaveNameMessages } from '@/components/common/SaveNameForm';
import { showToast } from '@/components/common/Toast';
import { useBoardStore } from '@/stores/boardStore';
import { clusterNameCheck, saveShownThumbCluster, type ClusterOutcome } from './ThumbClusterSave.write';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER } from '@/components/common/toneSteps';

const DESCRIPTION =
  "Saves this board's thumb cluster, as you have edited it, as a thumb cluster file under the name you give. "
  + 'Each hand with a primary thumb key is saved: every key where it stands in its primary\'s frame, height and '
  + "tilt included, with its size, legend and part. The file is then offered in the Thumb Cluster card's list for any "
  + "board. A swapped-in cluster is saved as it is shown. The name gives the file's id (lowercase letters, digits and "
  + 'hyphens); a built-in cluster is never written over, and another saved file is written over only when you confirm.';

const NAME_MESSAGES: SaveNameMessages = {
  empty: 'The cluster needs a name.',
  invalid: 'The name needs at least one letter or digit.',
  refused: (id) => `${id} is a built-in cluster; save under another name.`,
  taken: (id) => `A cluster file ${id} already exists.`,
  free: (id) => `Saves as ${id}`,
};

const BUTTON = `flex items-center justify-center gap-2 px-2.5 py-1.5 rounded-lg bg-forest ${TONE_BORDER.aurora} ${TONE_HOVER.aurora} ${TONE_DISABLED} text-wool hover:text-pastel text-xs font-mono transition`;

export const ThumbClusterSave: React.FC = () => {
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<ClusterOutcome | null>(null);
  const check = clusterNameCheck(name);

  const start = () => {
    setName(activeBoard?.name ?? '');
    setOutcome(null);
    setNaming(true);
  };
  const save = async (overwrite: boolean) => {
    setBusy(true);
    const result = await saveShownThumbCluster(name, overwrite);
    setBusy(false);
    setOutcome(result);
    if (result.ok) {
      setNaming(false);
      showToast('saved', `Saved as thumb cluster ${result.clusterId}`);
    }
  };

  return (
    <SliderCard title="Save As Thumb Cluster" icon={Save} info={{ content: DESCRIPTION }} colorTheme="aurora">
      {!naming && (
        <button type="button" disabled={!activeBoard} onClick={start} className={`${BUTTON} w-full`}>
          <Save className="w-3.5 h-3.5 text-aurora shrink-0" />
          <span>Save As Thumb Cluster</span>
        </button>
      )}

      {naming && (
        <SaveNameForm
          inputId="thumb-cluster-save-name"
          label="Cluster Name"
          tone="aurora"
          name={name}
          check={check}
          messages={NAME_MESSAGES}
          busy={busy}
          actionLabel="Save"
          onNameChange={(next) => { setName(next); setOutcome(null); }}
          onCancel={() => setNaming(false)}
          onSave={(overwrite) => void save(overwrite)}
        />
      )}

      {busy && <div className="font-mono text-2xs font-semibold text-wool">[ SAVING ]</div>}
      {!busy && outcome && !outcome.ok && <div className="text-coral font-mono text-xs">[ FAIL ] {outcome.reason}</div>}
    </SliderCard>
  );
};
