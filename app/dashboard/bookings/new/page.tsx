"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useReactToPrint } from "react-to-print";
import toast from "react-hot-toast";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, CloudOff, KeyRound, Loader2, Printer, UserPlus, Users } from "lucide-react";
import PageHeader from "@/app/components/ui/PageHeader";
import Panel from "@/app/components/ui/Panel";
import { DetailRow, Field, SearchInput, Segmented } from "@/app/components/ui/Controls";
import Receipt, { receiptFromBooking, type ReceiptData } from "@/app/components/print/Receipt";
import { api } from "@/app/lib/api";
import { keys, useCars, useCustomers, useStaff } from "@/app/lib/queries";
import { daysBetween, priceBreakdown, todayISO } from "@/app/lib/bookingRules";
import { num, type Booking, type Customer } from "@/app/lib/types";
import { formatDate, formatMoney } from "@/app/lib/format";
import { apiErrorMessage } from "@/app/lib/errors";
import { isQueuedOfflineError } from "@/app/lib/client";

const STEPS = ["Customer", "Vehicle & dates", "Driving", "Payment", "Review"] as const;

type Person = { first_name: string; last_name: string; phone: string; email: string; ghana_card_id: string; gps_address: string; occupation: string; address_city: string };
type GuarantorForm = Omit<Person, "address_city"> & { relationship: string };

const emptyPerson: Person = { first_name: "", last_name: "", phone: "", email: "", ghana_card_id: "", gps_address: "", occupation: "", address_city: "" };
const emptyGuarantor: GuarantorForm = { first_name: "", last_name: "", phone: "", email: "", ghana_card_id: "", gps_address: "", occupation: "", relationship: "" };

const PHONE_RE = /^\+?\d{9,15}$/;
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("en-CA");
};
/** Drop empty strings so optional unique fields (e.g. Ghana Card) are not sent as "". */
const compact = <T extends Record<string, string>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, v.trim()]));

function Input({ id, label, value, onChange, required, type = "text", hint, ...rest }: { id: string; label: string; value: string; onChange: (v: string) => void; required?: boolean; type?: string; hint?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  return (
    <Field label={label} htmlFor={id} required={required} hint={hint}>
      <input id={id} type={type} className="input" value={value} required={required} onChange={(e) => onChange(e.target.value)} {...rest} />
    </Field>
  );
}

function PersonFields({ prefix, value, onChange, guarantor }: { prefix: string; value: Person | GuarantorForm; onChange: (v: Person | GuarantorForm) => void; guarantor?: boolean }) {
  const set = (k: string) => (v: string) => onChange({ ...value, [k]: v } as Person);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input id={`${prefix}-fn`} label="First name" value={value.first_name} onChange={set("first_name")} required />
      <Input id={`${prefix}-ln`} label="Last name" value={value.last_name} onChange={set("last_name")} required />
      <Input id={`${prefix}-ph`} label="Phone" type="tel" value={value.phone} onChange={set("phone")} required placeholder="+233…" hint="Receives booking SMS" />
      <Input id={`${prefix}-em`} label="E-mail" type="email" value={value.email} onChange={set("email")} required={!guarantor} />
      <Input id={`${prefix}-gc`} label="Ghana Card / passport no." value={value.ghana_card_id} onChange={set("ghana_card_id")} required={guarantor} />
      <Input id={`${prefix}-gps`} label="GPS address" value={value.gps_address} onChange={set("gps_address")} placeholder="AK-123-4567" />
      <Input id={`${prefix}-oc`} label="Occupation" value={value.occupation} onChange={set("occupation")} />
      {guarantor ? (
        <Input id={`${prefix}-rel`} label="Relationship to customer" value={(value as GuarantorForm).relationship} onChange={set("relationship")} required />
      ) : (
        <Input id={`${prefix}-city`} label="City" value={(value as Person).address_city} onChange={set("address_city")} />
      )}
    </div>
  );
}

