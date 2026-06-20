type AlertVariant = 'success' | 'error' | 'info';

interface AlertProps {
  variant?: AlertVariant;
  children: React.ReactNode;
  onClose?: () => void;
  className?: string;
}

const STYLES: Record<AlertVariant, { box: string; icon: string }> = {
  success: { box: 'bg-green-50 border-green-300 text-green-800', icon: '✓' },
  error: { box: 'bg-red-50 border-red-300 text-red-800', icon: '!' },
  info: { box: 'bg-blue-50 border-blue-300 text-blue-800', icon: 'i' },
};

export function Alert({ variant = 'info', children, onClose, className = '' }: AlertProps) {
  const s = STYLES[variant];
  return (
    <div
      role="alert"
      className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${s.box} ${className}`}
    >
      <span
        className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full border border-current text-xs font-bold"
        aria-hidden="true"
      >
        {s.icon}
      </span>
      <div className="flex-1">{children}</div>
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          className="flex-none text-lg leading-none opacity-60 hover:opacity-100"
          aria-label="Fechar"
        >
          ×
        </button>
      ) : null}
    </div>
  );
}
