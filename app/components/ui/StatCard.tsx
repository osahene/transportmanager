import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from "lucide-react";
import type { Tone } from "./Badge";

const iconTones: Record<Tone, string> = {
  neutral: "bg-surface-muted text-muted",
  primary: "bg-primary-soft text-primary-text",
  success: "bg-success-soft text-success-text",
  warning: "bg-warning-soft text-warning-text",
  danger: "bg-danger-soft text-danger-text",
  info: "bg-info-soft text-info-text",
};

export type StatCardProps = {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  tone?: Tone;
  /** % change vs comparison period; null hides the delta. */
  delta?: number | null;
  deltaLabel?: string;
  /** Set when a decrease is the good direction (e.g. overdue returns). */
  invertDelta?: boolean;
  hint?: React.ReactNode;
  href?: string;
  loading?: boolean;
};

export function Delta({ value, invert = false, label }: { value: number; invert?: boolean; label?: string }) {
  const flat = Math.abs(value) < 0.05;
  const good = flat ? null : invert ? value < 0 : value > 0;
  const Icon = flat ? Minus : value > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      <span
        className={`inline-flex items-center gap-0.5 font-medium ${
          good === null ? "text-muted" : good ? "text-success-text" : "text-danger-text"
        }`}
      >
        <Icon className="size-3.5" aria-hidden />
        {Math.abs(value).toFixed(1)}%
      </span>
      {label && <span className="text-muted">{label}</span>}
    </span>
  );
}

export default function StatCard({
  label,
  value,
  icon: Icon,
  tone = "primary",
  delta,
  deltaLabel,
  invertDelta,
  hint,
  href,
  loading,
}: StatCardProps) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        {Icon && (
          <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${iconTones[tone]}`}>
            <Icon className="size-[18px]" aria-hidden />
          </span>
        )}
      </div>
      {loading ? (
        <div className="mt-2 h-8 w-28 animate-pulse rounded-md bg-surface-muted" />
      ) : (
        <p className="tabular mt-1 text-2xl font-semibold tracking-tight text-foreground">{value}</p>
      )}
      {(delta !== undefined && delta !== null) || hint ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          {delta !== undefined && delta !== null && <Delta value={delta} invert={invertDelta} label={deltaLabel} />}
          {hint && <span>{hint}</span>}
        </div>
      ) : null}
    </>
  );

  const className = "card block p-4 sm:p-5";
  return href ? (
    <Link href={href} className={`${className} transition-colors hover:border-border-strong`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
