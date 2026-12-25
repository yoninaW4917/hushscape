/** Everything that differs between the desktop app and a browser tab. */

export const isDesktop = '__TAURI_INTERNALS__' in window;

/** macOS draws the window buttons over the picture, so it needs a drag strip. */
export const hasOverlayTitleBar = isDesktop && navigator.userAgent.includes('Mac');

/**
 * Webviews suspend pages that have been hidden for a few minutes, which would
 * silence a sleeping person's rain. Holding a lock is the documented way to
 * opt out where the window setting (macOS 14+) is not supported.
 */
export function stayAlive() {
  if (isDesktop) void navigator.locks?.request('hushscape', () => new Promise(() => {}));
}

const desktopWindow = () => import('@tauri-apps/api/window').then((m) => m.getCurrentWindow());

export async function isFullscreen(): Promise<boolean> {
  return isDesktop ? (await desktopWindow()).isFullscreen() : document.fullscreenElement !== null;
}

/** Asks the window rather than trusting our own idea of it, which can be stale. */
export async function toggleFullscreen(): Promise<void> {
  try {
    const on = !(await isFullscreen());
    if (isDesktop) await (await desktopWindow()).setFullscreen(on);
    else if (on) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    else if (document.fullscreenElement) await document.exitFullscreen();
  } catch (e) {
    console.warn('Fullscreen is not available here', e);
  }
}

/** When a macOS window finishes leaving fullscreen, the window library hands the
 *  keyboard to its own empty view and every shortcut goes quiet until something
 *  is clicked. Ask for it back. */
async function reclaimKeyboard() {
  try {
    const { getCurrentWebview } = await import('@tauri-apps/api/webview');
    await getCurrentWebview().setFocus();
  } catch (e) {
    console.warn('Could not focus the page', e);
  }
}

/** Reports changes however they happen: our button, Esc, or the green one. */
export function watchFullscreen(fn: (on: boolean) => void): () => void {
  const report = () => void isFullscreen().then(fn).catch(() => {});
  if (!isDesktop) {
    report();
    document.addEventListener('fullscreenchange', report);
    return () => document.removeEventListener('fullscreenchange', report);
  }
  let known: boolean | undefined;
  let changedAt = -Infinity;
  const check = async () => {
    const on = await isFullscreen();
    if (known !== undefined && known !== on) changedAt = performance.now();
    known = on;
    fn(on);
    // The state flips when the animation starts but the keyboard is lost when it
    // ends, so reclaim it on every check for a while, not just the first.
    if (hasOverlayTitleBar && performance.now() - changedAt < 5000) await reclaimKeyboard();
  };
  let checks: ReturnType<typeof setTimeout>[] = [];
  // macOS animates in and out of fullscreen. The last resize arrives before the
  // window admits to the change, so keep asking until well after it is over.
  const onResize = () => {
    checks.forEach(clearTimeout);
    checks = [250, 700, 1200, 2000, 3200].map((ms) => setTimeout(() => void check().catch(() => {}), ms));
  };
  void check().catch(() => {});
  window.addEventListener('resize', onResize);
  return () => {
    checks.forEach(clearTimeout);
    window.removeEventListener('resize', onResize);
  };
}

export const canKeepAwake = 'wakeLock' in navigator;

/** Stops the display sleeping. Locks are dropped when hidden, so re-ask. */
export function keepAwake(): () => void {
  let lock: WakeLockSentinel | null = null;
  let over = false;
  const ask = async () => {
    if (over || document.hidden) return;
    try {
      const l = await navigator.wakeLock.request('screen');
      if (over) await l.release();
      else lock = l;
    } catch {
      /* low battery, or refused: nothing to do */
    }
  };
  void ask();
  document.addEventListener('visibilitychange', ask);
  return () => {
    over = true;
    document.removeEventListener('visibilitychange', ask);
    void lock?.release();
  };
}
