import { useEffect, useState } from 'react';

/** True while someone is here. The interface dissolves shortly after they stop. */
export function usePresence(hold: boolean, idleMs = 4200): boolean {
  const [present, setPresent] = useState(true);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const stir = () => {
      setPresent(true);
      clearTimeout(timer);
      if (!hold) timer = setTimeout(() => setPresent(false), idleMs);
    };
    stir();
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'focusin'] as const;
    for (const e of events) window.addEventListener(e, stir, { passive: true });
    return () => {
      clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, stir);
    };
  }, [hold, idleMs]);
  return present;
}
