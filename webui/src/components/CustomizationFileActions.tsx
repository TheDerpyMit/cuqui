import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { type Customization, readCustomization, serializeCustomization } from '../data/customizationFiles';
import './customizationFiles.css';

export function CustomizationFileActions({ kind, payload, name, onImport, disabled = false, exportLabel }: {
  kind: Customization['kind'];
  payload?: Customization;
  name: string;
  onImport?: (payload: Customization) => void | Promise<void>;
  disabled?: boolean;
  exportLabel?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const bridge = window.cuquiGecko;
  if (!bridge) return null;
  const label = kind === 'cursors' ? 'cursor pack' : kind;
  return <div className="customization-file-actions">
    <div className="customization-file-buttons">
      <button type="button" disabled={disabled || busy || !payload} onClick={async () => {
        if (!payload) return;
        setBusy(true);
        setStatus('');
        try {
          if (await bridge.saveCustomizationFile(kind, name, serializeCustomization(payload))) setStatus('File saved.');
        } catch { setStatus('Could not save this file.'); }
        finally { setBusy(false); }
      }}><Download size={15} /> {exportLabel ?? 'Share ' + label}</button>
      {onImport && <>
        <button type="button" disabled={disabled || busy} onClick={() => input.current?.click()}>
          <Upload size={15} /> Import {label}
        </button>
        <input ref={input} type="file" hidden accept=".json,application/json" aria-label={'Import ' + label}
          onChange={async event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            setBusy(true);
            setStatus('');
            try {
              await onImport(await readCustomization(file, kind));
              setStatus('File imported.');
            } catch (error) {
              setStatus(error instanceof Error ? error.message : 'Could not import this file.');
            } finally { setBusy(false); }
          }} />
      </>}
    </div>
    {status && <small role="status">{status}</small>}
  </div>;
}
