import { Check } from 'lucide-react';
import type { ChromeLayout } from '../data/themes';
import './WindowPreviews.css';

const choices = [
  ['compact-top-bar', 'Top bar'],
  ['vertical-sidebar', 'Sidebar'],
  ['collapsed-sidebar', 'Compact sidebar'],
] as const;

function MiniWindow({ layout, radius = 5 }: { layout: ChromeLayout; radius?: number }) {
  return <span className="mini-window" data-layout={layout} aria-hidden="true">
    <span className="mini-tabs">{[0, 1, 2].map(i => <span key={i}><i /></span>)}</span>
    <span className="mini-document" style={{ borderRadius: radius }}>
      <span /><span /><span />
    </span>
  </span>;
}

export function LayoutPicker({ layout, select }: { layout: ChromeLayout; select: (layout: ChromeLayout) => void }) {
  return <div className="layout-choices" role="group" aria-label="Tab layout">
    <strong>Tab layout</strong>
    <div>{choices.map(([id, label]) =>
      <button key={id} type="button" aria-pressed={layout === id} onClick={() => select(id)}>
        <MiniWindow layout={id} />
        <span className="layout-caption">{label}{layout === id && <Check size={15} aria-hidden="true" />}</span>
      </button>)}</div>
  </div>;
}

export function GlassPreview({ layout, enabled, color, tint, radius }: {
  layout: ChromeLayout; enabled: boolean; color: string; tint: number; radius: number;
}) {
  return <span className="glass-sample" aria-hidden="true" data-glass={enabled}>
    <span className="glass-frame" style={{ backgroundColor: enabled
      ? `color-mix(in srgb, ${color} ${tint}%, transparent)` : 'var(--bg-canvas-mid)' }}>
      <MiniWindow layout={layout} radius={radius * .55} />
    </span>
  </span>;
}
