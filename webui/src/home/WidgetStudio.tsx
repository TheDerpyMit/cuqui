import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiExample, htmlExample, frameDocument, example, lookup, parseWidget, prompt, readJSON, type Spec } from './widgetKit';
import type { Data } from './model';
import './widgetStudio.css';

function decode(code: string) {
  try { return { spec: parseWidget(code) }; }
  catch (e) { return { error: e instanceof Error ? e.message : 'Invalid widget' }; }
}
function primitive(v: unknown) {
  return ['string','number','boolean'].includes(typeof v) ? String(v).slice(0,300) : '—';
}

function Render({spec, allowed, counts, save}: {
  spec: Spec; allowed: boolean; counts: number[]; save: (v:number[]) => void;
}) {
  const [now, tick] = useState(() => new Date());
  const [response, setResponse] = useState<unknown>();
  const [status, setStatus] = useState('');
  const [nonce, reload] = useState(0);
  const url = allowed ? spec.api?.url : undefined;
  const minutes = spec.api?.minutes ?? 30;
  useEffect(() => {
    const timer = window.setInterval(() => tick(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!url) return;
    let live = true, due = 0, busy = false, timer: number;
    const controller = new AbortController();
    async function refresh() {
      if (!live || !url || document.hidden || busy || Date.now() < due) return;
      busy = true;
      setStatus('Refreshing…');
      const request = new AbortController();
      const stop = () => request.abort();
      controller.signal.addEventListener('abort', stop);
      const timeout = window.setTimeout(stop,8000);
      try {
        const value = await readJSON(url,request.signal);
        if (live) { setResponse(value); setStatus(''); }
      } catch { if (live) setStatus('Couldn’t refresh data'); }
      finally {
        window.clearTimeout(timeout);
        controller.signal.removeEventListener('abort',stop);
        busy = false;
        due = Date.now() + minutes * 60000;
        if (live) timer = window.setTimeout(refresh, minutes * 60000);
      }
    }
    void refresh();
    document.addEventListener('visibilitychange',refresh);
    return () => { live = false; controller.abort(); window.clearTimeout(timer); document.removeEventListener('visibilitychange',refresh); };
  }, [url, minutes, nonce]);
  return <div className="kit-widget">
    <strong>{spec.title}</strong>
    {spec.api && !allowed && <small>API off · Review in Customize</small>}
    {url && <button type="button" disabled={status === 'Refreshing…'} onClick={() => reload(n => n+1)}>{status || 'Refresh'}</button>}
    {spec.blocks.map((block,i) => {
      const label = block.text?.replace(/\{\{([\w.-]+)\}\}/g,(_,path) => primitive(lookup(path,response,now)));
      const raw = block.value ?? '';
      const match = /^\{\{([\w.-]+)\}\}$/.exec(raw);
      const value = match ? lookup(match[1],response,now) : raw;
      const color = spec.accent ?? 'var(--accent-primary)';
      const adjust = (delta:number) => {
        const next = Array.from({length:spec.blocks.length},(_,j) => counts[j] ?? 0);
        next[i] += delta;
        save(next);
      };
      switch (block.type) {
        case 'divider': return <hr key={i} />;
        case 'metric': return <b key={i} style={{color}}>{label}</b>;
        case 'counter': return <div key={i}>{label} <button type="button" aria-label="Decrease" onClick={() => adjust(-1)}>−</button> {counts[i] ?? 0} <button type="button" aria-label="Increase" onClick={() => adjust(1)}>+</button></div>;
        case 'progress': return <div key={i}>{label} {typeof value === 'number' || typeof value === 'string' ?
          <progress style={{accentColor:color}} value={Number(value)||0} max={block.max ?? 100} /> : '—'}</div>;
        case 'list': return <div key={i}>{label}{Array.isArray(value) ? value.slice(0,10).map((x,j) => <div key={j}>{primitive(x)}</div>) : '—'}</div>;
        case 'bars': {
          const values = Array.isArray(value) ? value.slice(0,24).filter(Number.isFinite) : [];
          const max = Math.max(1,...values);
          return <div key={i}>{label}<div className="kit-bars">{values.length ? values.map((x,j) => <i key={j} title={String(x)} style={{height:Math.max(0,x/max)*100+'%',background:color}} />) : '—'}</div></div>;
        }
        default: return <div key={i}>{label}</div>;
      }
    })}
  </div>;
}

function Frame({code}:{code:string}) {
  return <iframe title="Custom HTML widget" className="kit-frame" sandbox="allow-scripts"
    referrerPolicy="no-referrer" allow="camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'"
    srcDoc={frameDocument(code)} />;
}

export function CustomWidget({data, patch}: {data:Data;patch:(d:Data)=>void}) {
  if (data.text?.trimStart().startsWith('<')) return data.apiAllowed === true ?
    <Frame code={data.text} /> : <small>HTML disabled · Review in Customize</small>;
  const {spec} = decode(data.text ?? '');
  return spec ? <Render key={data.text} spec={spec} allowed={data.apiAllowed === true} counts={data.counts ?? []}
    save={counts => patch({counts})} /> : <small>Open Customize to repair this widget.</small>;
}

export function WidgetStudio({initial, close, save}: {initial?:Data;close:()=>void;save:(data:Data)=>void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [code, setCode] = useState(initial?.text ?? example);
  const [approved, approve] = useState(false);
  const [copied, copyStatus] = useState('');
  const [counts, setCounts] = useState<number[]>([]);
  const html = code.trimStart().startsWith('<');
  const {spec,error} = decode(code);
  const edit = (s:string) => { setCode(s); approve(false); setCounts([]); };
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  async function copy() {
    try { await navigator.clipboard.writeText(prompt); copyStatus('Prompt copied'); }
    catch { copyStatus('Select and copy the prompt below.'); }
  }
  return createPortal(<dialog ref={dialog} className="kit-dialog" aria-label="Custom widget editor"
    onCancel={close} onKeyDown={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>
    <header><h2>{initial ? 'Edit custom widget' : 'Add Custom Widgets'}</h2><button onClick={close} aria-label="Close">×</button></header>
    <p role="note">Only use widgets from sources you trust. Never paste passwords, tokens or private information. HTML can run scripts and send data to external sites. APIs receive your IP address and query.</p>
    <div className="kit-tools"><button onClick={() => edit(example)}>Starter</button><button onClick={() => edit(apiExample)}>Weather example</button>
      <button onClick={() => edit(htmlExample)}>HTML + JS</button><button onClick={copy}>Copy Framework Prompt</button><small role="status">{copied}</small></div>
    {copied.startsWith('Select') && <textarea readOnly aria-label="Framework prompt" value={prompt} onFocus={e => e.target.select()} />}
    <div className="kit-columns"><label>Widget code · JSON or HTML<textarea maxLength={12000} spellCheck={false} value={code} onChange={e => edit(e.target.value)} /></label>
      <div>Preview<div className="kit-preview">{html ? approved ? <Frame code={code} /> : 'Review the code before enabling scripts.' : spec ? <Render key={code} spec={spec} allowed={approved} counts={counts} save={setCounts} /> : <p role="alert">{error}</p>}</div></div></div>
    {html && <label className="kit-allow"><input type="checkbox" checked={approved} onChange={e => approve(e.target.checked)} /> I trust this code. Run scripts and allow external HTTPS requests in preview and on new tabs.</label>}
    {spec?.api && <label className="kit-allow"><input type="checkbox" checked={approved} onChange={e => approve(e.target.checked)} /> Allow preview and saved widget to fetch every {spec.api.minutes} min from <code>{spec.api.url}</code></label>}
    <footer><button onClick={close}>Cancel</button><button disabled={!spec && !html} onClick={() => save({text:code,apiAllowed:(html || !!spec?.api) && approved,counts:initial?.text === code ? initial.counts : []})}>{initial ? 'Save changes' : 'Add widget'}</button></footer>
  </dialog>,document.body);
}
