/** Small shared UI primitives, so every view speaks the same visual language. */
import type { ButtonHTMLAttributes, InputHTMLAttributes, TextareaHTMLAttributes, ReactNode } from 'react';
import { twMerge } from './tw';

export function Button({
  kind = 'solid',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'solid' | 'ghost' | 'line' }) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-full text-[13.5px] font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none select-none';
  const kinds = {
    solid: 'bg-vermilion text-white hover:bg-vermilion-deep px-5 h-10',
    line: 'border border-line-strong text-ink hover:bg-sunken px-4 h-9',
    ghost: 'text-muted hover:text-ink hover:bg-sunken px-3 h-9',
  } as const;
  return (
    <button className={twMerge(base, kinds[kind], className)} {...rest}>
      {children}
    </button>
  );
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={twMerge(
        'w-full rounded-xl border border-line bg-raised px-3.5 h-10 text-[14px] text-ink placeholder:text-subtle outline-none focus:border-vermilion/60 focus:ring-2 focus:ring-vermilion/15',
        className,
      )}
      {...rest}
    />
  );
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={twMerge(
        'w-full rounded-xl border border-line bg-raised px-3.5 py-2.5 text-[14px] leading-relaxed text-ink placeholder:text-subtle outline-none resize-none focus:border-vermilion/60 focus:ring-2 focus:ring-vermilion/15',
        className,
      )}
      {...rest}
    />
  );
}

export function Toggle({ on, onClick, children, title }: { on: boolean; onClick: () => void; children: ReactNode; title?: string }) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={twMerge(
        'inline-flex items-center gap-1.5 h-8 rounded-full border px-3 text-[12.5px] font-medium transition-colors',
        on ? 'border-vermilion/70 bg-vermilion-soft text-vermilion-deep' : 'border-line text-muted hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

export function Tag({ children, color, className }: { children: ReactNode; color?: string; className?: string }) {
  return (
    <span
      className={twMerge('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', className)}
      style={color ? { color, background: `color-mix(in oklab, ${color} 14%, transparent)` } : undefined}
    >
      {children}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={twMerge('spin-slow', className)} width="16" height="16" aria-hidden>
      <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.4" />
      <path d="M 10 2 A 8 8 0 0 1 18 10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/** The three-dot "someone is thinking" pulse. */
export function Dots({ className }: { className?: string }) {
  return (
    <span className={twMerge('animate-dots inline-flex items-center gap-1', className)} aria-hidden>
      <span className="h-1 w-1 rounded-full bg-current" />
      <span className="h-1 w-1 rounded-full bg-current" />
      <span className="h-1 w-1 rounded-full bg-current" />
    </span>
  );
}
