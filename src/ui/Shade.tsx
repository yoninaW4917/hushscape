import { useEffect, useRef, type ReactNode } from 'react';
import * as m from 'motion/react-m';
import { useStore } from '../state/store';
import { CloseIcon } from './icons';

/** Panels are not cards. They are the picture dimming at one side to make
 *  room for words. */
export function Shade({ title, side = 'right', children }: { title: string; side?: 'right' | 'bottom'; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const close = () => useStore.getState().patchSession({ panel: 'none' });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    return () => {
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  const from = side === 'right' ? { x: 60, opacity: 0 } : { y: 50, opacity: 0 };
  return (
    <m.section
      ref={ref} tabIndex={-1} className={`shade ${side}`} aria-label={title}
      initial={from} animate={{ x: 0, y: 0, opacity: 1 }} exit={from} transition={{ duration: 0.5, ease: [0.2, 0.8, 0.25, 1] }}
    >
      <header className="shade-head">
        <h2>{title}</h2>
        <button type="button" className="quiet-icon" aria-label="Close" onClick={close}><CloseIcon /></button>
      </header>
      {children}
    </m.section>
  );
}
