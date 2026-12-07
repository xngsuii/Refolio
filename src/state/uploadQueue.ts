// Files handed to the upload screen from elsewhere (Ctrl+V anywhere on the site, drag onto a tab).
let pending: File[] = [];
const listeners = new Set<() => void>();

export function queueFiles(files: File[]) {
  pending = [...pending, ...files];
  listeners.forEach((l) => l());
}

export function takeQueuedFiles(): File[] {
  const out = pending;
  pending = [];
  return out;
}

export function onQueued(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Image files from a paste or drop event. */
export function imageFilesFrom(data: DataTransfer | null): File[] {
  if (!data) return [];
  return Array.from(data.files).filter((f) => f.type.startsWith('image/'));
}
