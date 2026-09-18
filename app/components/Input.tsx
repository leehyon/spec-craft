import clsx from "clsx";

export function Input({
  className,
  type = "text",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={clsx(
        "w-full rounded border border-warm-300 bg-paper px-3 py-2 text-sm text-slate font-sans placeholder:text-warm-400 focus:border-slate focus:outline-none focus:ring-1 focus:ring-slate transition-colors",
        className
      )}
      {...props}
    />
  );
}