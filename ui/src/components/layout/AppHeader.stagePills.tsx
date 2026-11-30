/**
 * AppHeader.stagePills.tsx -- the header's stage pills, [Walls] [Hardware].
 *
 * The plate is always built. Each pill is a name button and a checkbox in one pill, in build order:
 *   - the name builds that stage and every stage before it once, for the board as it stands; the next edit drops it;
 *   - the box keeps that stage and the ones before it live, rebuilt after every edit; unchecking it drops the stage
 *     (and the ones after it) from the screen, the halves rebuilding at the stage below (the box and the HUD's Walls
 *     button mean the same thing going back).
 * The boxes cascade (checking Hardware checks Walls; unchecking Walls unchecks Hardware). One state both engines read
 * (`geometryStore.caseLive` / `caseOnce`). The HUD's Walls button going off drops both stages the same way
 * (`resetCaseStages`); the pills are the way forward again. A pill is quiet while its stage builds or once every half
 * shows it; the spinner takes the (i)'s place while it builds. The pills are hidden when neither engine builds a half (a Prebuilt
 * board with keys and sockets only).
 *
 * The same pills serve a craft: while one is open their state comes from the craft's stage (`useCraftPills`) in place
 * of the halves'.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { RefreshCw } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { useCraftStore } from '@/stores/craftStore';
import {
  caseBuildStage,
  caseStageReaches,
  useGeometryStore,
  type CaseShown,
  type CaseStage,
} from '@/stores/geometryStore';

const PILLS: ReadonlyArray<{ stage: CaseStage; label: string; info: string }> = [
  {
    stage: 'walls',
    label: 'Walls',
    info: 'Walls builds the case walls on the plate\'s edge, with the ridge the baseplate seats against; tick the box to keep them rebuilt after every edit, untick it to go back to the plate.',
  },
  {
    stage: 'hardware',
    label: 'Hardware',
    info: 'Hardware builds the walls and everything that holds the case together and stands it on the desk (the screw bosses, '
      + 'the baseplate with its holes and the bumpons, and on a sculpted case the finish under the sockets); tick the box to keep '
      + 'it rebuilt after every edit, untick it to go back to the walls.',
  },
];

/** A pill's state (it says only whether its stage is on screen; why a stage did not build is a line in the collisions
 * bar): `building` (its stage is asked for and not yet shown everywhere), `shown` (every half shows it), `idle`, or
 * `quiet` (the stage is none of the source's: a Panel's hardware). */
type PillState = 'building' | 'shown' | 'idle' | 'quiet';

/** One pill as its source gives it: its state, whether its box is ticked, what its name and its box do. */
interface PillView {
  state: PillState;
  checked: boolean;
  build: () => void;
  setLive: (on: boolean) => void;
}

/** The pills' source: each stage's pill. */
type PillSource = (stage: CaseStage) => PillView;

function pillState(halves: CaseShown[], asked: boolean, stage: CaseStage): PillState {
  const shown = halves.every((h) => caseStageReaches(h.stage, stage));
  if (shown) return 'shown';
  return asked && halves.some((h) => h.building) ? 'building' : 'idle';
}

/** The keyboard's pills over the halves on screen (`geometryStore.caseLive` / `caseOnce`); null when neither engine
 * builds a half. */
function useKeyboardPills(): PillSource | null {
  const left = useGeometryStore((g) => g.caseShownLeft);
  const right = useGeometryStore((g) => g.caseShownRight);
  const live = useGeometryStore((g) => g.caseLive);
  const built = useGeometryStore(caseBuildStage);
  const buildOnce = useGeometryStore((g) => g.buildCaseStageOnce);
  const setLive = useGeometryStore((g) => g.setCaseStageLive);
  const halves = [left, right].filter((h): h is CaseShown => h !== null);
  if (halves.length === 0) return null;
  return (stage) => ({
    state: pillState(halves, caseStageReaches(built, stage), stage),
    checked: live !== null && caseStageReaches(live, stage),
    build: () => buildOnce(stage),
    setLive: (on) => setLive(stage, on),
  });
}

/** Nothing: a quiet pill's name and box. */
const QUIET = (): void => undefined;

/**
 * The open craft's pills over its stage (`craftStore.stage`); null with no craft open. WALLS is ticked and quiet: a
 * Panel has no walls and a Box's walls are its panels, so a craft starts past the walls stage. HARDWARE brings in a
 * Box's corner blocks and baseplate (a craft builds at once, so the name and the box both set the stage); a Panel has no
 * hardware and its Hardware pill is quiet.
 */
function useCraftPills(): PillSource | null {
  const kind = useCraftStore((s) => s.open?.kind ?? null);
  const stage = useCraftStore((s) => s.stage);
  const setStage = useCraftStore((s) => s.setStage);
  if (kind === null) return null;
  return (pill) => {
    if (pill === 'walls') return { state: 'shown', checked: true, build: QUIET, setLive: QUIET };
    if (kind === 'panel') return { state: 'quiet', checked: false, build: QUIET, setLive: QUIET };
    return {
      state: stage === 'hardware' ? 'shown' : 'idle',
      checked: stage === 'hardware',
      build: () => setStage('hardware'),
      setLive: (on) => setStage(on ? 'hardware' : 'plate'),
    };
  };
}

export const StagePills: React.FC = () => {
  const craftPills = useCraftPills();
  const keyboardPills = useKeyboardPills();
  const pillOf = craftPills ?? keyboardPills;
  if (pillOf === null) return null;

  return (
    <>
      {PILLS.map(({ stage, label, info }) => {
        const { state, checked, build, setLive } = pillOf(stage);
        const canBuild = state === 'idle';
        return (
          <div
            key={stage}
            role="group"
            aria-label={label}
            className={`flex items-center rounded-lg border shadow-sm transition ${
              canBuild ? 'bg-action-create border-create' : 'bg-form border-glacier/25'
            }`}
          >
            {state === 'building' ? (
              <span className="pl-2.5 flex items-center">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-wool/60" />
              </span>
            ) : (
              <InfoPopover
                title={label}
                content={info}
                className="pl-2"
                iconClassName={`w-3.5 h-3.5 ${canBuild ? 'text-void' : 'text-wool/60'}`}
              />
            )}
            <button
              type="button"
              onClick={build}
              disabled={!canBuild}
              aria-label={state === 'building' ? `${label} (building)` : state === 'shown' ? `${label} (built)` : state === 'quiet' ? label : `Build the ${label.toLowerCase()} once`}
              className={`pl-1.5 pr-1.5 py-1.5 font-mono font-bold text-xs uppercase tracking-wider transition ${
                canBuild ? 'text-void hover:brightness-110 active:brightness-95' : 'text-wool/40 cursor-not-allowed'
              }`}
            >
              {label}
            </button>
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setLive(e.target.checked)}
              aria-label={`Keep the ${label.toLowerCase()} live`}
              title={`Keep the ${label.toLowerCase()} live: rebuilt after every edit; untick to drop ${stage === 'hardware' ? 'the hardware' : 'the walls and the hardware'}`}
              className="mr-2.5 w-3.5 h-3.5 cursor-pointer accent-create"
            />
          </div>
        );
      })}
    </>
  );
};
