/**
 * The pieces the Credits and licenses window is drawn from: a section (a card with its title, its count and what it
 * is), and the rows of each kind of record: boards, parts, fonts, libraries. Rows stand in a grid that chooses its own
 * columns from the width it has, one column on a phone. A field its record leaves empty reads "not recorded" in the
 * fault tone and its row wears a badge saying so; a web address in a record's text is a link that opens apart.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { TONE_FRAME, TONE_TEXT } from '@/components/common/toneSteps';
import type { LicenseText } from './credits.libraries';
import { isGap, NOT_RECORDED, splitAtLinks, type BoardCreditRow, type FontCreditRow, type PartCreditRow } from './credits.records';
import { siteRootFile, type LibrariesState } from './credits.useLibraries';

const TONE = 'cobalt';

const LINK_CLASS = `${TONE_TEXT.waters} underline underline-offset-2 hover:text-pastel break-all`;
const ROW_GRID = 'grid gap-2 grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))]';
const ROW_CLASS = `min-w-0 bg-forest/60 border ${TONE_FRAME[TONE].group} rounded-lg p-3 space-y-1`;
const GAP_ROW_CLASS = `min-w-0 bg-forest/60 border ${TONE_FRAME.coral.field} rounded-lg p-3 space-y-1`;

const ExternalLink: React.FC<{ href: string; children: React.ReactNode }> = ({ href, children }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>{children}</a>
);

/** A record's text, its web addresses drawn as links. */
const RecordText: React.FC<{ text: string }> = ({ text }) => (
  <>
    {splitAtLinks(text).map((part, i) => (part.href === null
      ? <React.Fragment key={i}>{part.text}</React.Fragment>
      : <ExternalLink key={i} href={part.href}>{part.text}</ExternalLink>))}
  </>
);

/** One labelled field of a row; an empty one reads "not recorded", and any gap wears the fault tone. */
const Field: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <p className="text-xs font-sans leading-relaxed break-words">
    <span className="font-mono text-2xs uppercase tracking-wider text-wool/80">{label} </span>
    {isGap(value)
      ? <span className={`${TONE_TEXT.coral} font-mono`}>{value.trim() === '' ? NOT_RECORDED : value}</span>
      : <span className="text-pastel"><RecordText text={value} /></span>}
  </p>
);

const RowHead: React.FC<{ name: string; gap: boolean }> = ({ name, gap }) => (
  <div className="flex flex-wrap items-center gap-2">
    <h5 className="min-w-0 text-xs font-mono font-bold text-pastel break-words">{name}</h5>
    {gap && <span className={`px-1.5 py-0.5 rounded text-2xs font-mono font-semibold border ${TONE_FRAME.coral.badge} ${TONE_TEXT.coral}`}>record incomplete</span>}
  </div>
);

interface SectionProps {
  title: string;
  count?: number;
  note?: string;
  children: React.ReactNode;
}

export const Section: React.FC<SectionProps> = ({ title, count, note, children }) => (
  <section className={`p-3.5 rounded-lg bg-forest-surface/80 border ${TONE_FRAME[TONE].card} shadow-sm space-y-3`}>
    <div className="space-y-1">
      <h3 className={`text-sm font-mono font-bold uppercase tracking-wider ${TONE_TEXT[TONE]}`}>
        {title}{count !== undefined && <span className="text-wool font-semibold"> ({count})</span>}
      </h3>
      {note !== undefined && <p className="text-xs text-wool font-sans leading-relaxed">{note}</p>}
    </div>
    {children}
  </section>
);

/** A license text, folded under its file's name until it is opened. */
export const LicenseTextBlock: React.FC<{ license: LicenseText }> = ({ license }) => (
  <details className={`bg-void border ${TONE_FRAME[TONE].field} rounded-md`}>
    <summary className="px-2.5 py-1.5 text-xs font-mono text-wool hover:text-pastel cursor-pointer">{license.file}</summary>
    <pre className="px-2.5 pb-2.5 text-2xs font-mono text-wool whitespace-pre-wrap break-words">{license.text}</pre>
  </details>
);

