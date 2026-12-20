import type { CuquiUpdateState, CuquiUpdateStage } from '../bridge/gecko';

export const UPDATE_STEPS = ['Check', 'Download', 'Verify', 'Install'] as const;

export const ACTIVE_UPDATE_STAGES: ReadonlySet<CuquiUpdateStage> = new Set([
  'checking', 'downloading', 'verifying', 'rechecking', 'installing',
]);

export function downloadPercent(state: CuquiUpdateState): number | undefined {
  if (state.status !== 'downloading' || !state.totalBytes || !Number.isFinite(state.totalBytes) || state.totalBytes <= 0) return undefined;
  return Math.floor(Math.min(100, Math.max(0, ((state.downloadedBytes || 0) / state.totalBytes) * 100)));
}

export function formatBytes(bytes: number): string {
  const mb = Math.max(0, bytes) / 1024 ** 2;
  if (mb === 0 || mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function formatETA(bytes: number, speed: number): string | undefined {
  if (!Number.isFinite(speed) || speed <= 0 || !Number.isFinite(bytes) || bytes <= 0) return undefined;
  const seconds = Math.ceil(bytes / speed);
  if (seconds > 3600) return 'Over an hour left';
  if (seconds <= 60) return `About ${seconds}s left`;
  return `About ${Math.ceil(seconds / 60)} min left`;
}

export function activeStep(state: CuquiUpdateState): number {
  const stage = state.status === 'error' ? state.phase : state.status;
  switch (stage) {
    case 'checking': return 0;
    case 'downloading': return 1;
    case 'verifying': case 'rechecking': return 2;
    case 'ready': case 'installing': return 3;
    default: return -1;
  }
}
