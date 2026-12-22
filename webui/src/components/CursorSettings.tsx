import { useEffect, useRef, useState } from 'react';
import { Download, MousePointer2, Upload } from 'lucide-react';

import { encodeCursor, recolorPixels, type CursorIcon as Icon, type CursorPack as Pack } from '../data/customizationFiles';
import { CustomizationFileActions } from './CustomizationFileActions';
const roles = ['Normal', 'Link', 'Text'];
const designs = [
  ['Ember', '#ffad68', '#331b12', 'M3 3L26 17L16 18L21 28L16 30L11 20L4 27Z'],
  ['Glacier', '#bbecff', '#123451', 'M3 3L27 15L16 17L10 28Z'],
  ['Orchid', '#d4b4ff', '#301855', 'M3 3Q18 8 26 19L15 17L8 26Z'],
  ['Mint', '#78efbd', '#113b34', 'M3 3H7V7H11V11H15V15H19V19H13V23H17V29H11V23H8V20H3Z'],
  ['Ink', '#202331', '#ffffff', 'M3 3L24 21L14 19L8 27Z'],
];

function paint(name: string, fill: string, stroke: string, arrow: string): Pack {
  const icons = [arrow, 'M10 16V5Q12 1 15 5V13Q18 10 20 14Q23 12 25 16Q29 15 28 20L25 29H12L4 19Q3 14 10 18Z',
    'M10 4H22V7H18V25H22V28H10V25H14V7H10Z'].map((d, i) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d')!;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2;
    ctx.strokeStyle = stroke;
    ctx.fillStyle = fill;
    const path = new Path2D(d);
    ctx.fill(path);
    ctx.stroke(path);
    return { url: canvas.toDataURL(), x: [3, 12, 16][i], y: [3, 4, 16][i] };
  });
  return { name, icons };
}

async function readIcon(file: File, role: number): Promise<Icon> {
  if (file.size > 1048576) throw Error();
  let bytes = await file.arrayBuffer();
  const view = new DataView(bytes);
  if (bytes.byteLength < 24) throw Error();
  let x = role === 2 ? 16 : 0, y = x;
  let mime = 'image/png';
  if (view.getUint32(0) !== 0x89504e47) {
    const type = view.getUint16(2, true);
    const count = view.getUint16(4, true);
    if (view.getUint16(0) || ![1, 2].includes(type) || !count || count > 128 || 6 + count * 16 > bytes.byteLength) throw Error();
    // CUR shares the ICO container but stores hotspot coordinates in each entry.
    let entry = 6;
    for (let i = 1; i < count; i++) {
      const candidate = 6 + i * 16;
      if (Math.abs((view.getUint8(candidate) || 256) - 32) <
          Math.abs((view.getUint8(entry) || 256) - 32)) entry = candidate;
    }
    const w = view.getUint8(entry) || 256, h = view.getUint8(entry + 1) || 256;
    if (type === 2) {
      x = Math.round(view.getUint16(entry + 4, true) * 32 / w);
      y = Math.round(view.getUint16(entry + 6, true) * 32 / h);
    }
    const start = view.getUint32(entry + 12, true), size = view.getUint32(entry + 8, true);
    if (start < 6 + count * 16 || start + size > bytes.byteLength || size < 16) throw Error();
    if (view.getUint32(start) === 0x89504e47) {
      if (size < 24 || view.getUint32(start + 16) !== w || view.getUint32(start + 20) !== h) throw Error();
      bytes = bytes.slice(start, start + size);
    } else {
      // Decode exactly the selected bitmap so its hotspot and dimensions match.
      const ico = new Uint8Array(22 + size);
      ico.set([0, 0, 1, 0, 1, 0]);
      ico.set(new Uint8Array(bytes, entry, 16), 6);
      const header = new DataView(ico.buffer);
      header.setUint16(10, 1, true);
      header.setUint16(12, view.getUint16(start + 14, true), true);
      header.setUint32(18, 22, true);
      ico.set(new Uint8Array(bytes, start, size), 22);
      bytes = ico.buffer;
      mime = 'image/x-icon';
    }
  } else if (view.getUint32(16) > 512 || view.getUint32(20) > 512) throw Error();
  const image = new Image();
  image.src = URL.createObjectURL(new Blob([bytes], { type: mime }));
  try {
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0, 32, 32);
    if (!ctx.getImageData(0, 0, 32, 32).data.some((v, i) => i % 4 === 3 && v > 100)) throw Error();
    return { url: canvas.toDataURL(), x: Math.min(x, 31), y: Math.min(y, 31) };
  } finally { URL.revokeObjectURL(image.src); }
}

type DraftIcon = { base: Icon; preset?: number; fill: string; outline: string; recolor: boolean };

