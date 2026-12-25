import { defaults, revive, type Saved } from './model';

const KEY = 'hushscape.v1';

export function load(): Saved {
  try {
    const text = localStorage.getItem(KEY);
    return text ? revive(JSON.parse(text)) : defaults();
  } catch {
    return defaults();
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
let waiting: Saved | undefined;

function write() {
  clearTimeout(timer);
  timer = undefined;
  if (!waiting) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(waiting));
  } catch {
    // Private mode or a full disk. The app works fine without a memory.
  }
  waiting = undefined;
}

/** Saves soon, but not on every pixel of a slider drag. */
export function save(state: Saved) {
  waiting = state;
  timer ??= setTimeout(write, 400);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', write);
  document.addEventListener('visibilitychange', () => document.hidden && write());
}