export const BoardRows: React.FC<{ rows: readonly BoardCreditRow[] }> = ({ rows }) => (
  <div className={ROW_GRID}>
    {rows.map((row) => (
      <div key={row.id} className={row.gap ? GAP_ROW_CLASS : ROW_CLASS}>
        <RowHead name={row.name} gap={row.gap} />
        <Field label="Author" value={row.author} />
        <Field label="License" value={row.license} />
        {row.repoUrl !== '' && (
          <p className="text-xs font-sans leading-relaxed">
            <span className="font-mono text-2xs uppercase tracking-wider text-wool/80">Source </span>
            <ExternalLink href={row.repoUrl}>{row.repoUrl}</ExternalLink>
          </p>
        )}
        {row.commitSha !== '' && <p className="text-2xs font-mono text-wool/80 break-all">Revision {row.commitSha}</p>}
      </div>
    ))}
  </div>
);

export const PartRows: React.FC<{ rows: readonly PartCreditRow[] }> = ({ rows }) => (
  <div className={ROW_GRID}>
    {rows.map((row) => (
      <div key={row.id} className={row.gap ? GAP_ROW_CLASS : ROW_CLASS}>
        <RowHead name={row.name} gap={row.gap} />
        <Field label="Author" value={row.author} />
        <Field label="License" value={row.license} />
      </div>
    ))}
  </div>
);

export const FontRows: React.FC<{ rows: readonly FontCreditRow[] }> = ({ rows }) => (
  <div className={ROW_GRID}>
    {rows.map((row) => (
      <div key={row.folder} className={row.gap ? GAP_ROW_CLASS : ROW_CLASS}>
        <RowHead name={row.folder} gap={row.gap} />
        <p className="text-2xs font-mono text-wool/80 break-all">{row.fontFiles.join(', ')}</p>
        {row.copyright.map((line) => (
          <p key={line} className="text-xs font-sans text-pastel leading-relaxed break-words"><RecordText text={line} /></p>
        ))}
        <Field label="License" value={row.licenseNames.join('; ')} />
        {row.licenses.map((license) => <LicenseTextBlock key={license.file} license={license} />)}
      </div>
    ))}
  </div>
);

export const LibraryRows: React.FC<{ state: LibrariesState }> = ({ state }) => {
  if (state.kind === 'dev') {
    return <p className="text-xs font-mono text-wool">The library list is written by a build (npm run build). The dev server bundles nothing, so it has no list to show.</p>;
  }
  if (state.kind === 'loading') return <p className="text-xs font-mono text-wool">Reading the library list...</p>;
  if (state.kind === 'failed') {
    return <p className={`text-xs font-mono ${TONE_TEXT.coral}`}>The library list could not be read: {state.reason}.</p>;
  }
  const { textFile, libraries } = state.list;
  return (
    <>
      <p className="text-xs font-sans text-pastel leading-relaxed">
        Every package&apos;s full license text: <ExternalLink href={siteRootFile(textFile)}>{textFile}</ExternalLink>
      </p>
      <div className={ROW_GRID}>
        {libraries.map((library) => {
          const gap = library.license === '' || library.licenseFiles.length === 0;
          return (
            <div key={`${library.name}@${library.version}`} className={gap ? GAP_ROW_CLASS : ROW_CLASS}>
              <RowHead name={`${library.name} ${library.version}`} gap={gap} />
              <Field label="License" value={library.license} />
              {library.licenseFiles.length === 0 && <p className={`text-xs font-mono ${TONE_TEXT.coral}`}>No license file was found in the package.</p>}
              {library.shippedAs !== '' && <p className="text-2xs font-sans text-wool/80 leading-relaxed">In the build as: {library.shippedAs}.</p>}
              {library.url !== '' && <p className="text-xs font-sans leading-relaxed"><ExternalLink href={library.url}>{library.url}</ExternalLink></p>}
            </div>
          );
        })}
      </div>
    </>
  );
};
