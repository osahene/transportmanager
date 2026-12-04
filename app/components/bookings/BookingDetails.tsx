"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useReactToPrint } from "react-to-print";
import toast from "react-hot-toast";
import { Ban, Banknote, CalendarPlus, ClipboardCheck, KeyRound, Mail, MessageSquare, Phone, Printer, Undo2 } from "lucide-react";
import Modal from "../ui/Modal";
import { StatusBadge } from "../ui/Badge";
import { DetailRow, Field, Skeleton } from "../ui/Controls";
import Receipt, { receiptFromBooking } from "../print/Receipt";
import ConditionCheck, { conditionPayload, emptyCondition } from "../cars/ConditionCheck";
import { api } from "@/app/lib/api";
import { keys, useBooking, useStaff } from "@/app/lib/queries";
import { amountDue, balanceDue, daysBetween, latePenalty, ON_RENT, paidAmount, todayISO } from "@/app/lib/bookingRules";
import { carOf, num, type Booking, type Inspection } from "@/app/lib/types";
import { formatDate, formatDateTime, formatMoney, titleCase } from "@/app/lib/format";
import { apiErrorMessage } from "@/app/lib/errors";
import { isQueuedOfflineError } from "@/app/lib/client";

type Action = "handover" | "return" | "extend" | "cancel" | "payment" | null;

function useRefresh() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: keys.bookings });
    void qc.invalidateQueries({ queryKey: keys.cars });
    void qc.invalidateQueries({ queryKey: keys.incidents });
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

function HandoverForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const car = carOf(booking);
  const [check, setCheck] = useState(() => ({ ...emptyCondition(), odometer: car?.mileage ? String(car.mileage) : "" }));
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await run(() => api.pickUpBooking(booking.id, conditionPayload(check)), "Car handed over - booking is now on rent", onDone);
        setBusy(false);
      }}
    >
      <p className="text-sm text-muted">Walk round the car with the customer and record how it leaves. This is what the return is checked against.</p>
      <ConditionCheck id="ho" value={check} onChange={setCheck} lastOdometer={car?.mileage} damageLabel="Existing damage (agreed with the customer)" />
      <button type="submit" className="btn btn-primary w-full" disabled={busy || !check.odometer}>
        {busy ? "Saving…" : "Confirm handover"}
      </button>
    </form>
  );
}

function ReturnForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const [time, setTime] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16));
  const out = booking.inspections?.find((i) => i.kind === "pickup");
  const car = carOf(booking);
  const [check, setCheck] = useState(emptyCondition);
  const [estimate, setEstimate] = useState("");
  const [busy, setBusy] = useState(false);
  const penalty = latePenalty(booking.end_date, new Date(time), num(booking.daily_rate));
  const km = out?.odometer != null && check.odometer ? Number(check.odometer) - out.odometer : null;
  const fuelShort = out?.fuel_level != null && check.fuel < out.fuel_level;
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const body = conditionPayload(check);
        await run(
          () =>
            api.returnBooking(booking.id, {
              ...body,
              actual_return_time: new Date(time).toISOString(),
              return_mileage: body.odometer,
              damage_estimate: estimate ? Number(estimate) : undefined,
            }),
          check.damage.trim() ? "Car returned - damage logged for follow-up" : "Car returned",
          onDone
        );
        setBusy(false);
      }}
    >
      <Field label="Returned at" htmlFor="rt-time" required>
        <input id="rt-time" type="datetime-local" required className="input" value={time} onChange={(e) => setTime(e.target.value)} />
      </Field>
      <ConditionCheck id="rt" value={check} onChange={setCheck} lastOdometer={out?.odometer ?? car?.mileage ?? undefined} damageLabel="New damage or missing items" />
      {check.damage.trim() && (
        <Field label="Estimated repair cost (GH₵)" htmlFor="rt-est" hint="Logged as an open incident so the charge can be followed up.">
          <input id="rt-est" type="number" min={0} step="0.01" className="input" value={estimate} onChange={(e) => setEstimate(e.target.value)} />
        </Field>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {km !== null && km >= 0 && (
          <p className="rounded-lg bg-surface-muted px-3 py-2 text-sm text-foreground">
            Driven <strong>{km.toLocaleString()} km</strong> since handover
          </p>
        )}
        {fuelShort && (
          <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-text">
            Left with {out?.fuel_level}% fuel, back with {check.fuel}%.
          </p>
        )}
      </div>
      {!out && <p className="text-xs text-muted">No handover check was recorded for this rental, so distance and fuel can&apos;t be compared.</p>}
      {penalty.daysLate > 0 ? (
        <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-text">
          Returned {penalty.daysLate} day{penalty.daysLate === 1 ? "" : "s"} late. Late charge ≈ <strong>{formatMoney(penalty.amount)}</strong> (daily rate + 10%) is added to
          the balance.
        </p>
      ) : (
        <p className="rounded-lg bg-success-soft px-3 py-2 text-sm text-success-text">On time - no late charge.</p>
      )}
      <button type="submit" className="btn btn-primary w-full" disabled={busy || !check.odometer}>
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

const METHODS = [
  { value: "cash", label: "Cash" },
  { value: "mobile_money", label: "Mobile Money" },
  { value: "pay_in_slip", label: "Bank pay-in slip" },
  { value: "card", label: "Card" },
];

function PaymentForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const balance = balanceDue(booking);
  const [amount, setAmount] = useState(balance.toFixed(2));
  const [method, setMethod] = useState(booking.payment_method || "cash");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const needsRef = method === "mobile_money";
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await run(() => api.recordPayment(booking.id, Number(amount), method, reference.trim() || undefined), "Payment recorded", onDone);
        setBusy(false);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Amount received (GH₵)" htmlFor="pay-amt" required hint={`Balance: ${formatMoney(balance)}`}>
          <input id="pay-amt" type="number" min={0.01} max={balance} step="0.01" required className="input" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Paid by" htmlFor="pay-method">
          <select id="pay-method" className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={needsRef ? "MoMo transaction ID" : "Reference / receipt no."} htmlFor="pay-ref" required={needsRef}>
          <input id="pay-ref" className="input" required={needsRef} value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
      </div>
      <button type="submit" className="btn btn-primary w-full" disabled={busy || !(Number(amount) > 0) || (needsRef && !reference.trim())}>
        {busy ? "Saving…" : "Record payment"}
      </button>
    </form>
  );
}

