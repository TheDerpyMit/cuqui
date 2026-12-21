export const example = JSON.stringify({
  version: 1, title: 'Today', accent: '#ecab75',
  blocks: [{ type: 'metric', text: '{{time}}' }, { type: 'text', text: '{{date}}' },
    { type: 'counter', text: 'Tasks finished' }],
}, null, 2);

export const apiExample = JSON.stringify({
  version: 1, title: 'Local forecast', accent: '#89c9fa',
  api: { url: 'https://api.open-meteo.com/v1/forecast?latitude=28.6&longitude=77.2&current=temperature_2m,relative_humidity_2m', minutes: 30 },
  blocks: [{ type: 'metric', text: '{{data.current.temperature_2m}} °C' },
    { type: 'progress', text: 'Humidity', value: '{{data.current.relative_humidity_2m}}' }],
}, null, 2);

const types = ['text','metric','progress','counter','divider','list','bars'] as const;
type Block = { type: typeof types[number]; text?: string; value?: string; max?: number };
export type Spec = { version: 1; title: string; accent?: string; api?: { url: string; minutes: number }; blocks: Block[] };
export const htmlExample = `<style>body{color:#ffbb88;text-align:center;font:18px system-ui}</style>
<div id="stars">Loading…</div>
<script>
fetch('https://api.github.com/repos/TheDerpyMit/cuqui',{credentials:'omit'})
.then(r => { if(!r.ok) throw Error(); return r.json() })
.then(repo => document.querySelector('#stars').textContent = repo.stargazers_count + ' stars')
.catch(() => document.querySelector('#stars').textContent = 'Unavailable')
</script>`;

export function frameDocument(html:string) {
  return `<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src https:; img-src data: https:; font-src data:; base-uri 'none'; form-action 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'">
<style>body{margin:0;font:14px system-ui;color:#aaa;overflow-wrap:anywhere}*{box-sizing:border-box}</style>${html}`;
}

export const prompt = `Create a Cuqui widget. Pick HTML mode for arbitrary HTTPS APIs or custom logic. Output only a self-contained HTML fragment starting with <, with inline <style> and <script>. Use responsive layout, accessible controls, safe textContent and error/loading states. Do not include secrets or trackers. Code runs in a sandboxed opaque-origin iframe without the Cuqui bridge, parent DOM access, persistent storage, external scripts, workers, nested frames, popups or forms. Use fetch with credentials omitted to any HTTPS API that permits CORS from an opaque origin. HTTPS and data images allowed. Keep polling infrequent and pause when document.hidden. State resets on reload. Limit 12000 characters. User must explicitly enable HTML. HTML example:
${htmlExample}
For the built-in declarative JSON mode instead, write one Cuqui Widget Kit v1 JSON object. Output only valid JSON, no markdown, scripts, HTML, CSS, secrets or extra keys. Ask what the widget should show if unclear.
Required: version 1, title (1-60 characters), blocks (1-16 in display order). Optional accent (#RRGGBB, defaults to theme). Total limit 12000 characters. Cuqui handles dragging, resizing, fonts and backgrounds in Customize.
Each block has type and optional text (up to 300 characters). Types:
text = paragraph, metric = large accent number or headline, divider = separator, counter = labeled +/- integer stored in the widget. progress = horizontal gauge, bars = mini column chart, list = up to 10 lines. For progress, bars or list supply value as a string with a single binding. Progress accepts a number or numeric string and optional positive numeric max (default 100). Bars accepts an array of numbers, first 24, scaled to peak. List accepts an array of strings or numbers. Use only primitive values in text. No expressions.
Bindings in text: {{time}} local hour/minute, {{date}} local date, {{data.field.subfield}} for JSON, numeric indexes like {{data.items.0.name}}. Missing values display a dash. Only letters, digits, underscores and hyphens in path segments.
Optional api: { "url": "...", "minutes": 30 }. One public HTTPS JSON GET. Only api.open-meteo.com/v1/forecast with query parameters, or api.github.com/repos/OWNER/REPO without query. Whole minutes 5-1440, URL up to 512 chars, no credentials, fragments, redirects or custom headers. 8 second timeout, 256 KiB response limit. Requires user approval. Manual refresh, automatic refresh while visible. Preview uses no network until approved. Never put private data in URLs.
Offline example:
${example}
API example:
${apiExample}`;

function fields(obj: unknown, keys: string[]) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw Error('Expected a JSON object.');
  for (const key of Object.keys(obj)) if (!keys.includes(key)) throw Error('Unknown field: ' + key.slice(0,40));
}

export function parseWidget(source: string): Spec {
  if (source.length > 12000) throw Error('Widget exceeds 12,000 characters.');
  const spec: Spec = JSON.parse(source);
  fields(spec, ['version','title','accent','api','blocks']);
  if (spec.version !== 1 || typeof spec.title !== 'string' || !spec.title.trim() || spec.title.length > 60)
    throw Error('Use version 1 and a title of 1–60 characters.');
  if (spec.accent !== undefined && (typeof spec.accent !== 'string' || !/^#[a-f0-9]{6}$/i.test(spec.accent)))
    throw Error('Accent must be a six-digit hex color.');
  if (spec.api !== undefined) {
    fields(spec.api, ['url','minutes']);
    const {url, minutes} = spec.api;
    if (typeof url !== 'string' || url.length > 512 || !Number.isInteger(minutes) || minutes < 5 || minutes > 1440)
      throw Error('Use an HTTPS API URL and 5–1440 whole minutes.');
    const u = new URL(url);
    if (u.href !== url || u.protocol !== 'https:' || u.username || u.password || u.port || url.includes('#') ||
        !((u.hostname === 'api.open-meteo.com' && u.pathname === '/v1/forecast') ||
          (u.hostname === 'api.github.com' && /^\/repos\/[\w.-]+\/[\w.-]+$/.test(u.pathname) && !u.search)))
      throw Error('Use a supported Open-Meteo forecast or GitHub repository URL.');
  }
  if (!Array.isArray(spec.blocks) || !spec.blocks.length || spec.blocks.length > 16) throw Error('Add 1–16 blocks.');
  for (const b of spec.blocks) {
    fields(b, ['type','text','value','max']);
    if (!types.includes(b.type)) throw Error('Unknown block type. See the framework prompt.');
    for (const v of [b.text,b.value]) if (v !== undefined && (typeof v !== 'string' || v.length > 300))
      throw Error('Block text and value must be strings up to 300 characters.');
    if (['list','bars','progress'].includes(b.type) && !b.value) throw Error('This block needs a value.');
    if (b.max !== undefined && (!Number.isFinite(b.max) || b.max <= 0)) throw Error('max must be positive.');
  }
  return spec;
}

export function lookup(path: string, data: unknown, now: Date): unknown {
  if (path === 'time') return now.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
  if (path === 'date') return now.toLocaleDateString(undefined, {dateStyle:'medium'});
  if (!path.startsWith('data.')) return undefined;
  for (const key of path.slice(5).split('.')) {
    if (!data || typeof data !== 'object' || !Object.hasOwn(data,key) || ['constructor','prototype','__proto__'].includes(key)) return undefined;
    data = (data as Record<string,unknown>)[key];
  }
  return data;
}

export async function readJSON(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal, credentials:'omit', redirect:'error', referrerPolicy:'no-referrer', cache:'no-store' });
  if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('application/json'))
    throw Error('API unavailable');
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let size = 0, text = '';
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 262144) throw Error('Response too large');
      text += decoder.decode(part.value, {stream:true});
    }
    return JSON.parse(text + decoder.decode());
  } finally { await reader.cancel().catch(() => {}); }
}
