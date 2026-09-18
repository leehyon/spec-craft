interface FormFieldProps {
  htmlFor: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}

export function FormField({
  htmlFor,
  label,
  error,
  hint,
  children,
}: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <label htmlFor={htmlFor} className="block font-mono text-xs uppercase tracking-wider text-warm-700">
          {label}
        </label>
        {hint && <span className="text-[11px] text-warm-500 font-mono">{hint}</span>}
      </div>
      {children}
      {error && (
        <p className="text-xs text-clay-dark font-mono mt-1 flex items-center gap-1">
          <span>✕</span> {error}
        </p>
      )}
    </div>
  );
}