interface SpinnerProps {
  size?: number; // px
  label?: string;
  className?: string;
}

export function Spinner({ size = 20, label, className = '' }: SpinnerProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} role="status">
      <span
        className="inline-block animate-spin rounded-full border-2 border-just-border border-t-just-accent"
        style={{ width: size, height: size }}
        aria-hidden="true"
      />
      {label ? <span className="text-sm text-gray-600">{label}</span> : null}
      <span className="sr-only">Carregando…</span>
    </span>
  );
}
