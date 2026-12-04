import { forwardRef } from "react";
import { balanceDue, paidAmount, priceBreakdown, VAT_RATE } from "@/app/lib/bookingRules";
import { formatDate, formatDateTime, formatMoney, titleCase } from "@/app/lib/format";
import { carOf, num, type Booking } from "@/app/lib/types";

export const COMPANY = {
  name: "YOS Car Rentals",
  address: "Opposite Shell filling station, Mango Down, Patasi, Kumasi, Ghana",
  phones: "+233 54 621 3027 · +233 24 445 5757",
  email: "info@yoscarrentals.com",
};

export const RENTAL_TERMS = [
  "Minimum rental period is 24 hours.",
  "Cars must be returned to the garage by 8:00 AM on the due date. Returns more than one hour late are charged a full extra day.",
  "The renter must provide a valid Ghana Card or passport, a Ghana driver's licence and a guarantor, who must provide their own Ghana Card or passport details.",
  "A company driver costs an additional GH₵200.00 service fee; the renter covers the driver's upkeep and accommodation.",
  "In case of an accident the renter bears the full cost of repairs and must restore the car within one month. Serious damage requires replacing the car.",
  "No smoking, eating or drinking alcohol in the vehicle. Return the vehicle clean.",
  "Return the vehicle with a full tank of Shell V-Power.",
];

export type ReceiptData = {
  reference: string;
  issuedAt: string;
  pendingSync?: boolean;
  customer: { name: string; phone: string; email?: string; gps?: string };
  guarantor?: { name: string; phone: string; relationship?: string } | null;
  car: { name: string; plate: string };
  start: string;
  end: string;
  days: number;
  pickup?: string;
  dropoff?: string;
  selfDrive: boolean;
  driverName?: string;
  licence?: { id?: string; cls?: string; issued?: string | null; expires?: string | null };
  dailyRate: number;
  discount: number;
  total: number;
  /** Late-return charge added when the car came back. */
  lateCharge?: number;
  /** Received, net of refunds. */
  paid?: number;
  refunded?: number;
  balance?: number;
  paymentMethod: string;
  paymentStatus: string;
  paymentRef?: string;
};

/** Receipt data for a booking from the server. */
export function receiptFromBooking(b: Booking, driverName?: string): ReceiptData {
  const car = carOf(b);
  const g = b.guarantor;
  return {
    reference: b.id.slice(0, 8).toUpperCase(),
    issuedAt: b.created_at,
    customer: {
      name: b.customer.full_name || `${b.customer.first_name} ${b.customer.last_name}`,
      phone: b.customer.phone,
      email: b.customer.email,
      gps: b.customer.gps_address,
    },
    guarantor: g ? { name: `${g.first_name} ${g.last_name}`, phone: g.phone, relationship: g.relationship } : null,
    car: { name: car ? `${car.year} ${car.make} ${car.model}` : "Vehicle", plate: car?.license_plate ?? "" },
    start: b.start_date,
    end: b.end_date,
    days: b.duration_days || 1,
    pickup: b.pickup_location,
    dropoff: b.dropoff_location,
    selfDrive: b.is_self_drive,
    driverName,
    licence: b.is_self_drive
      ? { id: b.driver_license_id, cls: b.driver_license_class, issued: b.driver_license_issue_date, expires: b.driver_license_expiry_date }
      : undefined,
    dailyRate: num(b.daily_rate),
    discount: num(b.discount),
    total: num(b.total_amount),
    lateCharge: num(b.penalty_amount),
    paid: paidAmount(b),
    refunded: num(b.refund_amount),
    balance: balanceDue(b),
    paymentMethod: b.payment_method_display || titleCase(b.payment_method),
    paymentStatus: b.payment_status_display || titleCase(b.payment_status),
    paymentRef: b.payments?.find((p) => p.kind === "payment" && p.reference)?.reference || b.pay_in_slip_number || undefined,
  };
}

