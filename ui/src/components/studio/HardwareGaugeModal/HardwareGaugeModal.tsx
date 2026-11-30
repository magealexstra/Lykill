/**
 * Hardware Calibration Gauge picker, opened from the Export tab.
 *
 * The overlay style the studio's other modals use (`HandMeasurementModal`): scrim, card, the shared red close X, Escape and a scrim click close it.
 * The scrim is the `void` token (a raw black is flagged by the palette lint).
 * The Export stage's token (`rust`) throughout. The tree is built from the hardware catalogs alone
 * (`viewport/hardwareGauge`'s `buildGaugeTree`), so new hardware appears here with no change. Create
 * builds one gauge holding only what is checked and downloads it; with nothing checked it is
 * disabled. A gauge that fails a check is not written, and the message names why.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Ruler } from 'lucide-react';
import { afterNextPaint } from '@/components/common/afterNextPaint';
import { OverlayCloseButton } from '@/components/common/OverlayCloseButton';
import { buildGaugeTree, createHardwareGauge, type GaugeCreateResult } from '@/components/viewport/hardwareGauge';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { HardwareGaugeTree } from './HardwareGaugeModal.tree';

interface HardwareGaugeModalProps {
  onClose: () => void;
}

export const HardwareGaugeModal: React.FC<HardwareGaugeModalProps> = ({ onClose }) => {
  const tree = useMemo(() => buildGaugeTree(), []);
  // The Export tab's tolerances: each insert and magnet cell is cut as the case cuts it.
  const insertBoreToleranceMm = useKeyboardStore((s) => s.insertBoreToleranceMm);
  const magnetSeatToleranceMm = useKeyboardStore((s) => s.magnetSeatToleranceMm);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GaugeCreateResult | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, busy]);

  const handleCreate = async () => {
    setBusy(true);
    setResult(null);
    try {
      await afterNextPaint();
      setResult(await createHardwareGauge(selected, { insertBoreToleranceMm, magnetSeatToleranceMm }));
    } catch (err) {
      setResult({ ok: false, message: `The gauge could not be built: ${err instanceof Error ? err.message : String(err)}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hardware-gauge-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-void/75 backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div className="relative flex flex-col w-full max-w-lg max-h-[90vh] rounded-xl bg-forest-surface border-2 border-rust shadow-2xl font-mono overflow-hidden">
        <div className="shrink-0 border-b border-rust/20 p-4 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <Ruler className="w-4 h-4 text-rust" />
              <h2 id="hardware-gauge-modal-title" className="text-sm font-bold uppercase tracking-wider text-pastel">
                Hardware Calibration Gauge
              </h2>
            </div>
            <OverlayCloseButton onClick={onClose} ariaLabel="Close" />
          </div>
          <p className="text-xs text-wool leading-relaxed">
            One block holding a test of each piece you pick: the insert hole and the magnet pocket exactly as the case
            cuts them, at the tolerances set under Adjust Hardware Tolerance, and each socket seated in a patch of plate.
            Each is labelled beside it. Print it face down.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3">
          <HardwareGaugeTree tree={tree} selected={selected} onChange={setSelected} disabled={busy} />
        </div>

        <div className="shrink-0 border-t border-rust/20 p-4 space-y-2">
          <button
            type="button"
            onClick={handleCreate}
            disabled={selected.size === 0 || busy}
            className="w-full py-2.5 px-4 rounded-lg font-mono font-bold text-xs uppercase tracking-wider transition shadow-sm bg-rust text-void hover:brightness-110 active:brightness-95 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {busy && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
            <span>{busy ? 'Building' : `Create (${selected.size})`}</span>
          </button>
          {result && (
            <p className={`text-xs leading-relaxed ${result.ok ? 'text-sage' : 'text-destruct'}`}>{result.message}</p>
          )}
        </div>
      </div>
    </div>
  );
};
