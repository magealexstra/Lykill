/**
 * HardwareGaugeModal.tree.tsx -- the picker's checkbox tree: Select all, then
 * each group from the catalogs (All screws, All magnets, All sockets by switch standard), then each
 * item with its code, its name and, where the catalog marks its numbers estimated, a badge saying so.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useRef } from 'react';
import { gaugeNodeItemIds, type GaugeItem, type GaugeTreeNode } from '@/components/viewport/hardwareGauge';
import { checkStateOf, toggleIds, type CheckState } from './HardwareGaugeModal.selection';

interface TriStateCheckboxProps {
  id: string;
  state: CheckState;
  onToggle: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}

/** A checkbox whose mixed state is the native indeterminate mark. */
const TriStateCheckbox: React.FC<TriStateCheckboxProps> = ({ id, state, onToggle, disabled, children }) => {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = state === 'mixed';
  }, [state]);
  return (
    <label htmlFor={id} className={`flex items-center gap-2 py-1 px-1.5 rounded-md transition ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer hover:bg-card/60'}`}>
      <input
        ref={ref}
        id={id}
        type="checkbox"
        checked={state === 'checked'}
        aria-checked={state === 'mixed' ? 'mixed' : state === 'checked'}
        onChange={onToggle}
        disabled={disabled}
        className="w-4 h-4 shrink-0 cursor-pointer accent-rust"
      />
      {children}
    </label>
  );
};

interface TreeProps {
  tree: GaugeTreeNode[];
  selected: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
  disabled: boolean;
}

const ItemRow: React.FC<{ item: GaugeItem } & Omit<TreeProps, 'tree'>> = ({ item, selected, onChange, disabled }) => (
  <TriStateCheckbox
    id={`gauge-item-${item.id}`}
    state={selected.has(item.id) ? 'checked' : 'clear'}
    onToggle={() => onChange(toggleIds([item.id], selected))}
    disabled={disabled}
  >
    <span className="w-14 shrink-0 font-mono font-bold text-xs text-pastel">{item.code}</span>
    <span className="flex-1 font-mono text-xs text-wool">{item.label}</span>
    {item.estimated && (
      <span
        className="px-1.5 py-0.5 rounded text-2xs font-mono font-semibold border border-wool/40 text-wool/80 bg-card/60"
        title="The catalog marks this size's numbers as estimated, not sourced"
      >
        estimated
      </span>
    )}
  </TriStateCheckbox>
);

const NodeRows: React.FC<{ node: GaugeTreeNode } & Omit<TreeProps, 'tree'>> = ({ node, ...rest }) => {
  const ids = gaugeNodeItemIds(node);
  return (
    <div>
      <TriStateCheckbox
        id={`gauge-node-${node.id}`}
        state={checkStateOf(ids, rest.selected)}
        onToggle={() => rest.onChange(toggleIds(ids, rest.selected))}
        disabled={rest.disabled}
      >
        <span className="font-mono text-xs font-semibold text-pastel">{node.label}</span>
        <span className="font-mono text-2xs text-wool/70">{ids.length}</span>
      </TriStateCheckbox>
      <div className="ml-6 border-l border-rust/20 pl-2">
        {node.items.map((item) => <ItemRow key={item.id} item={item} {...rest} />)}
        {node.children.map((child) => <NodeRows key={child.id} node={child} {...rest} />)}
      </div>
    </div>
  );
};

export const HardwareGaugeTree: React.FC<TreeProps> = ({ tree, selected, onChange, disabled }) => {
  const allIds = tree.flatMap(gaugeNodeItemIds);
  return (
    <div className="space-y-1">
      <TriStateCheckbox
        id="gauge-select-all"
        state={checkStateOf(allIds, selected)}
        onToggle={() => onChange(toggleIds(allIds, selected))}
        disabled={disabled}
      >
        <span className="font-mono text-xs font-bold uppercase tracking-wider text-pastel">Select all</span>
      </TriStateCheckbox>
      <div className="ml-6 space-y-1">
        {tree.map((node) => (
          <NodeRows key={node.id} node={node} selected={selected} onChange={onChange} disabled={disabled} />
        ))}
      </div>
    </div>
  );
};
