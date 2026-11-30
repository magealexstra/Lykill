/**
 * Lint gate. `npm run lint` lints `src/` and `scripts/morph/`;
 * `npm run gate` runs tsc, lint and the tests in that order.
 *
 * Project rules live in the local `lykill` plugin so each has its own id and
 * severity. Four are the core `no-restricted-syntax` rule under a project name
 * (one AST selector list each); `no-emoji` is a source-text scan because
 * selectors cannot see comments and the docs ban emoji in comments too.
 * There is no directory freeze; directory barrels are the import point by convention.
 *
 * Severity rule: a rule with zero pre-existing
 * violations ships as `error`; a rule with violations ships as `warn` and is
 * promoted to `error` when its cleanup is done.
 */
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import { builtinRules } from 'eslint/use-at-your-own-risk';

const restrictedSyntax = builtinRules.get('no-restricted-syntax');

// ---- selectors --------------------------------------------------------------
// Hex (#rgb, #rgba, #rrggbb, #rrggbbaa) or rgb()/rgba()/hsl()/hsla() not wrapping var(--token).
const COLOUR = String.raw`/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3}[0-9a-fA-F]?)\b|\b(rgba?|hsla?)\((?!\s*var\()/`;
const COLOUR_MSG = 'Hardcoded colour literal. Use a semantic token (var(--token) or a token class) defined in the root palette (QUEST_MANUAL Invariant 8, app-ui-theme-instruct.md).';
const colourSelectors = [
  { selector: `Literal[value=${COLOUR}]`, message: COLOUR_MSG },
  { selector: `TemplateElement[value.raw=${COLOUR}]`, message: COLOUR_MSG },
  { selector: `JSXText[value=${COLOUR}]`, message: COLOUR_MSG },
  { selector: String.raw`Literal[raw=/^0x[0-9a-fA-F]{6}$/]`, message: `${COLOUR_MSG} (0xRRGGBB number)` },
];

// Tailwind default-palette classes count as hardcoded (QUEST_MANUAL Invariant 8).
const PALETTE = String.raw`/(^|[\s:'"\x60])(bg|text|border|ring|fill|stroke|from|via|to|outline|divide|placeholder|accent|caret|shadow|decoration)-((slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(50|[1-9]00|950)|white|black)(?![\w-])/`;
const PALETTE_MSG = 'Tailwind palette class (red-500, gray-700, white, black) counts as a hardcoded colour. Use the project token classes (QUEST_MANUAL Invariant 8).';
const paletteSelectors = [
  { selector: `Literal[value=${PALETTE}]`, message: PALETTE_MSG },
  { selector: `TemplateElement[value.raw=${PALETTE}]`, message: PALETTE_MSG },
];

// text-[Npx] / leading-[Npx] (the design system's type scale).
const PX = String.raw`/(text|leading)-\[\d+(\.\d+)?px\]/`;
const PX_MSG = 'Pixel type literal. Use the rem scale: text-3xs / text-2xs / text-xs-plus or a Tailwind size (studio_ui_design_system.md 5.1).';
const pxSelectors = [
  { selector: `Literal[value=${PX}]`, message: PX_MSG },
  { selector: `TemplateElement[value.raw=${PX}]`, message: PX_MSG },
];

// `?? 0` / `?? ''` on lykill-board.json switch fields (NS board canonical spec 6.3;
// renderer contract: no silent defaults). Fields unambiguous on any object, plus
// id/side/x/y when the object is named like a switch or board.
const EMPTY = String.raw`/^(0|''|"")$/`;
const BOARD_ONLY = '/^(col|row|rotationDeg|anatomicalCol|thumbGroupId|unitWidth)$/';
const BOARD_NAMED = '/^(id|side|x|y)$/';
const SWITCHY = '/(^sw$|^s$|switch|Switch|board|Board)/';
const FALLBACK_MSG = 'Silent default on a board field. A board that reaches here was validated; read the field, or throw naming the board and field.';
const NULLISH = `LogicalExpression[operator='??'][right.raw=${EMPTY}]`;
const fallbackSelectors = [
  `${NULLISH}[left.type='MemberExpression'][left.property.name=${BOARD_ONLY}]`,
  `${NULLISH}[left.type='ChainExpression'][left.expression.property.name=${BOARD_ONLY}]`,
  `${NULLISH}[left.type='MemberExpression'][left.property.name=${BOARD_NAMED}][left.object.name=${SWITCHY}]`,
  `${NULLISH}[left.type='ChainExpression'][left.expression.property.name=${BOARD_NAMED}][left.expression.object.name=${SWITCHY}]`,
].map((selector) => ({ selector, message: FALLBACK_MSG }));

// Emoji code points anywhere in the file, comments included (app-ui-theme-instruct.md 1,
// studio_ui_design_system.md 6.1). (c), (r) and TM are pictographic but not emoji.
const EMOJI = /(?![\u00A9\u00AE\u2122])\p{Extended_Pictographic}/gu;
const noEmoji = {
  meta: { type: 'problem', schema: [], docs: { description: 'Zero-emoji standard' } },
  create(context) {
    return {
      Program() {
        const source = context.sourceCode;
        for (const m of source.text.matchAll(EMOJI)) {
          const cp = m[0].codePointAt(0).toString(16).toUpperCase();
          context.report({ loc: source.getLocFromIndex(m.index), message: `Emoji code point U+${cp}. Use a Lucide icon or a plain text tag ([ WARNING ]).` });
        }
      },
    };
  },
};

const lykill = {
  rules: {
    'no-colour-literal': restrictedSyntax,
    'no-palette-class': restrictedSyntax,
    'no-px-type-scale': restrictedSyntax,
    'no-board-field-fallback': restrictedSyntax,
    'no-emoji': noEmoji,
  },
};

export default tseslint.config(
  { ignores: ['dist/**', 'scratch/**', 'node_modules/**', 'src/node_modules/**'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
  {
    files: ['src/**/*.{ts,tsx}', 'scripts/morph/**/*.ts'],
    plugins: { lykill },
    rules: {
      'lykill/no-px-type-scale': ['error', ...pxSelectors],
      'lykill/no-emoji': 'error',
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/tests/**'],
    rules: {
      'lykill/no-colour-literal': ['error', ...colourSelectors],
      'lykill/no-palette-class': ['error', ...paletteSelectors],
      'lykill/no-board-field-fallback': ['error', ...fallbackSelectors],
    },
  },
  {
    // Recommended rules the cleanup brought to zero: errors now.
    files: ['src/**/*.{ts,tsx}', 'scripts/morph/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': 'error',
      '@typescript-eslint/ban-ts-comment': 'error',
      'prefer-const': 'error',
      'no-useless-assignment': 'error',
      'no-empty': 'error',
    },
  },
);
