// Shared by explicit reminder commands, remote receipts and foreground condition evaluation.
const locks = new Map<string, Promise<unknown>>();
export async function withLifeReminderLock<T>(key: string, run: () => Promise<T>): Promise<T> {
  const execute = async () => {
    const previous = locks.get(key) || Promise.resolve();
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    locks.set(key, held);
    await previous;
    try { return await run(); } finally { release(); if (locks.get(key) === held) locks.delete(key); }
  };
  return typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request(`sully-life-reminder:${key}`, execute) : execute();
}

