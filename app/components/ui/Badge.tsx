import { titleCase } from "@/app/lib/format";

export type Tone = "neutral" | "primary" | "success" | "warning" | "danger" | "info";

const toneClasses: Record<Tone, string> = {
  neutral: "bg-surface-muted text-muted ring-border",
  primary: "bg-primary-soft text-primary-text ring-primary/20",
  success: "bg-success-soft text-success-text ring-success/20",
  warning: "bg-warning-soft text-warning-text ring-warning/25",
  danger: "bg-danger-soft text-danger-text ring-danger/20",
  info: "bg-info-soft text-info-text ring-info/20",
};

const dotClasses: Record<Tone, string> = {
  neutral: "bg-muted",
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
};

export function Badge({
  tone = "neutral",
  dot = false,
  children,
  className = "",
}: {
  tone?: Tone;
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${toneClasses[tone]} ${className}`}
    >
      {dot && <span className={`size-1.5 rounded-full ${dotClasses[tone]}`} aria-hidden />}
      {children}
    </span>
  );
}

/** One place that decides the colour of every status in the system. */
const STATUS_TONES: Record<string, Tone> = {
  // cars
  available: "success",
  rented: "primary",
  reserved: "info",
  extended_booking: "warning",
  maintenance: "warning",
  retired: "neutral",
  // bookings
  completed: "success",
  cancelled: "neutral",
  active: "success",
  pending: "warning",
  confirmed: "info",
  // payments
  paid: "success",
  partially_paid: "warning",
  refunded: "neutral",
  failed: "danger",
  unpaid: "danger",
  // people
  inactive: "neutral",
  suspended: "warning",
  terminated: "danger",
  blocked: "danger",
  // insurance
  expired: "danger",
  // generic
  overdue: "danger",
};

const STATUS_LABELS: Record<string, string> = {
  extended_booking: "Extended",
  partially_paid: "Part-paid",
  maintenance: "In maintenance",
};

export function statusTone(status?: string | null): Tone {
  return STATUS_TONES[(status ?? "").toLowerCase()] ?? "neutral";
}

export function StatusBadge({ status, label }: { status?: string | null; label?: string }) {
  if (!status) return <Badge>Unknown</Badge>;
  const key = status.toLowerCase();
  return (
    <Badge tone={statusTone(key)} dot>
      {label ?? STATUS_LABELS[key] ?? titleCase(status)}
    </Badge>
  );
}