export default function NewBookingPage() {
  const qc = useQueryClient();
  const { data: customers = [] } = useCustomers();
  const { data: cars = [] } = useCars();
  const { data: staff = [] } = useStaff();

  const [step, setStep] = useState(0);
  // Customer
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [query, setQuery] = useState("");
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [newCustomer, setNewCustomer] = useState<Person>(emptyPerson);
  const [editGuarantor, setEditGuarantor] = useState(false);
  const [guarantor, setGuarantor] = useState<GuarantorForm>(emptyGuarantor);
  // Vehicle & dates
  const [carId, setCarId] = useState("");
  const [start, setStart] = useState(todayISO());
  const [end, setEnd] = useState(addDays(todayISO(), 1));
  const [pickup, setPickup] = useState("");
  const [dropoff, setDropoff] = useState("");
  const [availability, setAvailability] = useState<"idle" | "checking" | "ok" | "taken" | "unknown">("idle");
  // Driving
  const [selfDrive, setSelfDrive] = useState(true);
  const [driverId, setDriverId] = useState("");
  const [licence, setLicence] = useState({ id: "", cls: "B", issued: "", expires: "" });
  // Payment
  const [rate, setRate] = useState("");
  const [discount, setDiscount] = useState("0");
  const [method, setMethod] = useState<"cash" | "mobile_money" | "pay_in_slip">("cash");
  const [momo, setMomo] = useState({ provider: "MTN", number: "" });
  const [slip, setSlip] = useState({ bank: "", branch: "", payee: "", reference: "", number: "", date: todayISO() });
  const [notes, setNotes] = useState("");
  // Result
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ReceiptData | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const receiptRef = useRef<HTMLDivElement>(null);
  const print = useReactToPrint({ contentRef: receiptRef, documentTitle: `YOS-receipt-${result?.reference ?? ""}` });

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers.slice(0, 8);
    return customers.filter((c) => `${c.full_name} ${c.first_name} ${c.last_name} ${c.phone} ${c.email} ${c.ghana_card_id ?? ""}`.toLowerCase().includes(q)).slice(0, 8);
  }, [customers, query]);

  const fleet = cars.filter((c) => c.status !== "retired");
  const car = cars.find((c) => c.id === carId);
  const drivers = staff.filter((s) => s.role === "driver" && s.status === "active");
  const driver = drivers.find((d) => d.id === driverId);
  const days = start && end && end > start ? daysBetween(start, end) : 0;
  const price = priceBreakdown(num(rate), days, num(discount));
  const customerName = mode === "existing" ? customer?.full_name ?? "" : `${newCustomer.first_name} ${newCustomer.last_name}`.trim();
  const needsGuarantor = mode === "new" || !customer?.guarantor || editGuarantor;

  async function checkCar(id = carId, s = start, e = end) {
    if (!id || !s || !e || e <= s) return setAvailability("idle");
    setAvailability("checking");
    try {
      const res = await api.checkAvailability(id, s, e);
      setAvailability(res.available ? "ok" : "taken");
    } catch {
      setAvailability("unknown"); // offline - the server re-checks when the booking syncs
    }
  }

  /** Returns an error message for the current step, or null when it can continue. */
  function stepError(i = step): string | null {
    if (i === 0) {
      if (mode === "existing" && !customer) return "Pick a customer, or switch to New customer.";
      if (mode === "new") {
        const c = newCustomer;
        if (!c.first_name.trim() || !c.last_name.trim()) return "Enter the customer's name.";
        if (!PHONE_RE.test(c.phone.replace(/\s/g, ""))) return "Enter a valid customer phone number.";
        if (!/^\S+@\S+\.\S+$/.test(c.email)) return "Enter a valid customer e-mail.";
      }
      if (needsGuarantor) {
        const g = guarantor;
        if (!g.first_name.trim() || !g.last_name.trim() || !g.relationship.trim() || !g.ghana_card_id.trim()) return "Complete the guarantor's name, ID and relationship.";
        if (!PHONE_RE.test(g.phone.replace(/\s/g, ""))) return "Enter a valid guarantor phone number.";
      }
    }
    if (i === 1) {
      if (!carId) return "Choose a vehicle.";
      if (start < todayISO()) return "The start date cannot be in the past.";
      if (!days) return "The return date must be after the start date.";
      if (availability === "taken") return "That car is already booked for these dates.";
      if (availability === "checking") return "Checking availability…";
    }
    if (i === 2) {
      if (selfDrive) {
        if (!licence.id.trim() || !licence.cls.trim()) return "Enter the driver's licence number and class.";
        if (licence.expires && licence.expires < end) return "The licence expires before the car is due back.";
      } else if (!driverId) return "Assign a company driver.";
    }
    if (i === 3) {
      if (num(rate) <= 0) return "Enter the daily rate.";
      if (num(discount) < 0 || num(discount) >= num(rate) * days) return "The discount must be less than the rental amount.";
      if (method === "mobile_money" && !PHONE_RE.test(momo.number.replace(/\s/g, ""))) return "Enter the Mobile Money number.";
      if (method === "pay_in_slip" && Object.values(slip).some((v) => !v.trim())) return "Complete every pay-in-slip field.";
    }
    return null;
  }

  function next() {
    const err = stepError();
    if (err) return toast.error(err);
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function buildPayload() {
    const payload: Record<string, unknown> = {
      car: carId,
      start_date: start,
      end_date: end,
      daily_rate: num(rate).toFixed(2),
      discount: num(discount).toFixed(2),
      pickup_location: pickup,
      dropoff_location: dropoff,
      special_requests: notes,
      is_self_drive: selfDrive,
      driver: selfDrive ? null : driverId,
      payment_method: method,
    };
    if (selfDrive) {
      Object.assign(payload, {
        driver_license_id: licence.id.trim(),
        driver_license_class: licence.cls.trim(),
        driver_license_issue_date: licence.issued || null,
        driver_license_expiry_date: licence.expires || null,
      });
    }
    if (mode === "existing") payload.customer = customer!.id;
    else payload.customer_data = compact(newCustomer);
    if (needsGuarantor) payload.guarantor_data = compact(guarantor);
    if (method === "mobile_money") Object.assign(payload, { mobile_money_provider: momo.provider, mobile_money_number: momo.number.replace(/\s/g, "") });
    if (method === "pay_in_slip")
      Object.assign(payload, {
        pay_in_slip_bank: slip.bank,
        pay_in_slip_branch: slip.branch,
        pay_in_slip_payee: slip.payee,
        pay_in_slip_reference: slip.reference,
        pay_in_slip_number: slip.number,
        pay_in_slip_date: slip.date,
      });
    return payload;
  }

  function localReceipt(): ReceiptData {
    const c = mode === "existing" ? customer! : newCustomer;
    const g = needsGuarantor ? guarantor : customer?.guarantor;
    return {
      reference: "PENDING",
      issuedAt: new Date().toISOString(),
      pendingSync: true,
      customer: { name: customerName, phone: c.phone, email: c.email, gps: c.gps_address },
      guarantor: g ? { name: `${g.first_name} ${g.last_name}`, phone: g.phone, relationship: g.relationship } : null,
      car: { name: car ? `${car.year} ${car.make} ${car.model}` : "Vehicle", plate: car?.license_plate ?? "" },
      start,
      end,
      days,
      pickup,
      dropoff,
      selfDrive,
      driverName: driver?.name,
      licence: selfDrive ? { id: licence.id, cls: licence.cls, issued: licence.issued || null, expires: licence.expires || null } : undefined,
      dailyRate: num(rate),
      discount: num(discount),
      total: price.total,
      paymentMethod: { cash: "Cash", mobile_money: `Mobile Money (${momo.provider})`, pay_in_slip: "Pay-in-Slip" }[method],
      paymentStatus: method === "cash" ? "Paid" : "Pending",
      paymentRef: method === "mobile_money" ? momo.number : method === "pay_in_slip" ? slip.number : undefined,
      paid: method === "cash" ? price.total : 0,
      balance: method === "cash" ? 0 : price.total,
    };
  }

  async function submit() {
    for (let i = 0; i < 4; i++) {
      const err = stepError(i);
      if (err) {
        setStep(i);
        return toast.error(err);
      }
    }
    setBusy(true);
    try {
      const created: Booking = await api.createBooking(buildPayload());
      setCreatedId(created.id);
      // The create response is the write serializer; fetch the full booking for the receipt.
      const full = await api.booking(created.id).catch(() => null);
      setResult(full ? receiptFromBooking(full, driver?.name) : { ...localReceipt(), reference: created.id.slice(0, 8).toUpperCase(), pendingSync: false });
      toast.success("Booking confirmed - SMS sent to the customer");
    } catch (err) {
      if (isQueuedOfflineError(err)) setResult(localReceipt());
      else toast.error(apiErrorMessage(err));
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: keys.bookings });
      void qc.invalidateQueries({ queryKey: keys.cars });
      void qc.invalidateQueries({ queryKey: keys.customers });
    }
  }

  function reset() {
    setResult(null);
    setCreatedId(null);
    setStep(0);
    setCustomer(null);
    setNewCustomer(emptyPerson);
    setGuarantor(emptyGuarantor);
    setEditGuarantor(false);
    setCarId("");
    setAvailability("idle");
    setDriverId("");
    setLicence({ id: "", cls: "B", issued: "", expires: "" });
    setRate("");
    setDiscount("0");
    setNotes("");
  }

  if (result) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <Panel>
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            {result.pendingSync ? <CloudOff className="size-12 text-warning-text" /> : <CheckCircle2 className="size-12 text-success-text" />}
            <h1 className="text-xl font-semibold text-foreground">{result.pendingSync ? "Saved offline - will sync automatically" : "Booking confirmed"}</h1>
            <p className="max-w-md text-sm text-muted">
              {result.pendingSync
                ? "You're offline. The booking is queued and goes to the server as soon as the connection is back. You can print a provisional receipt now."
                : `Receipt ${result.reference} for ${result.customer.name}. The customer has been sent an SMS confirmation.`}
            </p>
            {createdId && start <= todayISO() && (
              <p className="max-w-md rounded-lg bg-primary-soft px-3 py-2 text-sm text-primary-text">
                The rental starts today. Hand the car over to record the odometer, fuel and condition it leaves with.
              </p>
            )}
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {createdId && start <= todayISO() && (
                <Link href={`/dashboard/bookings?open=${createdId}`} className="btn btn-primary">
                  <KeyRound className="size-4" /> Hand over the car
                </Link>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => print()}>
                <Printer className="size-4" /> Print receipt
              </button>
              <button type="button" className="btn btn-secondary" onClick={reset}>
                New booking
              </button>
              <Link href="/dashboard/bookings" className="btn btn-ghost">
                All bookings
              </Link>
            </div>
          </div>
        </Panel>
        <div className="overflow-hidden rounded-xl border border-border shadow-sm">
          <Receipt ref={receiptRef} data={result} />
        </div>
      </div>
    );
  }

  const err = stepError();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="New booking"
        description="Customer, car, driving and payment - the receipt prints at the end."
        actions={
          <Link href="/dashboard/bookings" className="btn btn-ghost">
            <ArrowLeft className="size-4" /> Bookings
          </Link>
        }
      />

      <ol className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-surface p-1.5" aria-label="Steps">
        {STEPS.map((label, i) => {
          const done = i < step;
          const active = i === step;
          return (
            <li key={label} className="flex-1">
              <button
                type="button"
                disabled={i > step}
                onClick={() => setStep(i)}
                aria-current={active ? "step" : undefined}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm whitespace-nowrap transition-colors ${
                  active ? "bg-primary-soft font-semibold text-primary-text" : done ? "text-foreground hover:bg-surface-muted" : "text-muted"
                }`}
              >
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs ${
                    done ? "bg-success text-white" : active ? "bg-primary text-white" : "bg-surface-muted text-muted"
                  }`}
                >
                  {done ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span className={active ? "" : "hidden md:inline"}>{label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Panel title={STEPS[step]}>
            {step === 0 && (
              <div className="space-y-5">
                <Segmented
                  label="Customer type"
                  value={mode}
                  onChange={(v) => {
                    setMode(v);
                    setEditGuarantor(false);
                  }}
                  options={[
                    { value: "existing", label: "Returning customer" },
                    { value: "new", label: "New customer" },
                  ]}
                />
                {mode === "existing" ? (
                  <div className="space-y-3">
                    <SearchInput value={query} onChange={setQuery} placeholder="Name, phone, e-mail or Ghana Card" />
                    <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                      {matches.length === 0 && (
                        <li className="p-4 text-center text-sm text-muted">
                          No match.{" "}
                          <button type="button" className="font-medium text-primary-text hover:underline" onClick={() => setMode("new")}>
                            Add a new customer
                          </button>
                        </li>
                      )}
                      {matches.map((c) => {
                        const selected = customer?.id === c.id;
                        return (
                          <li key={c.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setCustomer(c);
                                setEditGuarantor(false);
                                setGuarantor(emptyGuarantor);
                              }}
                              className={`flex w-full items-center gap-3 px-4 py-3 text-left ${selected ? "bg-primary-soft" : "hover:bg-surface-muted"}`}
                            >
                              <Users className="size-4 shrink-0 text-muted" />
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-medium text-foreground">{c.full_name}</p>
                                <p className="truncate text-xs text-muted">
                                  {c.phone} · {c.total_bookings} booking{c.total_bookings === 1 ? "" : "s"}
                                  {c.status !== "active" ? ` · ${c.status}` : ""}
                                </p>
                              </div>
                              {selected && <Check className="size-4 text-primary-text" />}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {customer && customer.status === "blacklisted" && (
                      <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-text">This customer is blacklisted. Check with the CEO before renting.</p>
                    )}
                  </div>
                ) : (
                  <PersonFields prefix="cu" value={newCustomer} onChange={(v) => setNewCustomer(v as Person)} />
                )}

                {(mode === "new" || customer) && (
                  <div className="space-y-3 border-t border-border pt-5">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-sm font-semibold text-foreground">Guarantor</h3>
                      {mode === "existing" && customer?.guarantor && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            const g = customer.guarantor!;
                            setEditGuarantor(!editGuarantor);
                            setGuarantor({
                              first_name: g.first_name,
                              last_name: g.last_name,
                              phone: g.phone,
                              email: g.email ?? "",
                              ghana_card_id: g.ghana_card_id ?? "",
                              gps_address: g.gps_address ?? "",
                              occupation: g.occupation ?? "",
                              relationship: g.relationship ?? "",
                            });
                          }}
                        >
                          {editGuarantor ? "Keep guarantor on file" : "Change guarantor"}
                        </button>
                      )}
                    </div>
                    {needsGuarantor ? (
                      <PersonFields prefix="gu" guarantor value={guarantor} onChange={(v) => setGuarantor(v as GuarantorForm)} />
                    ) : (
                      <p className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2 text-sm text-foreground">
                        <UserPlus className="size-4 text-muted" />
                        {customer!.guarantor!.first_name} {customer!.guarantor!.last_name} · {customer!.guarantor!.phone}
                        {customer!.guarantor!.relationship ? ` · ${customer!.guarantor!.relationship}` : ""}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {step === 1 && (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    id="bk-start"
                    label="Pickup date"
                    type="date"
                    min={todayISO()}
                    value={start}
                    onChange={(v) => {
                      setStart(v);
                      const e = end <= v ? addDays(v, 1) : end;
                      setEnd(e);
                      void checkCar(carId, v, e);
                    }}
                    required
                  />
                  <Input
                    id="bk-end"
                    label="Return date"
                    type="date"
                    min={addDays(start, 1)}
                    value={end}
                    onChange={(v) => {
                      setEnd(v);
                      void checkCar(carId, start, v);
                    }}
                    required
                    hint={days ? `${days} day${days === 1 ? "" : "s"} · due back by 8:00 AM` : undefined}
                  />
                  <Input id="bk-pu" label="Pickup location" value={pickup} onChange={setPickup} placeholder="Main office" />
                  <Input id="bk-do" label="Drop-off location" value={dropoff} onChange={setDropoff} placeholder="Main office" />
                </div>
                <div>
                  <p className="mb-2 text-sm font-medium text-foreground">Vehicle</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {fleet.map((c) => {
                      const selected = c.id === carId;
                      const busyNow = c.status !== "available";
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setCarId(c.id);
                            void checkCar(c.id);
                          }}
                          className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                            selected ? "border-primary bg-primary-soft" : "border-border hover:bg-surface-muted"
                          }`}
                        >
                          {c.images?.[0] ? (
                            // eslint-disable-next-line @next/next/no-img-element -- remote Cloudinary/media URLs
                            <img src={c.images[0]} alt="" className="size-12 shrink-0 rounded-md object-cover" />
                          ) : (
                            <div className="size-12 shrink-0 rounded-md bg-surface-muted" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-foreground">
                              {c.year} {c.make} {c.model}
                            </p>
                            <p className="truncate font-mono text-xs text-muted">{c.license_plate}</p>
                            <p className={`text-xs ${busyNow ? "text-warning-text" : "text-success-text"}`}>{busyNow ? `Now: ${c.status_display ?? c.status}` : "Available now"}</p>
                          </div>
                          {selected && <Check className="size-4 shrink-0 text-primary-text" />}
                        </button>
                      );
                    })}
                  </div>
                  {carId && (
                    <p
                      className={`mt-3 flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                        availability === "ok"
                          ? "bg-success-soft text-success-text"
                          : availability === "taken"
                            ? "bg-danger-soft text-danger-text"
                            : "bg-surface-muted text-muted"
                      }`}
                      role="status"
                    >
                      {availability === "checking" && <Loader2 className="size-4 animate-spin" />}
                      {availability === "ok" && "Free for these dates."}
                      {availability === "taken" && "Already booked for some of these dates - pick other dates or another car."}
                      {availability === "checking" && "Checking availability…"}
                      {availability === "unknown" && "Couldn't check availability offline - the server checks again when the booking syncs."}
                      {availability === "idle" && "Choose valid dates to check availability."}
                    </p>
                  )}
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <Segmented
                  label="Driving"
                  value={selfDrive ? "self" : "driver"}
                  onChange={(v) => setSelfDrive(v === "self")}
                  options={[
                    { value: "self", label: "Self-drive" },
                    { value: "driver", label: "Company driver" },
                  ]}
                />
                {selfDrive ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input id="lc-id" label="Licence number" value={licence.id} onChange={(v) => setLicence({ ...licence, id: v })} required />
                    <Input id="lc-cls" label="Class" value={licence.cls} onChange={(v) => setLicence({ ...licence, cls: v })} required />
                    <Input id="lc-iss" label="Issued" type="date" max={todayISO()} value={licence.issued} onChange={(v) => setLicence({ ...licence, issued: v })} />
                    <Input id="lc-exp" label="Expires" type="date" min={todayISO()} value={licence.expires} onChange={(v) => setLicence({ ...licence, expires: v })} />
                  </div>
                ) : (
                  <Field label="Driver" htmlFor="bk-driver" required hint="GH₵200 driver service fee - add it to the daily rate or agree separately.">
                    <select id="bk-driver" className="input" value={driverId} onChange={(e) => setDriverId(e.target.value)}>
                      <option value="">Choose a driver…</option>
                      {drivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} · {d.phone}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                {!selfDrive && !drivers.length && <p className="text-sm text-warning-text">No active drivers on file. Add one under Staff & payroll.</p>}
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input id="py-rate" label="Daily rate (GH₵, incl. tax)" type="number" min={1} step="0.01" value={rate} onChange={setRate} required />
                  <Input id="py-disc" label="Discount (GH₵)" type="number" min={0} step="0.01" value={discount} onChange={setDiscount} />
                </div>
                <Segmented
                  label="Payment method"
                  value={method}
                  onChange={setMethod}
                  options={[
                    { value: "cash", label: "Cash" },
                    { value: "mobile_money", label: "Mobile Money" },
                    { value: "pay_in_slip", label: "Pay-in-slip" },
                  ]}
                />
                {method === "cash" && <p className="text-sm text-muted">Cash bookings are marked paid in full.</p>}
                {method === "mobile_money" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Network" htmlFor="mm-net">
                      <select id="mm-net" className="input" value={momo.provider} onChange={(e) => setMomo({ ...momo, provider: e.target.value })}>
                        <option>MTN</option>
                        <option>Telecel</option>
                        <option>AirtelTigo</option>
                      </select>
                    </Field>
                    <Input id="mm-num" label="MoMo number" type="tel" value={momo.number} onChange={(v) => setMomo({ ...momo, number: v })} required />
                    <p className="text-sm text-muted sm:col-span-2">The booking stays &ldquo;payment pending&rdquo; until the payment is confirmed.</p>
                  </div>
                )}
                {method === "pay_in_slip" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input id="ps-bank" label="Bank" value={slip.bank} onChange={(v) => setSlip({ ...slip, bank: v })} required />
                    <Input id="ps-branch" label="Branch" value={slip.branch} onChange={(v) => setSlip({ ...slip, branch: v })} required />
                    <Input id="ps-payee" label="Paid in by" value={slip.payee} onChange={(v) => setSlip({ ...slip, payee: v })} required />
                    <Input id="ps-ref" label="Reference" value={slip.reference} onChange={(v) => setSlip({ ...slip, reference: v })} required />
                    <Input id="ps-num" label="Slip number" value={slip.number} onChange={(v) => setSlip({ ...slip, number: v })} required />
                    <Input id="ps-date" label="Slip date" type="date" value={slip.date} onChange={(v) => setSlip({ ...slip, date: v })} required />
                  </div>
                )}
                <Field label="Notes / special requests" htmlFor="py-notes">
                  <textarea id="py-notes" rows={2} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
                </Field>
              </div>
            )}

            {step === 4 && (
              <dl className="divide-y divide-border">
                <DetailRow label="Customer">{customerName}</DetailRow>
                <DetailRow label="Guarantor">
                  {needsGuarantor ? `${guarantor.first_name} ${guarantor.last_name} (${guarantor.relationship})` : `${customer?.guarantor?.first_name} ${customer?.guarantor?.last_name} (on file)`}
                </DetailRow>
                <DetailRow label="Vehicle">{car ? `${car.year} ${car.make} ${car.model} · ${car.license_plate}` : "—"}</DetailRow>
                <DetailRow label="Period">
                  {formatDate(start)} – {formatDate(end)} ({days} day{days === 1 ? "" : "s"})
                </DetailRow>
                <DetailRow label="Driving">{selfDrive ? `Self-drive · licence ${licence.id} (${licence.cls})` : driver?.name ?? "—"}</DetailRow>
                <DetailRow label="Payment">{{ cash: "Cash (paid)", mobile_money: `Mobile Money · ${momo.provider} ${momo.number}`, pay_in_slip: `Pay-in-slip · ${slip.bank} #${slip.number}` }[method]}</DetailRow>
              </dl>
            )}

            <div className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-4">
              <button type="button" className="btn btn-ghost" disabled={step === 0 || busy} onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft className="size-4" /> Back
              </button>
              {step < STEPS.length - 1 ? (
                <button type="button" className="btn btn-primary" onClick={next} aria-disabled={!!err}>
                  Continue <ArrowRight className="size-4" />
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={submit} disabled={busy}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Confirm booking
                </button>
              )}
            </div>
          </Panel>
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <Panel title="Summary">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Customer</dt>
                <dd className="truncate text-right text-foreground">{customerName || "—"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Vehicle</dt>
                <dd className="truncate text-right text-foreground">{car ? `${car.make} ${car.model}` : "—"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Days</dt>
                <dd className="tabular text-foreground">{days || "—"}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-border pt-2">
                <dt className="text-muted">Rental</dt>
                <dd className="tabular text-foreground">{formatMoney(num(rate) * days)}</dd>
              </div>
              <div className="flex justify-between gap-3 text-xs">
                <dt className="text-muted">incl. 12% tax</dt>
                <dd className="tabular text-muted">{formatMoney(price.tax)}</dd>
              </div>
              {num(discount) > 0 && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Discount</dt>
                  <dd className="tabular text-foreground">− {formatMoney(discount)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-3 border-t border-border pt-2 text-base font-semibold">
                <dt>Total</dt>
                <dd className="tabular">{formatMoney(price.total)}</dd>
              </div>
            </dl>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
