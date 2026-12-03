"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useReactToPrint } from "react-to-print";
import toast from "react-hot-toast";
import { Ban, Banknote, CalendarPlus, KeyRound, Mail, MessageSquare, Phone, Printer, Undo2 } from "lucide-react";
import Modal from "../ui/Modal";
import { StatusBadge } from "../ui/Badge";
import { DetailRow, Field, Skeleton } from "../ui/Controls";
import Receipt, { receiptFromBooking } from "../print/Receipt";
import { api } from "@/app/lib/api";
import { keys, useBooking, useStaff } from "@/app/lib/queries";
import { daysBetween, latePenalty, ON_RENT, paidAmount, todayISO } from "@/app/lib/bookingRules";
import { carOf, num, type Booking } from "@/app/lib/types";
import { formatDate, formatMoney, titleCase } from "@/app/lib/format";
import { apiErrorMessage } from "@/app/lib/errors";
import { isQueuedOfflineError } from "@/app/lib/client";

type Action = "return" | "extend" | "cancel" | "payment" | null;

function useRefresh() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: keys.bookings });
    void qc.invalidateQueries({ queryKey: keys.cars });
  };
}

/** Run a booking action; queued-offline is treated as success. */
async function run(fn: () => Promise<unknown>, success: string, onDone: () => void) {
  try {
    await fn();
    toast.success(success);
    onDone();
  } catch (err) {
    if (isQueuedOfflineError(err)) onDone();
    else toast.error(apiErrorMessage(err));
  }
}

function ReturnForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const [time, setTime] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16));
  const [mileage, setMileage] = useState("");
  const [busy, setBusy] = useState(false);
  const penalty = latePenalty(booking.end_date, new Date(time), num(booking.daily_rate));
  const car = carOf(booking);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await run(
          () => api.returnBooking(booking.id, { actual_return_time: new Date(time).toISOString(), return_mileage: mileage ? Number(mileage) : undefined }),
          "Car returned and marked available",
          onDone
        );
        setBusy(false);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Returned at" htmlFor="rt-time" required>
          <input id="rt-time" type="datetime-local" required className="input" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
        <Field label="Odometer (km)" htmlFor="rt-km" hint={car ? `Last recorded: ${car.mileage?.toLocaleString()} km` : undefined}>
          <input id="rt-km" type="number" min={car?.mileage ?? 0} className="input" value={mileage} onChange={(e) => setMileage(e.target.value)} />
        </Field>
      </div>
      {penalty.daysLate > 0 ? (
        <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-text">
          Returned {penalty.daysLate} day{penalty.daysLate === 1 ? "" : "s"} late. Late charge ≈ <strong>{formatMoney(penalty.amount)}</strong> (daily rate + 10%). Collect it before
          handing back the deposit.
        </p>
      ) : (
        <p className="rounded-lg bg-success-soft px-3 py-2 text-sm text-success-text">On time - no late charge.</p>
      )}
      <button type="submit" className="btn btn-primary w-full" disabled={busy}>
        {busy ? "Saving…" : "Confirm return"}
      </button>
    </form>
  );
}

function ExtendForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const [end, setEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const extraDays = end ? daysBetween(booking.end_date, end) : 0;
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await run(() => api.extendBooking(booking.id, end), "Booking extended - customer notified by SMS", onDone);
        setBusy(false);
      }}
    >
      <Field label="New return date" htmlFor="ex-end" required hint={`Currently due back ${formatDate(booking.end_date)}`}>
        <input id="ex-end" type="date" required min={booking.end_date} className="input" value={end} onChange={(e) => setEnd(e.target.value)} />
      </Field>
      {extraDays > 0 && end > booking.end_date && (
        <p className="rounded-lg bg-surface-muted px-3 py-2 text-sm text-foreground">
          {extraDays} extra day{extraDays === 1 ? "" : "s"} × {formatMoney(booking.daily_rate)} = <strong>{formatMoney(extraDays * num(booking.daily_rate))}</strong>
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full" disabled={busy || !end || end <= booking.end_date}>
        {busy ? "Saving…" : "Extend booking"}
      </button>
    </form>
  );
}

function CancelForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const paid = paidAmount(booking);
  const [reason, setReason] = useState("");
  const [refund, setRefund] = useState(String(paid || 0));
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await run(() => api.cancelBooking(booking.id, reason, Number(refund) || 0), "Booking cancelled", onDone);
        setBusy(false);
      }}
    >
      <Field label="Reason" htmlFor="cx-reason" required>
        <textarea id="cx-reason" rows={3} required className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <Field label="Refund (GH₵)" htmlFor="cx-refund" hint={`Paid so far: ${formatMoney(paid)}`}>
        <input id="cx-refund" type="number" min={0} max={paid} step="0.01" className="input" value={refund} onChange={(e) => setRefund(e.target.value)} />
      </Field>
      <button type="submit" className="btn btn-danger w-full" disabled={busy || reason.trim().length < 3}>
        {busy ? "Cancelling…" : "Cancel booking"}
      </button>
    </form>
  );
}

function PaymentForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const balance = Math.max(0, num(booking.total_amount) - paidAmount(booking));
  const [amount, setAmount] = useState(balance.toFixed(2));
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await run(() => api.recordPayment(booking.id, Number(amount), reference.trim() || undefined), "Payment recorded", onDone);
        setBusy(false);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount received (GH₵)" htmlFor="pay-amt" required hint={`Balance: ${formatMoney(balance)}`}>
          <input id="pay-amt" type="number" min={0.01} max={balance} step="0.01" required className="input" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label={booking.payment_method === "mobile_money" ? "MoMo transaction ID" : "Reference"} htmlFor="pay-ref">
          <input id="pay-ref" className="input" value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
      </div>
      <button type="submit" className="btn btn-primary w-full" disabled={busy || !(Number(amount) > 0)}>
        {busy ? "Saving…" : "Record payment"}
      </button>
    </form>
  );
}

