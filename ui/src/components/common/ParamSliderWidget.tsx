/**
 * Bi-Directional Interactive Metric Slider & Numeric Ticker Widget.
 *
 * Implements:
 * - Direct drag scrubbing with strict step quantization and boundary clamping
 * - On touch, a drag begins only when the finger first moves sideways; a vertical swipe scrolls the panel
 * - Stepper buttons (+ and -) with floating-point epsilon artifact prevention
 * - Live bi-directional typing into text input with instant CAD/viewport reactivity
 * - A typed value the field cannot take (out of range, rounded to a step, not a number) is said in the toast; a value
 *   outside the range it is given is flagged on the field
 * - Automatic precision inference based on step size if decimals prop is omitted
 * - Named stops: a value that is a position in a list of names (a hardware size), shown and typed by name
 * - History transaction batching (start/commit/cancel) during rapid continuous scrubbing
 * - Magnetic hop-to detent around nominal baseline values with visual track notch
 * - Color theme token coordination across Nordic studio palette
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useRef, useState, useEffect } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { InfoPopover } from './InfoPopover';
import { TONE_HOVER } from './toneSteps';
import { showToast } from './Toast';

export type SliderColorTheme = 'cobalt' | 'amethyst' | 'waters' | 'aurora' | 'rust' | 'sage' | 'glacier' | 'coral';

interface ParamSliderWidgetProps {
  /** Where the infill starts: the track's left end (default) or its middle; it runs to the value. */
  fillOrigin?: 'left' | 'center';
  id?: string;
  name?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  decimals?: number;
  nominalDefault?: number;
  colorTheme?: SliderColorTheme;
  disabled?: boolean;
  infoPopover?: {
    title: string;
    content: string;
  };
  onChange: (val: number) => void;
  /** Called once an edit ends (a drag released, a step, a typed value left), with the value it ends on; a drag
   * cancelled by Escape ends on the value it began with. For a caller that shows `onChange` live and writes on the end. */
  onCommit?: (val: number) => void;
  formatValue?: (val: number) => string;
  /** The names of the stops when the value is a position in a list (min 0, max the last stop, step 1): the field shows
   * and takes a stop's name, with or without its leading letter (`M2.5`, `2.5`). */
  stops?: readonly string[];
}

const THEME_CLASSES: Record<
  SliderColorTheme,
  {
    infillGradient: string;
    thumb: string;
    text: string;
    stepperHover: string;
    tickActive: string;
  }