function draftFor(pack: Pack, preset?: number): DraftIcon[] {
  return pack.icons.map(base => ({ base, preset, fill: designs[preset ?? 0][1],
    outline: designs[preset ?? 0][2], recolor: false }));
}

async function renderIcon(draft: DraftIcon, role: number): Promise<Icon> {
  if (!draft.recolor) return draft.base;
  if (draft.preset !== undefined) return paint('', draft.fill, draft.outline, designs[draft.preset][3]).icons[role];
  // Recolor imported artwork as a two-tone image, retaining alpha and hotspot.
  const image = new Image();
  image.src = draft.base.url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0, 32, 32);
  const pixels = ctx.getImageData(0, 0, 32, 32);
  recolorPixels(pixels.data, draft.fill, draft.outline);
  ctx.putImageData(pixels, 0, 0);
  return { ...draft.base, url: canvas.toDataURL() };
}

export function CursorSettings() {
  const bridge = window.cuquiGecko!;
  const [packs] = useState(() => designs.map(([name, fill, stroke, path]) => paint(name, fill, stroke, path)));
  const [saved, setSaved] = useState<{ active: string; custom?: Icon[] }>(() => JSON.parse(bridge.getCursors()));
  const [editingCustom, setEditingCustom] = useState(saved.active === 'Custom');
  const [draft, setDraft] = useState(() => {
    const selected = packs.findIndex(p => p.name === saved.active);
    return saved.active === 'Custom' && saved.custom
      ? draftFor({ name: 'Custom', icons: saved.custom })
      : draftFor(packs[Math.max(0, selected)], Math.max(0, selected));
  });
  const [rendered, setRendered] = useState(() => ({ source: draft, icons: draft.map(d => d.base) }));
  const [role, setRole] = useState(0);
  const [allRoles, setAllRoles] = useState(true);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    let cancelled = false;
    Promise.all(draft.map(renderIcon)).then(icons => {
      if (!cancelled) setRendered({ source: draft, icons });
    }).catch(() => { if (!cancelled) setStatus('Could not recolor this image. Reset its colors and try again.'); });
    return () => { cancelled = true; };
  }, [draft]);
  const ready = rendered.source === draft && !loading;
  const preview = rendered.icons;
  function apply(pack: Pack) {
    setConfirmDelete(false);
    try {
      setSaved(JSON.parse(bridge.setCursors(JSON.stringify(pack))));
      if (pack.name === 'Custom' && pack.icons === preview) setEditingCustom(true);
      setStatus(pack.name === 'System' ? 'System cursors restored.' : pack.name + ' cursors applied.');
    } catch { setStatus('Could not apply these cursors. Try a different image.'); }
  }
  function updateColors(key: 'fill' | 'outline', value: string) {
    setDraft(prev => prev.map((d, i) => allRoles || i === role ? { ...d, [key]: value, recolor: true } : d));
  }
  const choices = [{ name: 'System', icons: [] }, ...packs];
  if (saved.custom) choices.push({ name: 'Custom', icons: saved.custom });
  const active = choices.find(p => p.name === saved.active);
  return <section className="cursor-settings" aria-label="Cursors">
    <h2>Cursors</h2>
    <div className="cursor-choices">{choices.map(pack =>
      <button key={pack.name} data-cursor={pack.name} aria-pressed={saved.active === pack.name}
        onClick={() => apply(pack)}>
        <span>{pack.icons.length ? pack.icons.map((icon, i) =>
          <img key={i} src={icon.url} width="26" height="26" alt="" />) : <MousePointer2 />}</span>
        {pack.name}
      </button>)}</div>
    {saved.custom && <div className="cursor-editor-controls">
      {confirmDelete ? <>
        <span>Delete the saved custom pack?{editingCustom ? ' This also clears its editor draft.' : ''}{saved.active === 'Custom' ? ' System cursors will be restored.' : ''}</span>
        <button type="button" onClick={() => setConfirmDelete(false)}>Cancel</button>
        <button type="button" disabled={loading || saving} onClick={() => {
          try {
            const next = JSON.parse(bridge.deleteCustomCursors(JSON.stringify(saved.custom)));
            setSaved(next);
            if (editingCustom) {
              setEditingCustom(false);
              const index = Math.max(0, packs.findIndex(pack => pack.name === next.active));
              setDraft(draftFor(packs[index], index));
            }
            setStatus('Custom cursor pack deleted.');
          } catch {
            setSaved(JSON.parse(bridge.getCursors()));
            setStatus('Could not delete the pack. Check the current selection and try again.');
          } finally { setConfirmDelete(false); }
        }}>Delete pack</button>
      </> : <button type="button" disabled={loading || saving}
        onClick={() => setConfirmDelete(true)}>Delete custom pack</button>}
    </div>}
    <CustomizationFileActions kind="cursors" name={active?.name ?? 'Cursors'}
      payload={active?.icons.length ? { kind: 'cursors', data: active } : undefined}
      disabled={loading} exportLabel="Share active pack" onImport={async file => {
        if (file.kind !== 'cursors') return;
        setLoading(true);
        try {
          // Fully decode all images before allowing them into the editor.
          await Promise.all(file.data.icons.map(async icon => {
            const image = new Image();
            image.src = icon.url;
            await image.decode();
            if (image.naturalWidth !== 32 || image.naturalHeight !== 32) throw Error('Invalid cursor image.');
          }));
          setEditingCustom(false);
          setDraft(draftFor(file.data));
          if (details.current) details.current.open = true;
          setStatus('Imported into the editor. Save & apply when ready.');
        } finally { setLoading(false); }
      }} />
    <details ref={details}>
      <summary>Make your own pack</summary>
      <p>Choose a starting style, edit its colors, or replace a cursor with a static .cur, .ico or PNG file up to 1 MB.</p>
      {active?.icons.length ? <button type="button" disabled={loading} onClick={() => {
        const preset = packs.findIndex(p => p.name === active.name);
        setEditingCustom(active.name === 'Custom');
        setDraft(draftFor(active, preset === -1 ? undefined : preset));
      }}>Edit active pack</button> : null}
      <div className="cursor-choices">{packs.map((pack, i) =>
        <button key={pack.name} disabled={loading} aria-pressed={draft.every(d => d.preset === i)}
          onClick={() => { setEditingCustom(false); setDraft(draftFor(pack, i)); setStatus(''); }}>
          <img src={pack.icons[0].url} width="22" alt="" /> {pack.name}
        </button>)}</div>
      <div className="cursor-editor-controls">
        <label>Cursor <select value={role} onChange={e => setRole(Number(e.target.value))}>
          {roles.map((name, i) => <option key={name} value={i}>{name}</option>)}
        </select></label>
        <label>Fill <input type="color" value={draft[role].fill} disabled={loading}
          onChange={e => updateColors('fill', e.target.value)} /></label>
        <label>Outline <input type="color" value={draft[role].outline} disabled={loading}
          onChange={e => updateColors('outline', e.target.value)} /></label>
        <label><input type="checkbox" checked={allRoles} onChange={e => setAllRoles(e.target.checked)} /> All cursors</label>
        <button type="button" disabled={loading} onClick={() => setDraft(prev => prev.map((d, i) =>
          allRoles || role === i ? { ...d, fill: designs[d.preset ?? 0][1], outline: designs[d.preset ?? 0][2], recolor: false } : d))}>Reset colors</button>
      </div>
      <div className="cursor-choices cursor-uploads">{roles.map((name, i) =>
        <label key={name} className="cursor-upload">
          <span className="cursor-upload-role">
            <img src={preview[i].url} alt="" width="32" height="32" />
            <span>{name}</span>
          </span>
          <span className="cursor-upload-box">
            <span className="cursor-upload-cta"><Upload size={14} aria-hidden="true" /> Import icon</span>
            <span className="cursor-upload-hint">.cur · .ico · .png</span>
          </span>
          <input type="file" data-cursor-file={name.toLowerCase()} disabled={loading} accept=".cur,.ico,.png" onChange={async event => {
            const file = event.target.files?.[0];
            if (!file) return;
            event.target.value = '';
            setLoading(true);
            try {
              const icon = await readIcon(file, i);
              setDraft(prev => prev.map((d, j) => j === i ? { ...d, base: icon, preset: undefined, recolor: false } : d));
              setStatus('');
            } catch { setStatus('Choose a valid static cursor or icon. PNGs must be 512 px or smaller.'); }
            finally { setLoading(false); }
          }} />
        </label>)}</div>
      <div className="cursor-editor-controls">
        <button data-cursor-save disabled={!ready} onClick={() => apply({ name: 'Custom', icons: preview })}>Save &amp; apply custom pack</button>
        <button className="cursor-export" type="button" disabled={!ready || saving} onClick={async () => {
          setSaving(true);
          try {
            if (await bridge.saveCustomizationFile('cursor', roles[role], encodeCursor(preview[role]))) setStatus('Cursor saved.');
          } catch { setStatus('Could not save this cursor.'); }
          finally { setSaving(false); }
        }}><Download size={14} /> Export {roles[role]} (.cur)</button>
      </div>
      <CustomizationFileActions kind="cursors" name="Custom cursors" disabled={!ready}
        payload={{ kind: 'cursors', data: { name: 'Custom', icons: preview } }} exportLabel="Share edited pack" />
    </details>
    <small role="status">{status}</small>
  </section>;
}