function Row({ label, value, strong, muted }: { label: string; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={`flex justify-between py-1 ${strong ? "border-t border-gray-300 pt-2 text-base font-bold" : ""} ${muted ? "text-xs text-gray-500" : ""}`}>
      <span className={strong ? "" : "text-gray-600"}>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

/** Printable A4 receipt - always black on white, whatever the app theme. */
const Receipt = forwardRef<HTMLDivElement, { data: ReceiptData }>(function Receipt({ data }, ref) {
  const p = priceBreakdown(data.dailyRate, data.days, data.discount);
  return (
    <div ref={ref} className="bg-white p-8 text-[13px] leading-relaxed text-gray-900" style={{ colorScheme: "light" }}>
      <style>{`@page { size: A4; margin: 14mm; } @media print { html, body { background: #fff !important; } }`}</style>
      <header className="flex items-start justify-between gap-6 border-b-2 border-gray-900 pb-4">
        <div>
          <p className="text-2xl font-bold tracking-tight">{COMPANY.name}</p>
          <p className="text-gray-600">{COMPANY.address}</p>
          <p className="text-gray-600">
            {COMPANY.phones} · {COMPANY.email}
          </p>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold uppercase">Official receipt</p>
          <p>No. {data.reference}</p>
          <p className="text-gray-600">{formatDateTime(data.issuedAt)}</p>
        </div>
      </header>

      {data.pendingSync && (
        <p className="mt-3 rounded border border-amber-500 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
          Recorded offline - pending sync. The final receipt number is issued once it reaches the server.
        </p>
      )}

      <section className="mt-5 grid grid-cols-2 gap-6">
        <div>
          <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Customer</p>
          <p className="font-semibold">{data.customer.name}</p>
          <p>{data.customer.phone}</p>
          {data.customer.email && <p>{data.customer.email}</p>}
          {data.customer.gps && <p>GPS: {data.customer.gps}</p>}
        </div>
        <div>
          <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Guarantor</p>
          {data.guarantor ? (
            <>
              <p className="font-semibold">
                {data.guarantor.name}
                {data.guarantor.relationship ? ` (${titleCase(data.guarantor.relationship)})` : ""}
              </p>
              <p>{data.guarantor.phone}</p>
            </>
          ) : (
            <p>—</p>
          )}
        </div>
        <div>
          <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Vehicle</p>
          <p className="font-semibold">{data.car.name}</p>
          <p>Plate: {data.car.plate || "—"}</p>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Rental period</p>
          <p className="font-semibold">
            {formatDate(data.start)} – {formatDate(data.end)} ({data.days} day{data.days === 1 ? "" : "s"})
          </p>
          <p>
            Pickup: {data.pickup || "Main office"} · Drop-off: {data.dropoff || "Main office"}
          </p>
        </div>
        <div className="col-span-2">
          <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Driving</p>
          {data.selfDrive ? (
            <p>
              Self-drive · Licence {data.licence?.id || "—"} (class {data.licence?.cls || "—"}), issued {formatDate(data.licence?.issued)}, expires{" "}
              {formatDate(data.licence?.expires)}
            </p>
          ) : (
            <p>Company driver{data.driverName ? `: ${data.driverName}` : ""}</p>
          )}
        </div>
      </section>

      <section className="mt-5 ml-auto w-full max-w-sm">
        <Row label={`${data.days} day${data.days === 1 ? "" : "s"} × ${formatMoney(data.dailyRate)}`} value={formatMoney(p.gross)} />
        {data.discount > 0 && <Row label="Discount" value={`− ${formatMoney(data.discount)}`} />}
        <Row label="Rental total" value={formatMoney(data.total)} strong />
        <Row muted label={`Includes VAT/levies (${Math.round(VAT_RATE * 100)}%)`} value={formatMoney(p.tax)} />
        <Row muted label="Amount before tax" value={formatMoney(p.net)} />
        {!!data.lateCharge && <Row label="Late-return charge" value={formatMoney(data.lateCharge)} />}
        {!!data.lateCharge && <Row label="Amount due" value={formatMoney(data.total + data.lateCharge)} strong />}
        {data.paid !== undefined && <Row label="Paid" value={formatMoney(data.paid + (data.refunded ?? 0))} />}
        {!!data.refunded && <Row label="Refunded" value={`− ${formatMoney(data.refunded)}`} />}
        {data.balance !== undefined && <Row label="Balance to pay" value={formatMoney(data.balance)} strong />}
        <p className="mt-2 text-right text-gray-600">
          {data.paymentMethod} · {data.paymentStatus}
          {data.paymentRef ? ` · Ref ${data.paymentRef}` : ""}
        </p>
      </section>

      <section className="mt-6 border-t border-gray-300 pt-3">
        <p className="mb-1 text-xs font-semibold tracking-wide text-gray-500 uppercase">Terms and conditions</p>
        <ol className="list-decimal space-y-0.5 pl-5 text-[11px] text-gray-700">
          {RENTAL_TERMS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
      </section>

      <footer className="mt-10 grid grid-cols-2 gap-10 text-xs">
        <div>
          <div className="border-b border-dotted border-gray-500 pt-8" />
          <p className="mt-1">Customer signature</p>
        </div>
        <div>
          <div className="border-b border-dotted border-gray-500 pt-8" />
          <p className="mt-1">For {COMPANY.name}</p>
        </div>
      </footer>
    </div>
  );
});

export default Receipt;
