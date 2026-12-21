import { useState } from 'react';
import { MousePointer2, Upload } from 'lucide-react';

type Icon = { url: string; x: number; y: number };
type Pack = { name: string; icons: Icon[] };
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
  let x = role === 2 ? 16 : 0, y = x;
  let mime = 'image/png';
  if (view.getUint32(0) !== 0x89504e47) {
    const type = view.getUint16(2, true);
    const count = view.getUint16(4, true);
    if (view.getUint16(0) || ![1, 2].includes(type) || !count || count > 128) throw Error();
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
      if (view.getUint32(start + 16) !== w || view.getUint32(start + 20) !== h) throw Error();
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

export function CursorSettings() {
  const bridge = window.cuquiGecko!;
  const [packs] = useState(() => designs.map(([name, fill, stroke, path]) => paint(name, fill, stroke, path)));
  const [saved, setSaved] = useState<{ active: string; custom?: Icon[] }>(() => JSON.parse(bridge.getCursors()));
  const [draft, setDraft] = useState(saved.custom ?? packs[0].icons);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  function apply(pack: Pack) {
    try {
      setSaved(JSON.parse(bridge.setCursors(JSON.stringify(pack))));
      setStatus(pack.name === 'System' ? 'System cursors restored.' : pack.name + ' cursors applied.');
    } catch { setStatus('Could not apply these cursors. Try a different image.'); }
  }
  const choices = [{ name: 'System', icons: [] }, ...packs];
  if (saved.custom) choices.push({ name: 'Custom', icons: saved.custom });
  return <section className="cursor-settings" aria-label="Cursors">
    <h2>Cursors</h2>
    <div className="cursor-choices">{choices.map(pack =>
      <button key={pack.name} data-cursor={pack.name} aria-pressed={saved.active === pack.name}
        onClick={() => apply(pack)}>
        <span>{pack.icons.length ? pack.icons.map((icon, i) =>
          <img key={i} src={icon.url} width="26" height="26" alt="" />) : <MousePointer2 />}</span>
        {pack.name}
      </button>)}</div>
    <details>
      <summary>Make your own pack</summary>
      <p>Choose a starting style, then replace any cursor with a static .cur, .ico or PNG file up to 1 MB.</p>
      <div className="cursor-choices">{packs.map(pack =>
        <button key={pack.name} disabled={loading} onClick={() => { setDraft(pack.icons); setStatus(''); }}>
          <img src={pack.icons[0].url} width="22" alt="" /> {pack.name}
        </button>)}</div>
      <div className="cursor-choices cursor-uploads">{roles.map((role, i) =>
        <label key={role} className="cursor-upload">
          <span className="cursor-upload-role">
            <img src={draft[i].url} alt="" width="32" height="32" />
            <span>{role}</span>
          </span>
          <span className="cursor-upload-box">
            <span className="cursor-upload-cta"><Upload size={14} aria-hidden="true" /> Import ICO</span>
            <span className="cursor-upload-hint">.cur · .ico · .png</span>
          </span>
          <input type="file" disabled={loading} accept=".cur,.ico,.png" onChange={async event => {
            const file = event.target.files?.[0];
            if (!file) return;
            event.target.value = '';
            setLoading(true);
            try {
              const icon = await readIcon(file, i);
              setDraft(prev => prev.map((old, j) => j === i ? icon : old));
              setStatus('');
            } catch { setStatus('Choose a valid static cursor or icon. PNGs must be 512 px or smaller.'); }
            finally { setLoading(false); }
          }} />
        </label>)}</div>
      <button disabled={loading} onClick={() => apply({ name: 'Custom', icons: draft })}>Save &amp; apply custom pack</button>
    </details>
    <small role="status">{status}</small>
  </section>;
}
