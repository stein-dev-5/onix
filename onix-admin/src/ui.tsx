import { useEffect, type ReactNode } from 'react';
import type { Tone } from './format';
export function Badge({
  tone = 'neutral',
  dot,
  children,
}: {
  tone?: Tone;
  dot?: boolean;
  children: ReactNode;
}) {
  return (
    <span className={`badge ${tone}`}>
      {dot ? <span className="dot" /> : null}
      {children}
    </span>
  );
}
export function Avatar({ name, uri, large }: { name: string; uri?: string; large?: boolean }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  return (
    <div className={`avatar${large ? ' lg' : ''}`}>{uri ? <img src={uri} alt="" /> : initials || '•'}</div>
  );
}
export function Stat({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  accent?: boolean;
}) {
  return (
    <div className={`glass stat${accent ? ' accent' : ''}`}>
      <div className="label">{label}</div>
      <div className="value num">{value}</div>
      {hint ? <div className="hint">{hint}</div> : null}
    </div>
  );
}
export function Spinner() {
  return (
    <div className="center">
      <div className="spinner" />
    </div>
  );
}
export function ErrorBox({ error }: { error: string | null }) {
  return error ? (
    <div className="error" role="alert">
      {error}
    </div>
  ) : null;
}
export function Segmented<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (v: T) => void;
  items: {
    id: T;
    label: ReactNode;
  }[];
}) {
  return (
    <div className="segmented">
      {items.map((it) => (
        <button
          key={it.id}
          className={it.id === value ? 'on' : ''}
          onClick={() => onChange(it.id)}
          type="button"
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="glass modal stack" role="dialog" aria-modal="true" aria-label={title}>
        <div className="between">
          <h2>{title}</h2>
          <button className="btn ghost small" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
