type Pending = { timer: ReturnType<typeof setTimeout>; lastArgs: unknown[] };

export function makeKeyedDebouncer<Args extends unknown[]>(
  fn: (...args: Args) => void | Promise<void>,
  ms: number
): (key: string, ...args: Args) => void {
  const pending = new Map<string, Pending>();
  return (key, ...args) => {
    const existing = pending.get(key);
    if (existing) clearTimeout(existing.timer);
    const timer = setTimeout(() => {
      pending.delete(key);
      Promise.resolve(fn(...(args as Args))).catch((err) =>
        console.warn(`[debounce] handler for ${key} threw`, err)
      );
    }, ms);
    pending.set(key, { timer, lastArgs: args });
  };
}
