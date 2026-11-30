/**
 * The Assign panel's checklist: one to-do line per item, a tick box (ticked when done, plain and empty when not)
 * and the label; what is still to do sits in the line's info popover, never inline. A line still to do wears aurora, the
 * user's to-do on their own edits, a done tick sage; the list is never a gate. `AssignChecksCard` is the list in its card.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { InfoPopover } from '@/components/common/InfoPopover';
import type { AssignCheck, AssignCheckStatus } from './EditAssign.checks';
import { ASSIGN_CARDS } from './EditAssign.groups';

const CHECKLIST_INFO_REPOSITORY = 'What Welled and the thumb swap will need from this assignment, ticked off as you go. It is a to-do list only: a save is never held by it, and the assignment is written as it stands, complete or not. A line still to do opens its detail here. A note (a column spread wider than one key pitch in flat X) is information, not a to-do.';
const CHECKLIST_INFO_SITE = 'What Welled and the thumb swap will need from this assignment, ticked off as you go. It is a to-do list only: an export is never held by it, and the assignment is carried as it stands, complete or not. A line still to do opens its detail here. A note (a column spread wider than one key pitch in flat X) is information, not a to-do.';
const CHECKLIST_INFO = __LYKILL_SITE__ ? CHECKLIST_INFO_SITE : CHECKLIST_INFO_REPOSITORY;

const TAGS: Record<AssignCheckStatus, { text: string; spoken: string; className: string }> = {
  done: { text: '[x]', spoken: 'Done', className: 'text-sage' },
  todo: { text: '[ ]', spoken: 'To do', className: 'text-aurora' },
  note: { text: '[-]', spoken: 'Note', className: 'text-wool' },
};

const AssignChecksList: React.FC<{ checks: AssignCheck[] }> = ({ checks }) => (
  <ul className="space-y-1.5">
    {checks.map((check) => {
      const tag = TAGS[check.status];
      return (
        <li key={check.id} className="flex items-center gap-2 px-2.5 py-1.5 rounded bg-forest/60 border border-aurora/20 text-xs-plus font-mono">
          <span role="img" aria-label={tag.spoken} className={`shrink-0 font-semibold whitespace-pre ${tag.className}`}>{tag.text}</span>
          <span className={`flex-1 ${check.status === 'todo' ? 'text-aurora' : 'text-wool'}`}>{check.label}</span>
          {check.detail.length > 0 && (
            <InfoPopover
              title={check.label}
              content={(
                <ul className="space-y-1">
                  {check.detail.map((line) => <li key={line}>{line}</li>)}
                </ul>
              )}
            />
          )}
        </li>
      );
    })}
  </ul>
);

export const AssignChecksCard: React.FC<{ checks: AssignCheck[] }> = ({ checks }) => (
  <div className={ASSIGN_CARDS.aurora}>
    <div className="flex items-center justify-between">
      <span className="text-xs-plus font-semibold uppercase tracking-wide text-aurora">Checklist</span>
      <InfoPopover
        title="Checklist"
        content={CHECKLIST_INFO}
      />
    </div>
    <AssignChecksList checks={checks} />
  </div>
);
