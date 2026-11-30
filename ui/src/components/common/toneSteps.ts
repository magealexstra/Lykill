/**
 * The tone steps, one set for every tone-bordered control in the studio: the three axis tones (X and Pitch coral, Y and
 * Roll sage, Z and Yaw cobalt) and the stage tones (sage for Plate, Walls and Base, rust for Export, waters for Matrix
 * and Craft, amethyst for the Hand modal, aurora for the Edit menu), the hardware tone (glacier: screws, inserts, feet, bump-ons,
 * the parts on the walls, tolerances), coral also being the fault tone, and the border's strength by state. Resting is
 * the tone at 70 percent on a 2 px border, hover 85, selected the full tone; a disabled control is the whole element at half
 * opacity on a 1 px border. An unselected option in a group is faint (`TONE_OPTION`), so the selected one lights.
 * A change here is the change everywhere (`studio_ui_design_system.md`, the tone steps).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export type Tone = 'coral' | 'sage' | 'cobalt';

/** Every tone a control can wear: the axis tones and the stage tones. */
export type StepTone = Tone | 'rust' | 'waters' | 'amethyst' | 'aurora' | 'glacier';

/** The stages that own facts the app shows: Matrix and Craft pick what is built, Plate, Walls and Base are the solids,
 * Export writes it out, Hand is the Hand modal, Edit the Edit menu. */
export type StageName = 'matrix' | 'craft' | 'plate' | 'walls' | 'base' | 'export' | 'hand' | 'edit';

/** The tone each stage wears, the one place a stage's token is named: a reader that wants a stage's colour reads it
 * here by the stage's name, so a change of a stage's token is a change of one line. */
export const STAGE_TONE: Record<StageName, StepTone> = {
  matrix: 'waters',
  craft: 'waters',
  plate: 'sage',
  walls: 'sage',
  base: 'sage',
  export: 'rust',
  hand: 'amethyst',
  edit: 'aurora',
};

export const TONE_TEXT: Record<StepTone, string> = {
  coral: 'text-coral',
  sage: 'text-sage',
  cobalt: 'text-cobalt',
  rust: 'text-rust',
  waters: 'text-waters',
  amethyst: 'text-amethyst',
  aurora: 'text-aurora',
  glacier: 'text-glacier',
};

/** The resting border: 2 px at 70 percent. */
export const TONE_BORDER: Record<StepTone, string> = {
  coral: 'border-2 border-coral/70',
  sage: 'border-2 border-sage/70',
  cobalt: 'border-2 border-cobalt/70',
  rust: 'border-2 border-rust/70',
  waters: 'border-2 border-waters/70',
  amethyst: 'border-2 border-amethyst/70',
  aurora: 'border-2 border-aurora/70',
  glacier: 'border-2 border-glacier/70',
};

/** The hover border: 85 percent. */
export const TONE_HOVER: Record<StepTone, string> = {
  coral: 'hover:border-coral/85',
  sage: 'hover:border-sage/85',
  cobalt: 'hover:border-cobalt/85',
  rust: 'hover:border-rust/85',
  waters: 'hover:border-waters/85',
  amethyst: 'hover:border-amethyst/85',
  aurora: 'hover:border-aurora/85',
  glacier: 'hover:border-glacier/85',
};

/** The selected border: 2 px at the full tone. */
export const TONE_SELECTED: Record<StepTone, string> = {
  coral: 'border-2 border-coral',
  sage: 'border-2 border-sage',
  cobalt: 'border-2 border-cobalt',
  rust: 'border-2 border-rust',
  waters: 'border-2 border-waters',
  amethyst: 'border-2 border-amethyst',
  aurora: 'border-2 border-aurora',
  glacier: 'border-2 border-glacier',
};

/** An unselected option in a group where one option is selected (the frame selector, the step pickers, a chip row):
 * faint, a 1 px border at 20 percent with wool text, lit on hover; the selected option is `TONE_SELECTED`. */
export const TONE_OPTION: Record<StepTone, string> = {
  coral: 'border border-coral/20 text-wool hover:text-pastel hover:border-coral/40',
  sage: 'border border-sage/20 text-wool hover:text-pastel hover:border-sage/40',
  cobalt: 'border border-cobalt/20 text-wool hover:text-pastel hover:border-cobalt/40',
  rust: 'border border-rust/20 text-wool hover:text-pastel hover:border-rust/40',
  waters: 'border border-waters/20 text-wool hover:text-pastel hover:border-waters/40',
  amethyst: 'border border-amethyst/20 text-wool hover:text-pastel hover:border-amethyst/40',
  aurora: 'border border-aurora/20 text-wool hover:text-pastel hover:border-aurora/40',
  glacier: 'border border-glacier/20 text-wool hover:text-pastel hover:border-glacier/40',
};

