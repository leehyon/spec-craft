import React from "react";
import clsx from "clsx";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

export function Button({
  children,
  className,
  variant = "primary",
  size = "md",
  isLoading = false,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      className={clsx(
        "btn inline-flex items-center justify-center font-mono uppercase tracking-wider rounded border transition-all duration-150 focus:outline-none focus:ring-1 focus:ring-slate focus:ring-offset-1",
        {
          "bg-slate text-paper border-slate hover:bg-clay hover:border-clay": variant === "primary",
          "bg-warm-100 text-slate border-warm-300 hover:bg-warm-200 hover:border-warm-500": variant === "secondary",
          "bg-paper text-slate border-warm-300 hover:border-slate hover:bg-warm-100": variant === "outline",
          "bg-paper text-clay-dark border-clay hover:bg-clay hover:text-paper": variant === "danger",
          "bg-transparent text-warm-700 border-transparent hover:text-slate hover:bg-warm-100": variant === "ghost",
          "px-2.5 py-1 text-xs": size === "sm",
          "px-4 py-2 text-xs": size === "md",
          "px-6 py-2.5 text-sm": size === "lg",
          "cursor-not-allowed opacity-50": disabled || isLoading,
        },
        className
      )}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && (
        <svg
          className="mr-2 h-3.5 w-3.5 animate-spin text-current"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="3"
          ></circle>
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          ></path>
        </svg>
      )}
      {children}
    </button>
  );
}