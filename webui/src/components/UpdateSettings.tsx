import { useState } from 'react';
import type { CuquiUpdateResult } from '../bridge/gecko';

export function UpdateSettings() {
  const [result, setResult] = useState<CuquiUpdateResult>();
  const [working, setWorking] = useState(false);
  const ready = result?.status === 'ready';

  async function update() {
    const bridge = window.cuquiGecko;
    if (!bridge || working) return;
    setWorking(true);
    try {
      setResult(await (ready ? bridge.installUpdate() : bridge.prepareUpdate()));
    } catch {
      setResult({ status: 'error' });
    } finally {
      setWorking(false);
    }
  }

  let message = 'Checks published Cuqui releases on GitHub.';
  if (working) message = ready ? 'Starting the installer…' : 'Checking for updates and downloading if available…';
  else if (result?.status === 'current') message = 'No newer Windows installer is available.';
  else if (result?.status === 'unsupported') message = 'Automatic updates require the Windows x64 build.';
  else if (result?.status === 'busy') message = 'An update is already in progress in another tab.';
  else if (result?.status === 'error') message = 'Cuqui couldn’t prepare the update. Try again.';
  else if (result?.status === 'installing') message = 'Cuqui will reopen after installation.';
  else if (result?.status === 'ready') message = result.portable
    ? `${result.tag} is ready. Restart to install Cuqui for your Windows account and keep your profile.`
    : `${result.tag} is ready. Restart Cuqui to install it.`;

  return <>
    <h2>Updates</h2>
    <button type="button" disabled={working || result?.status === 'unsupported'} onClick={() => void update()}>
      {ready ? 'Restart and update' : 'Check for updates'}
    </button>
    <small role="status">{message}</small>
  </>;
}
