import clsx from "clsx";

interface CardProps {
  title?: string;
  badge?: string;
  children: React.ReactNode;
  className?: string;
  /** 可选 id，用于锚点跳转 */
  titleId?: string;
}

export function Card({ title, badge, children, className, titleId }: CardProps) {
  return (
    <div
      className={clsx(
        "bg-paper border border-warm-300 rounded-xl overflow-hidden transition-all duration-200",
        className
      )}
    >
      {title && (
        <div className="border-b border-warm-200 px-7 py-4 bg-warm-50/70 flex items-center justify-between">
          <h3 id={titleId} className="font-serif text-lg font-medium text-slate scroll-mt-4">{title}</h3>
          {badge && (
            <span className="font-mono text-xs text-warm-500 uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-warm-300 bg-paper">
              {badge}
            </span>
          )}
        </div>
      )}
      <div className="p-8">{children}</div>
    </div>
  );
}