function InspectionLine({ i }: { i: Inspection }) {
  const missing = Object.entries(i.checklist ?? {})
    .filter(([, ok]) => !ok)
    .map(([k]) => titleCase(k.replace(/_/g, " ")));
  return (
    <li className="py-2 text-sm">
      <p className="font-medium text-foreground">
        {i.kind_display} · {formatDateTime(i.recorded_at)}
      </p>
      <p className="text-muted">
        {i.odometer != null ? `${i.odometer.toLocaleString()} km` : "No odometer"} · fuel {i.fuel_level ?? "—"}%{i.recorded_by_name ? ` · by ${i.recorded_by_name}` : ""}
      </p>
      {missing.length > 0 && <p className="text-warning-text">Missing: {missing.join(", ")}</p>}
      {i.damage_notes && <p className="text-danger-text">Damage: {i.damage_notes}</p>}
    </li>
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
  const due = booking ? amountDue(booking) : 0;
  const paid = booking ? paidAmount(booking) : 0;
  const balance = booking ? balanceDue(booking) : 0;
  const late = booking ? num(booking.penalty_amount) : 0;
  const canPay = !!booking && booking.status !== "cancelled" && balance > 0;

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
              <p className="text-xs text-muted">{late ? "Due (incl. late charge)" : "Total"}</p>
              <p className="tabular font-semibold text-foreground">{formatMoney(due)}</p>
              {!!late && <p className="tabular text-xs text-danger-text">+ {formatMoney(late)} late</p>}
            </div>
            <div>
              <p className="text-xs text-muted">Paid</p>
              <p className="tabular font-semibold text-success-text">{formatMoney(paid)}</p>
              {!!num(booking.refund_amount) && <p className="tabular text-xs text-muted">after {formatMoney(booking.refund_amount)} refunded</p>}
            </div>
            <div>
              <p className="text-xs text-muted">Balance</p>
              <p className={`tabular font-semibold ${balance > 0 ? "text-danger-text" : "text-foreground"}`}>{formatMoney(balance)}</p>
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
                  className={`btn ${action === "handover" ? "btn-primary" : "btn-secondary"}`}
                  disabled={booking.start_date > todayISO()}
                  title={booking.start_date > todayISO() ? `Pickup is on ${formatDate(booking.start_date)}` : undefined}
                  onClick={() => setAction(action === "handover" ? null : "handover")}
                >
                  <KeyRound className="size-4" /> Hand over car
                </button>
              )}
              {canPay && (
                <button type="button" className={`btn ${action === "payment" ? "btn-primary" : "btn-secondary"}`} onClick={() => setAction(action === "payment" ? null : "payment")}>
                  <Banknote className="size-4" /> Record payment
                </button>
              )}
              {booking.status === "reserved" && (
                <button type="button" className={`btn ${action === "cancel" ? "btn-danger" : "btn-ghost text-danger-text"}`} onClick={() => setAction(action === "cancel" ? null : "cancel")}>
                  <Ban className="size-4" /> Cancel
                </button>
              )}
            </div>
          )}

          {action && (
            <div className="rounded-xl border border-border p-4">
              {action === "handover" && <HandoverForm booking={booking} onDone={done} />}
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

          {(!!booking.payments?.length || !!booking.inspections?.length) && (
            <div className="grid gap-4 md:grid-cols-2">
              <section className="rounded-xl border border-border p-4">
                <h3 className="text-sm font-semibold text-foreground">Payments</h3>
                {booking.payments?.length ? (
                  <ul className="mt-1 divide-y divide-border">
                    {booking.payments.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <span className="min-w-0">
                          <span className="block text-foreground">
                            {p.kind === "refund" ? "Refund" : p.method_display}
                            {p.reference ? ` · ${p.reference}` : ""}
                          </span>
                          <span className="block text-xs text-muted">{formatDateTime(p.received_at)}</span>
                        </span>
                        <span className={`tabular font-medium ${p.kind === "refund" ? "text-danger-text" : "text-foreground"}`}>
                          {p.kind === "refund" ? "− " : ""}
                          {formatMoney(p.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-muted">Nothing received yet.</p>
                )}
              </section>
              <section className="rounded-xl border border-border p-4">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <ClipboardCheck className="size-4" /> Condition checks
                </h3>
                {booking.inspections?.length ? (
                  <ul className="mt-1 divide-y divide-border">
                    {booking.inspections.map((i) => (
                      <InspectionLine key={i.id} i={i} />
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-muted">No checks recorded.</p>
                )}
              </section>
            </div>
          )}

          {/* Hidden printable receipt */}
          <div className="hidden">
            <Receipt ref={receiptRef} data={receiptFromBooking(booking, driver?.name)} />
          </div>
        </div>
      )}
    </Modal>
  );
}
