import type { EnvId } from '../state/catalog';
import { ENVIRONMENTS } from '../state/catalog';
import cabin from '../assets/worlds/cabin.webp';
import dream from '../assets/worlds/dream.webp';
import forest from '../assets/worlds/forest.webp';
import ocean from '../assets/worlds/ocean.webp';
import room from '../assets/worlds/room.webp';

export const VIEWS: Record<EnvId, string> = { room, forest, ocean, cabin, dream };

interface Props {
  current?: EnvId;
  onChoose: (env: EnvId) => void;
  onConsider?: (env: EnvId) => void;
}

/** Five arched windows, each looking into a different world. */
export function Arches({ current, onChoose, onConsider }: Props) {
  return (
    <ul className="arches">
      {ENVIRONMENTS.map((e) => (
        <li key={e.id}>
          <button
            type="button"
            className="arch"
            aria-current={current === e.id || undefined}
            onClick={() => onChoose(e.id)}
            onPointerEnter={() => onConsider?.(e.id)}
            onFocus={() => onConsider?.(e.id)}
          >
            <span className="arch-view" style={{ backgroundImage: `url(${VIEWS[e.id]})` }} />
            <span className="arch-name">{e.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
