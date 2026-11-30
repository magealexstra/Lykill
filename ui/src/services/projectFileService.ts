/**
 * Browser-native file I/O: what the Export tab downloads (a board project, a craft file, a hand profile, each as JSON)
 * and what Load reads (every file of one pick, told apart by content: `projectFileService.kinds`). The same in both
 * versions; nothing here reaches a server.
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { type PickedFile, pickedFileOf } from './projectFileService.kinds';

/** The suffix of an exported board project's file name. */
export const PROJECT_FILE_SUFFIX = '.lykill.json';

/** `value` downloaded as the JSON file `fileName` (2-space JSON, as the files on disk are). */
export function downloadJsonFile(value: unknown, fileName: string): void {
  const blob = new Blob([`${JSON.stringify(value, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/** The text of `file`, or why it could not be read. */
function textOf(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const raw = e.target?.result;
      if (typeof raw === 'string') resolve(raw);
      else reject(new Error(`${file.name} could not be read as text.`));
    };
    reader.onerror = () => reject(new Error(`${file.name} could not be read.`));
    reader.readAsText(file);
  });
}

/** Every file of a pick, in the order picked: each read and told apart by its content, or refused by name. */
export async function readPickedFiles(files: readonly File[]): Promise<PickedFile[]> {
  return Promise.all(files.map(async (file): Promise<PickedFile> => {
    try {
      return pickedFileOf(file.name, await textOf(file));
    } catch (err) {
      return { fileName: file.name, refusal: err instanceof Error ? err.message : String(err) };
    }
  }));
}