export default function BookingDetails({ bookingId, onClose }: { bookingId: string; onClose: () => void }) {
  const { data: booking, isLoading } = useBooking(bookingId);
  const { data: staff = [] } = useStaff();
  const [action, setAction] = useState<Action>(null);
  const refresh = useRefresh();
  const receiptRef = useRef<HTMLDivElement>(null);
  const print = useReactToPrint({ contentRef: receiptRef, documentTitle: `YOS-receipt-${bookingId.slice(0, 8)}` });

  const done = () => {
    setAction(null);
    refresh();
  };

  const car = booking ? carOf(booking) : undefined;
  const driver = booking?.driver ? staff.find((s) => s.id === booking.driver) : undefined;
  const onRent = booking ? ON_RENT.includes(booking.status) : false;
  const total = booking ? num(booking.total_amount) : 0;
  const paid = booking ? paidAmount(booking) : 0;
  const canPay = !!booking && booking.status !== "cancelled" && !["paid", "refunded"].includes(booking.payment_status) && total - paid > 0;

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={
        booking ? (
          <span className="flex flex-wrap items-center gap-2">
            {booking.customer.first_name} {booking.customer.last_name}
            <span className="font-mono text-sm font-normal text-muted">#{booking.id.slice(0, 8).toUpperCase()}</span>
            <StatusBadge status={booking.status} />
          </span>
        ) : (
          "Booking"
        )
      }
      description={car ? `${car.year} ${car.make} ${car.model} · ${car.license_plate}` : undefined}
      footer={
        booking && (
          <>
            <button type="button" className="btn btn-secondary" onClick={() => print()}>
              <Printer className="size-4" /> Print receipt
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => run(() => api.smsReceipt(booking.id), "Receipt sent by SMS", () => {})}>
              <MessageSquare className="size-4" /> SMS
            </button>
            {booking.customer.email && (
              <button type="button" className="btn btn-secondary" onClick={() => run(() => api.emailReceipt(booking.id), "Receipt e-mailed", () => {})}>
                <Mail className="size-4" /> E-mail
              </button>
            )}
          </>
        )
      }
    >
      {isLoading || !booking ? (
        <div className="space-y-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-40" />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-3 rounded-xl bg-surface-muted p-4">
            <div>
              <p className="text-xs text-muted">Total</p>
              <p className="tabular font-semibold text-foreground">{formatMoney(total)}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Paid</p>
              <p className="tabular font-semibold text-success-text">{formatMoney(paid)}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Balance</p>
              <p className={`tabular font-semibold ${total - paid > 0 && booking.status !== "cancelled" ? "text-danger-text" : "text-foreground"}`}>
                {formatMoney(Math.max(0, total - paid))}
              </p>
            </div>
          </div>

          {(onRent || booking.status === "reserved" || canPay) && (
            <div className="flex flex-wrap gap-2">
              {onRent && (
                <button type="button" className={`btn ${action === "return" ? "btn-primary" : "btn-secondary"}`} onClick={() => setAction(action === "return" ? null : "return")}>
                  <Undo2 className="size-4" /> Record return
                </button>
              )}
              {onRent && (
                <button type="button" className={`btn ${action === "extend" ? "btn-primary" : "btn-secondary"}`} onClick={() => setAction(action === "extend" ? null : "extend")}>
                  <CalendarPlus className="size-4" /> Extend
                </button>
              )}
              {booking.status === "reserved" && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={booking.start_date > todayISO()}
                  title={booking.start_date > todayISO() ? `Pickup is on ${formatDate(booking.start_date)}` : undefined}
                  onClick={() => run(() => api.pickUpBooking(booking.id), "Car handed over - booking is now on rent", done)}
                >
                  <KeyRound className="size-4" /> Hand over car
                </button>
              )}
              {canPay && (
                <button type="button" className={`btn ${action === "payment" ? "btn-primary" : "btn-secondary"}`} onClick={() => setAction(action === "payment" ? null : "payment")}>
                  <Banknote className="size-4" /> Record payment
                </button>
              )}
              {(onRent || booking.status === "reserved") && (
                <button type="button" className={`btn ${action === "cancel" ? "btn-danger" : "btn-ghost text-danger-text"}`} onClick={() => setAction(action === "cancel" ? null : "cancel")}>
                  <Ban className="size-4" /> Cancel
                </button>
              )}
            </div>
          )}

          {action && (
            <div className="rounded-xl border border-border p-4">
              {action === "return" && <ReturnForm booking={booking} onDone={done} />}
              {action === "extend" && <ExtendForm booking={booking} onDone={done} />}
              {action === "cancel" && <CancelForm booking={booking} onDone={done} />}
              {action === "payment" && <PaymentForm booking={booking} onDone={done} />}
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <section className="rounded-xl border border-border p-4">
              <h3 className="text-sm font-semibold text-foreground">Rental</h3>
              <dl className="mt-1 divide-y divide-border">
                <DetailRow label="Period">
                  {formatDate(booking.start_date)} – {formatDate(booking.end_date)}
                </DetailRow>
                <DetailRow label="Days">{booking.duration_days}</DetailRow>
                <DetailRow label="Daily rate">{formatMoney(booking.daily_rate)}</DetailRow>
                <DetailRow label="Pickup / drop-off">
                  {booking.pickup_location || "Office"} → {booking.dropoff_location || "Office"}
                </DetailRow>
                <DetailRow label="Driving">{booking.is_self_drive ? `Self-drive · licence ${booking.driver_license_id || "—"}` : driver?.name ?? "Company driver"}</DetailRow>
                <DetailRow label="Payment">
                  {booking.payment_method_display || titleCase(booking.payment_method)} · <StatusBadge status={booking.payment_status} />
                </DetailRow>
                {booking.end_date < todayISO() && onRent && <DetailRow label="Overdue">{daysBetween(booking.end_date, todayISO())} days</DetailRow>}
              </dl>
            </section>
            <section className="rounded-xl border border-border p-4">
              <h3 className="text-sm font-semibold text-foreground">People</h3>
              <dl className="mt-1 divide-y divide-border">
                <DetailRow label="Customer">
                  <a href={`tel:${booking.customer.phone}`} className="inline-flex items-center gap-1.5 hover:text-primary-text">
                    <Phone className="size-3.5" /> {booking.customer.phone}
                  </a>
                </DetailRow>
                <DetailRow label="E-mail">{booking.customer.email || "—"}</DetailRow>
                <DetailRow label="Guarantor">
                  {booking.guarantor ? `${booking.guarantor.first_name} ${booking.guarantor.last_name} · ${booking.guarantor.phone}` : "—"}
                </DetailRow>
              </dl>
              {booking.special_requests && <p className="mt-3 rounded-lg bg-surface-muted p-3 text-sm text-muted">&ldquo;{booking.special_requests}&rdquo;</p>}
            </section>
          </div>

          {/* Hidden printable receipt */}
          <div className="hidden">
            <Receipt ref={receiptRef} data={receiptFromBooking(booking, driver?.name)} />
          </div>
        </div>
      )}
    </Modal>
  );
}
