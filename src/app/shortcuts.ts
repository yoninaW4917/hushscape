import { wakeAudio } from '../audio/director';
import { setFullscreen } from '../platform';
import { ENVIRONMENTS, MOODS } from '../state/catalog';
import { useStore } from '../state/store';

export const SHORTCUTS: [keys: string, does: string][] = [
  ['Space', 'Pause or resume'],
  ['F', 'Fullscreen'],
  ['M', 'Mixer'],
  ['W', 'Choose a world'],
  ['1 to 5', 'Go straight to a world'],
  ['T', 'Change the time of day'],
  ['S', 'Sleep timer'],
  ['H', 'Show what can be touched'],
  ['Up, Down', 'Volume'],
  ['Tab, Enter', 'Reach every object by keyboard'],
];

export function connectShortcuts(reveal: () => void): () => void {
  const onKey = (e: KeyboardEvent) => {
    const s = useStore.getState();
    const el = e.target as HTMLElement;
    const typing = el.matches?.('input:not([type=range]), textarea');
    if (e.key === 'Escape') {
      if (s.panel !== 'none') s.patchSession({ panel: 'none' });
      return;
    }
    if (typing || !s.welcomed || e.metaKey || e.ctrlKey || e.altKey) return;
    const onControl = el.matches?.('button, input');
    const key = e.key.toLowerCase();
    void wakeAudio();
    if (key === ' ' && !onControl) s.setPaused(!s.paused);
    else if (key === 'f') void setFullscreen(!s.fullscreen);
    else if (key === 'm') s.setPanel('mixer');
    else if (key === 'w') s.setPanel('worlds');
    else if (key === 's') s.setPanel('timer');
    else if (key === ',') s.setPanel('settings');
    else if (key === 'h') reveal();
    else if (key === 't') s.setMood(MOODS[(MOODS.indexOf(s.moods[s.env]) + 1) % 3]!);
    else if (key >= '1' && key <= '5') s.travel(ENVIRONMENTS[Number(key) - 1]!.id);
    else if ((key === 'arrowup' || key === 'arrowdown') && !onControl) s.setMaster(s.master + (key === 'arrowup' ? 0.05 : -0.05));
    else return;
    e.preventDefault();
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}