> = {
  cobalt: {
    infillGradient: 'from-cobalt/30 via-cobalt/20 to-cobalt/45',
    thumb: 'bg-cobalt shadow-[0_0_6px_rgb(var(--nordic-cobalt-rgb)/0.5)]',
    text: 'text-cobalt',
    stepperHover: 'hover:text-cobalt',
    tickActive: 'bg-cobalt/80',
  },
  waters: {
    infillGradient: 'from-waters/30 via-waters/20 to-waters/45',
    thumb: 'bg-waters/80 shadow-[0_0_6px_rgb(var(--nordic-waters-rgb)/0.5)]',
    text: 'text-waters',
    stepperHover: 'hover:text-waters',
    tickActive: 'bg-waters/80',
  },
  amethyst: {
    infillGradient: 'from-amethyst/30 via-amethyst/20 to-amethyst/45',
    thumb: 'bg-amethyst/80 shadow-[0_0_6px_rgb(var(--nordic-amethyst-rgb)/0.5)]',
    text: 'text-amethyst',
    stepperHover: 'hover:text-amethyst',
    tickActive: 'bg-amethyst/80',
  },
  aurora: {
    infillGradient: 'from-aurora/30 via-aurora/20 to-aurora/45',
    thumb: 'bg-aurora/80 shadow-[0_0_6px_rgb(var(--nordic-aurora-rgb)/0.5)]',
    text: 'text-aurora',
    stepperHover: 'hover:text-aurora',
    tickActive: 'bg-aurora/80',
  },
  rust: {
    infillGradient: 'from-rust/30 via-rust/20 to-rust/45',
    thumb: 'bg-rust/80 shadow-[0_0_6px_rgb(var(--nordic-rust-rgb)/0.5)]',
    text: 'text-rust',
    stepperHover: 'hover:text-rust',
    tickActive: 'bg-rust/80',
  },
  sage: {
    infillGradient: 'from-sage/30 via-sage/20 to-sage/45',
    thumb: 'bg-sage/80 shadow-[0_0_6px_rgb(var(--nordic-sage-rgb)/0.5)]',
    text: 'text-sage',
    stepperHover: 'hover:text-sage',
    tickActive: 'bg-sage/80',
  },
  glacier: {
    infillGradient: 'from-glacier/30 via-glacier/20 to-glacier/45',
    thumb: 'bg-glacier/80 shadow-[0_0_6px_rgb(var(--nordic-blue-rgb)/0.5)]',
    text: 'text-glacier',
    stepperHover: 'hover:text-glacier',
    tickActive: 'bg-glacier/80',
  },
  coral: {
    infillGradient: 'from-coral/30 via-coral/20 to-coral/45',
    thumb: 'bg-coral/80 shadow-[0_0_6px_rgb(var(--nordic-coral-rgb)/0.5)]',
    text: 'text-coral',
    stepperHover: 'hover:text-coral',
    tickActive: 'bg-coral/80',
  },
};

/** How close to the nominal value, in pixels, a drag snaps onto it. */
const MAGNET_THRESHOLD_PX = 6;

/** How far, in pixels, a finger travels before its direction counts: below it the contact's jitter has no
 * direction, past it the larger axis of the travel is the intent (sideways drags the slider, vertical scrolls). */
const TOUCH_DIRECTION_SLOP_PX = 5;

function getPrecisionFromStep(step: number): number {
  const stepStr = step.toString();
  if (stepStr.includes('.')) {
    return stepStr.split('.')[1].length;
  }
  return 0;
}

/** The infill origin's place on the track, percent. */
const FILL_ORIGIN_PERCENT: Record<NonNullable<ParamSliderWidgetProps['fillOrigin']>, number> = {
  left: 0,
  center: 50,
};

