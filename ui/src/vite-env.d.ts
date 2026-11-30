/// <reference types="vite/client" />

declare module '*.wasm?url' {
  const url: string;
  export default url;
}

/**
 * `virtual:asset-credits`, made by `vite.notices.ts` (`assetCreditsPlugin`) from the files as they stand: the font
 * folders under `assets/fonts/` with their license texts, and the license file at the repository's root (`null`
 * where there is none).
 */
declare module 'virtual:asset-credits' {
  export const fontCredits: ReadonlyArray<import('@/components/studio/credits/credits.libraries').FontCredit>;
  export const ownLicense: import('@/components/studio/credits/credits.libraries').LicenseText | null;
}

/**
 * Which version this build is (the `define` in `vite.config.ts`): `true` in the site version (`vite build --mode site`),
 * which has no server and writes no file; `false` in the repository version (the dev server and the plain build),
 * which adds the writers into `assets/`. A site build folds every branch behind it out of the bundle.
 */
declare const __LYKILL_SITE__: boolean;

/**
 * Where the site's Support button leads (the `define` in `vite.config.ts`), read at build time from an env file the
 * repository does not hold; `null` in every build but a site build that was given one, and then there is no button.
 */
declare const __LYKILL_SUPPORT_URL__: string | null;

/** The text renderer under drei's `Text`; it ships no types. Only its one setting the app uses is declared. */
declare module 'troika-three-text' {
  export function configureTextBuilder(config: { useWorker?: boolean }): void;
}