/** A disabled control: half opacity, a 1 px border, no pointer. */
export const TONE_DISABLED = 'disabled:opacity-50 disabled:border disabled:cursor-not-allowed';

/**
 * THE TOOL THEME: the look of the tools on the selection, floating over the viewport and all three wearing it: the edit
 * bar (`viewport/FloatingTransformToolbar.tsx`), the DOF card (`studio/edit/EditNudgeSection*.tsx`: its frame, never its
 * axis colours, which are its own scheme) and the part picker the bar's Change Switch opens (`viewport/PartPickerModal/`).
 * The frame is cobalt (the container borders, the titles, the option groups: the bar's tool and scope groups, the card's
 * rules); an action is waters (a button that does something: Snap, Join, Change Switch, Edit Menu, Align, Zero, Apply);
 * the active highlight is aurora (the outline a bar button and its twin on the DOF card share while one is hovered, and
 * the picker's chosen entry); danger is coral (Delete). Nothing here is a new token: a tool reads its tone from this
 * object and the class from the steps below. The viewport's own selection and hover outlines stay blue and are not this
 * theme's. A change of a name here is the change in all three tools.
 */
export const TOOL_THEME = { frame: 'cobalt', action: 'waters', active: 'aurora', danger: 'coral' } as const satisfies Record<string, StepTone>;

/** The theme's container borders, by tone (the container borders the steps above do not cover): a card or a modal's
 * frame and its rules, a nested group, a divider inside a group, a readout field (focus lights it in the tone given),
 * a static badge. */
export const TONE_FRAME: Record<StepTone, { card: string; group: string; divider: string; field: string; focus: string; badge: string }> = {
  coral: { card: 'border-coral/25', group: 'border-coral/20', divider: 'border-coral/15', field: 'border-coral/30', focus: 'focus:border-coral', badge: 'border-coral/40' },
  sage: { card: 'border-sage/25', group: 'border-sage/20', divider: 'border-sage/15', field: 'border-sage/30', focus: 'focus:border-sage', badge: 'border-sage/40' },
  cobalt: { card: 'border-cobalt/25', group: 'border-cobalt/20', divider: 'border-cobalt/15', field: 'border-cobalt/30', focus: 'focus:border-cobalt', badge: 'border-cobalt/40' },
  rust: { card: 'border-rust/25', group: 'border-rust/20', divider: 'border-rust/15', field: 'border-rust/30', focus: 'focus:border-rust', badge: 'border-rust/40' },
  waters: { card: 'border-waters/25', group: 'border-waters/20', divider: 'border-waters/15', field: 'border-waters/30', focus: 'focus:border-waters', badge: 'border-waters/40' },
  amethyst: { card: 'border-amethyst/25', group: 'border-amethyst/20', divider: 'border-amethyst/15', field: 'border-amethyst/30', focus: 'focus:border-amethyst', badge: 'border-amethyst/40' },
  aurora: { card: 'border-aurora/25', group: 'border-aurora/20', divider: 'border-aurora/15', field: 'border-aurora/30', focus: 'focus:border-aurora', badge: 'border-aurora/40' },
  glacier: { card: 'border-glacier/25', group: 'border-glacier/20', divider: 'border-glacier/15', field: 'border-glacier/30', focus: 'focus:border-glacier', badge: 'border-glacier/40' },
};

/** The text of a control that lights on hover, by tone. */
export const TONE_HOVER_TEXT: Record<StepTone, string> = {
  coral: 'hover:text-coral',
  sage: 'hover:text-sage',
  cobalt: 'hover:text-cobalt',
  rust: 'hover:text-rust',
  waters: 'hover:text-waters',
  amethyst: 'hover:text-amethyst',
  aurora: 'hover:text-aurora',
  glacier: 'hover:text-glacier',
};

/** The outline of the active highlight: one pixel, offset so a bordered element keeps its own border. */
export const TONE_OUTLINE: Record<StepTone, string> = {
  coral: 'outline outline-1 outline-offset-1 outline-coral',
  sage: 'outline outline-1 outline-offset-1 outline-sage',
  cobalt: 'outline outline-1 outline-offset-1 outline-cobalt',
  rust: 'outline outline-1 outline-offset-1 outline-rust',
  waters: 'outline outline-1 outline-offset-1 outline-waters',
  amethyst: 'outline outline-1 outline-offset-1 outline-amethyst',
  aurora: 'outline outline-1 outline-offset-1 outline-aurora',
  glacier: 'outline outline-1 outline-offset-1 outline-glacier',
};

/** The fill of a filled button (the picker's Add and Apply), by tone. */
export const TONE_FILL: Record<StepTone, string> = {
  coral: 'bg-coral',
  sage: 'bg-sage',
  cobalt: 'bg-cobalt',
  rust: 'bg-rust',
  waters: 'bg-waters',
  amethyst: 'bg-amethyst',
  aurora: 'bg-aurora',
  glacier: 'bg-glacier',
};
