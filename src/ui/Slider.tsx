import type { CSSProperties } from 'react';

interface Props {
  label: string;
  value: number;
  onChange: (v: number) => void;
  /** Spoken description of the current value. */
  text?: string;
  faint?: boolean;
}

/** A line with a point of light on it. A real range input underneath. */
export function Slider({ label, value, onChange, text, faint }: Props) {
  return (
    <input
      type="range"
      className={faint ? 'slider faint' : 'slider'}
      min={0}
      max={100}
      step={1}
      value={Math.round(value * 100)}
      aria-label={label}
      aria-valuetext={text ?? `${Math.round(value * 100)}%`}
      style={{ '--v': value } as CSSProperties}
      onChange={(e) => onChange(Number(e.target.value) / 100)}
    />
  );
}