export const ParamSliderWidget: React.FC<ParamSliderWidgetProps> = ({
  fillOrigin = 'left',
  id,
  name,
  label,
  value,
  min,
  max,
  step,
  unit = '',
  decimals,
  nominalDefault,
  colorTheme = 'cobalt',
  disabled = false,
  infoPopover,
  onChange,
  onCommit,
  formatValue,
  stops,
}) => {
  const fallbackSlug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const inputId = id || `slider-${fallbackSlug}-input`;
  const inputName = name || `slider_${fallbackSlug.replace(/-/g, '_')}`;
  const effectiveDecimals = decimals !== undefined ? decimals : getPrecisionFromStep(step);

  const getFormattedValue = (v: number) => (stops ? stops[Math.round(v)] ?? '' : formatValue ? formatValue(v) : v.toFixed(effectiveDecimals));
  // What a typed field means: a stop's position by its name, else the number; NaN where it is neither.
  const typedValue = (raw: string): number => {
    if (!stops) return parseFloat(raw.replace(/[^0-9.-]/g, ''));
    const bare = (text: string): string => text.trim().toLowerCase().replace(/^m/, '');
    const at = stops.findIndex((stop) => bare(stop) === bare(raw));
    return at < 0 ? Number.NaN : at;
  };

  const [inputValue, setInputValue] = useState<string>(getFormattedValue(value));
  const [isFocused, setIsFocused] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef<boolean>(false);
  const activePointerId = useRef<number | null>(null);
  // A touch that has gone down but not yet moved past the slop: where it began, until its direction is read.
  const pendingTouch = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const preFocusValue = useRef<number>(value);
  // Set by Escape, which has already cancelled the edit: the blur it causes then commits nothing.
  const editCancelled = useRef<boolean>(false);
  // The drag's first and latest values, for `onCommit`; the callback through a ref for the window's Escape listener.
  const dragStartValue = useRef<number>(value);
  const lastValue = useRef<number>(value);
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  const theme = THEME_CLASSES[colorTheme];

  // The field shows the store's value whenever it is not being typed in.
  const formattedValue = getFormattedValue(value);
  useEffect(() => {
    if (!isFocused) {
      setInputValue(formattedValue);
    }
  }, [formattedValue, isFocused]);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isDragging.current) {
        isDragging.current = false;
        try {
          if (containerRef.current && activePointerId.current !== null) {
            containerRef.current.releasePointerCapture(activePointerId.current);
          }
        } catch {
          // Ignore
        }
        useKeyboardStore.getState().cancelTransaction();
        onCommitRef.current?.(dragStartValue.current);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, []);

  const clamp = (v: number): number => Math.min(max, Math.max(min, v));

  const quantizeAndClamp = (v: number): number => {
    const stepped = Math.round(v / step) * step;
    const clamped = clamp(stepped);
    return parseFloat(clamped.toFixed(effectiveDecimals));
  };

  const handleStep = (delta: number) => {
    const rawNext = value + delta * step;
    const next = quantizeAndClamp(rawNext);
    onChange(next);
    onCommit?.(next);
    setInputValue(getFormattedValue(next));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawStr = e.target.value;
    setInputValue(rawStr);

    const parsed = typedValue(rawStr);
    if (!isNaN(parsed) && isFinite(parsed)) {
      if (parsed >= min && parsed <= max) {
        const next = parseFloat(parsed.toFixed(effectiveDecimals));
        onChange(next);
      }
    }
  };

  const handleInputFocus = () => {
    setIsFocused(true);
    preFocusValue.current = value;
    setInputValue(stops ? getFormattedValue(value) : value.toFixed(effectiveDecimals));
    useKeyboardStore.getState().startTransaction();
  };

  // The one end of a typed edit, whichever key ends it (Enter and Tab both blur): the value is clamped and
  // quantized, written only if it differs, and the transaction commits once (an unchanged state pushes nothing).
  const handleInputBlur = () => {
    setIsFocused(false);
    if (editCancelled.current) {
      editCancelled.current = false;
      return;
    }
    const parsed = typedValue(inputValue);
    if (!isNaN(parsed) && isFinite(parsed)) {
      const next = quantizeAndClamp(parsed);
      if (next !== value) onChange(next);
      onCommit?.(next);
      setInputValue(getFormattedValue(next));
      if (parsed < min || parsed > max) {
        showToast('failed', `${label}: ${inputValue.trim()} is outside ${getFormattedValue(min)} to ${getFormattedValue(max)}${unit ? ' ' + unit : ''}; set to ${getFormattedValue(next)}`);
      } else if (getFormattedValue(next) !== getFormattedValue(parsed)) {
        showToast('failed', `${label}: ${inputValue.trim()} rounded to ${getFormattedValue(next)}${unit ? ' ' + unit : ''} (steps of ${step})`);
      }
    } else {
      setInputValue(getFormattedValue(value));
      showToast('failed', `${label}: "${inputValue.trim()}" is not ${stops ? 'one of the stops' : 'a number'}; kept ${getFormattedValue(value)}${unit ? ' ' + unit : ''}`);
    }
    useKeyboardStore.getState().commitTransaction();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      (e.target as HTMLInputElement).blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      useKeyboardStore.getState().cancelTransaction();
      editCancelled.current = true;
      onCommit?.(preFocusValue.current);
      setInputValue(getFormattedValue(preFocusValue.current));
      (e.target as HTMLInputElement).blur();
    }
  };

  // A value the caller gives outside [min, max] draws its thumb at the track's end: the field says so.
  const outOfRange = value < min || value > max;
  const percentage = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  // The infill spans from its origin to the value, on whichever side of the origin the value is.
  const fillOriginPercent = FILL_ORIGIN_PERCENT[fillOrigin];
  const fillLeftPercent = Math.min(fillOriginPercent, percentage);
  const fillWidthPercent = Math.abs(percentage - fillOriginPercent);

  const nominalRatio =
    nominalDefault !== undefined && nominalDefault >= min && nominalDefault <= max && max > min
      ? (nominalDefault - min) / (max - min)
      : null;
  const nominalPercentage = nominalRatio !== null ? nominalRatio * 100 : null;
  const isAtNominal = nominalDefault !== undefined && Math.abs(value - nominalDefault) < 0.0001;

  const updateFromPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const width = rect.width;
    if (width <= 0) return;

    const pointerX = e.clientX - rect.left;
    let nextValue: number;

    const hasNominal = nominalDefault !== undefined && nominalDefault >= min && nominalDefault <= max;

    if (hasNominal && max > min) {
      const nomRatio = (nominalDefault - min) / (max - min);
      const nominalPx = nomRatio * width;
      const distancePx = Math.abs(pointerX - nominalPx);

      if (distancePx <= MAGNET_THRESHOLD_PX) {
        nextValue = nominalDefault;
      } else {
        const ratio = Math.max(0, Math.min(1, pointerX / width));
        const raw = min + ratio * (max - min);
        nextValue = quantizeAndClamp(raw);
      }
    } else {
      const ratio = Math.max(0, Math.min(1, pointerX / width));
      const raw = min + ratio * (max - min);
      nextValue = quantizeAndClamp(raw);
    }

    onChange(nextValue);
    lastValue.current = nextValue;
    setInputValue(getFormattedValue(nextValue));
  };

  const beginDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    isDragging.current = true;
    activePointerId.current = e.pointerId;
    try {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture fails
    }
    useKeyboardStore.getState().startTransaction();
    dragStartValue.current = value;
    lastValue.current = value;
    updateFromPointer(e);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) {
      return;
    }
    if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).closest('button')) {
      return;
    }
    if (e.pointerType === 'touch') {
      // A finger moves nothing until its direction is known; the container's `touch-pan-y` leaves the
      // vertical pan to the browser.
      pendingTouch.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }
    beginDrag(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    const pending = pendingTouch.current;
    if (pending && pending.pointerId === e.pointerId) {
      const dx = e.clientX - pending.x;
      const dy = e.clientY - pending.y;
      if (Math.hypot(dx, dy) < TOUCH_DIRECTION_SLOP_PX) return;
      pendingTouch.current = null;
      if (Math.abs(dx) > Math.abs(dy)) {
        beginDrag(e);
      } else {
        // Vertical: the slider lets go so the panel scrolls.
        try {
          (e.target as HTMLElement).releasePointerCapture(e.pointerId);
        } catch {
          // Ignore if not captured
        }
      }
      return;
    }
    if (!isDragging.current) return;
    updateFromPointer(e);
  };

  // Pointer up and pointer cancel both end the drag and commit it.
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pendingTouch.current = null;
    if (isDragging.current) {
      isDragging.current = false;
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
      onCommit?.(lastValue.current);
      useKeyboardStore.getState().commitTransaction();
    }
  };

  return (
    <div
      ref={containerRef}
      data-disabled={disabled ? 'true' : undefined}
      aria-disabled={disabled ? 'true' : undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative w-full h-12 bg-void border ${
        disabled
          ? 'border-glacier/10 opacity-50 cursor-not-allowed'
          : `border-glacier/20 ${TONE_HOVER[colorTheme]} cursor-ew-resize`
      } rounded-lg z-0 flex items-center justify-between px-3.5 select-none touch-pan-y transition group shadow-sm`}
    >
      {/* Background Track & Infill Clipping Layer */}
      <div className="absolute inset-0 rounded-lg overflow-hidden pointer-events-none">
        {/* Dynamic Infill Background Bar */}
        <div
          className={`absolute top-0 bottom-0 bg-gradient-to-r ${theme.infillGradient} transition-all`}
          style={{ left: `${fillLeftPercent}%`, width: `${fillWidthPercent}%` }}
        />

        {/* Nominal Default Track Notch: two dots wider than the thumb's line, so the mark shows with the thumb on
            it (a board opens at its defaults) and stays whole at either end of the track. */}
        {nominalPercentage !== null && (
          <div
            className="absolute top-0 bottom-0 z-10 flex flex-col items-center justify-between py-1 -translate-x-1/2"
            style={{ left: `clamp(0.25rem, ${nominalPercentage}%, calc(100% - 0.25rem))` }}
            title={`Nominal Default: ${stops && nominalDefault !== undefined ? getFormattedValue(nominalDefault) : nominalDefault}${unit ? ' ' + unit : ''}`}
          >
            <div
              className={`w-1.5 h-1.5 rounded-full transition-colors ${
                isAtNominal ? theme.tickActive : 'bg-glacier/40'
              }`}
            />
            <div
              className={`w-1.5 h-1.5 rounded-full transition-colors ${
                isAtNominal ? theme.tickActive : 'bg-glacier/40'
              }`}
            />
          </div>
        )}

        {/* Active Value Thumb Indicator */}
        <div
          className={`absolute top-0 bottom-0 w-0.5 ${theme.thumb} z-10 transition-all duration-75`}
          style={{ left: `${percentage}%` }}
        />
      </div>

      {/* Parameter Label & Optional Info Popover */}
      <div className="relative z-10 flex items-center gap-1.5 pointer-events-auto">
        {infoPopover && (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="cursor-default"
          >
            <InfoPopover title={infoPopover.title} content={infoPopover.content} />
          </div>
        )}
        <label
          htmlFor={inputId}
          className={`font-medium text-sm font-mono transition-colors pointer-events-none ${
            disabled ? 'text-wool/50' : 'text-wool group-hover:text-pastel'
          }`}
        >
          {label}
        </label>
      </div>

      {/* Value Controls: Minus, Input, Plus */}
      <div className="relative z-10 flex items-center gap-1 bg-card/90 backdrop-blur-sm px-2 py-1 rounded-md border border-glacier/20 cursor-default shadow-sm">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleStep(-1);
          }}
          disabled={disabled || value <= min}
          className={`p-1 rounded text-wool ${theme.stepperHover} hover:bg-forest disabled:opacity-30 disabled:cursor-not-allowed transition`}
          title="Decrease"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center">
          <input
            id={inputId}
            name={inputName}
            type="text"
            disabled={disabled}
            value={inputValue}
            onFocus={handleInputFocus}
            onChange={handleInputChange}
            onBlur={handleInputBlur}
            onKeyDown={handleKeyDown}
            title={outOfRange ? `${label} is ${getFormattedValue(value)}, outside this slider's range ${getFormattedValue(min)} to ${getFormattedValue(max)}` : undefined}
            className={`w-14 text-center bg-transparent ${
              disabled ? 'text-wool/40 cursor-not-allowed' : outOfRange ? 'text-rust' : theme.text
            } font-mono font-bold text-sm focus:outline-none focus:text-pastel`}
          />
          {unit && <span className="text-xs text-wool/80 font-mono ml-0.5 mr-0.5">{unit}</span>}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleStep(1);
          }}
          disabled={disabled || value >= max}
          className={`p-1 rounded text-wool ${theme.stepperHover} hover:bg-forest disabled:opacity-30 disabled:cursor-not-allowed transition`}
          title="Increase"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
