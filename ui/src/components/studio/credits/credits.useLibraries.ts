/**
 * The library list as the Credits and licenses window holds it: fetched from the build's own file
 * (`third-party-notices.json`, written by `vite.notices.ts`) when the window opens. The dev server bundles nothing and
 * writes no list, so there the window is told so (`dev`) and asks for nothing. A list that cannot be read is a
 * failure with its reason, shown in the window; nothing stands in for it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useState } from 'react';
import { NOTICES_LIST_FILE, type LibraryNoticeList } from './credits.libraries';

export type LibrariesState =
  | { kind: 'dev' }
  | { kind: 'loading' }
  | { kind: 'failed'; reason: string }
  | { kind: 'ready'; list: LibraryNoticeList };

/** The address of a file the build writes at the site's root. */
export const siteRootFile = (name: string): string => `${import.meta.env.BASE_URL}${name}`;

async function fetchList(): Promise<LibraryNoticeList> {
  const response = await fetch(siteRootFile(NOTICES_LIST_FILE));
  if (!response.ok) throw new Error(`${NOTICES_LIST_FILE} answered ${response.status}`);
  const list = (await response.json()) as LibraryNoticeList;
  if (!Array.isArray(list.libraries) || typeof list.textFile !== 'string') throw new Error(`${NOTICES_LIST_FILE} is not a library list`);
  return list;
}

export function useLibraries(): LibrariesState {
  const [state, setState] = useState<LibrariesState>(import.meta.env.DEV ? { kind: 'dev' } : { kind: 'loading' });
  useEffect(() => {
    if (import.meta.env.DEV) return undefined;
    let live = true;
    fetchList().then(
      (list) => { if (live) setState({ kind: 'ready', list }); },
      (error: unknown) => { if (live) setState({ kind: 'failed', reason: error instanceof Error ? error.message : String(error) }); },
    );
    return () => { live = false; };
  }, []);
  return state;
}
