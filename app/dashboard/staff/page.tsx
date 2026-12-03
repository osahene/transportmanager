"use client";

import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useReactToPrint } from "react-to-print";
import toast from "react-hot-toast";
import { Banknote, ChevronRight, Mail, MessageSquare, Printer, UserPlus, Users } from "lucide-react";
import PageHeader from "@/app/components/ui/PageHeader";
import Panel from "@/app/components/ui/Panel";
import Modal from "@/app/components/ui/Modal";
import EmptyState, { ErrorState } from "@/app/components/ui/EmptyState";
import { StatusBadge } from "@/app/components/ui/Badge";
import { Avatar, DetailRow, Field, SearchInput, Segmented, Skeleton } from "@/app/components/ui/Controls";
import Payslip from "@/app/components/print/Payslip";
import { api } from "@/app/lib/api";
import { keys, useStaff } from "@/app/lib/queries";
import { todayISO } from "@/app/lib/bookingRules";
import { num, type SalaryPayment, type Staff } from "@/app/lib/types";
import { formatDate, formatMoney, titleCase } from "@/app/lib/format";
import { apiErrorMessage } from "@/app/lib/errors";
import { isQueuedOfflineError } from "@/app/lib/client";

/** Managers and administrators are added by the CEO (they sign in to this app). */
const ROLES = [
  { value: "driver", label: "Driver" },
  { value: "mechanic", label: "Mechanic" },
  { value: "other", label: "Other" },
];
const thisMonth = () => `${todayISO().slice(0, 7)}-01`;
const historyKey = (id: string) => ["staff", id, "salary"] as const;

async function attempt(fn: () => Promise<unknown>, ok: string, done: () => void) {
  try {
    await fn();
    toast.success(ok);
    done();
    return true;
  } catch (err) {
    if (isQueuedOfflineError(err)) {
      done();
      return true;
    }
    toast.error(apiErrorMessage(err));
    return false;
  }
}

function AddStaffModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    name: "",
    email: "",
    phone: "",
    role: "driver",
    employment_type: "full_time",
    shift: "day",
    salary: "",
    hire_date: todayISO(),
    bank_name: "",
    account_number: "",
    account_name: "",
    driver_license_id: "",
    driver_license_class: "",
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Add staff"
      description="Drivers, mechanics and other workers. Managers who sign in to this app are added by the CEO."
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="add-staff" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Add staff"}
          </button>
        </>
      }
    >
      <form
        id="add-staff"
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          await attempt(() => api.createStaff({ ...f, email: f.email.trim().toLowerCase(), salary: Number(f.salary).toFixed(2) }), `${f.name} added`, () => {
            void qc.invalidateQueries({ queryKey: keys.staff });
            onClose();
          });
          setBusy(false);
        }}
      >
        <Field label="Full name" htmlFor="sf-name" required>
          <input id="sf-name" className="input" required value={f.name} onChange={set("name")} />
        </Field>
        <Field label="Role" htmlFor="sf-role" required>
          <select id="sf-role" className="input" value={f.role} onChange={set("role")}>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Phone" htmlFor="sf-phone" required>
          <input id="sf-phone" type="tel" className="input" required value={f.phone} onChange={set("phone")} />
        </Field>
        <Field label="E-mail" htmlFor="sf-email" required>
          <input id="sf-email" type="email" className="input" required value={f.email} onChange={set("email")} />
        </Field>
        <Field label="Employment" htmlFor="sf-emp">
          <select id="sf-emp" className="input" value={f.employment_type} onChange={set("employment_type")}>
            <option value="full_time">Full time</option>
            <option value="part_time">Part time</option>
            <option value="contract">Contract</option>
            <option value="casual">Casual</option>
          </select>
        </Field>
        <Field label="Shift" htmlFor="sf-shift">
          <select id="sf-shift" className="input" value={f.shift} onChange={set("shift")}>
            <option value="day">Day</option>
            <option value="night">Night</option>
            <option value="flexible">Flexible</option>
            <option value="24_hour">24 hour</option>
          </select>
        </Field>
        <Field label="Monthly salary (GH₵)" htmlFor="sf-sal" required>
          <input id="sf-sal" type="number" min={0} step="0.01" className="input" required value={f.salary} onChange={set("salary")} />
        </Field>
        <Field label="Start date" htmlFor="sf-hire" required>
          <input id="sf-hire" type="date" className="input" required value={f.hire_date} onChange={set("hire_date")} />
        </Field>
        {f.role === "driver" && (
          <>
            <Field label="Licence number" htmlFor="sf-lic" required>
              <input id="sf-lic" className="input" required value={f.driver_license_id} onChange={set("driver_license_id")} />
            </Field>
            <Field label="Licence class" htmlFor="sf-lcl" required>
              <input id="sf-lcl" className="input" required value={f.driver_license_class} onChange={set("driver_license_class")} />
            </Field>
          </>
        )}
        <Field label="Bank" htmlFor="sf-bank">
          <input id="sf-bank" className="input" value={f.bank_name} onChange={set("bank_name")} />
        </Field>
        <Field label="Account number" htmlFor="sf-acc">
          <input id="sf-acc" className="input" value={f.account_number} onChange={set("account_number")} />
        </Field>
      </form>
    </Modal>
  );
}

function PayModal({ staff, onClose, onPaid }: { staff: Staff; onClose: () => void; onPaid: (p: SalaryPayment) => void }) {
  const [f, setF] = useState({ month: thisMonth().slice(0, 7), basic: String(num(staff.salary)), overtime: "0", bonuses: "0", deductions: "0", method: "bank_transfer", date: todayISO() });
  const [busy, setBusy] = useState(false);
  const net = num(f.basic) + num(f.overtime) + num(f.bonuses) - num(f.deductions);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <Modal
      open
      onClose={onClose}
      title={`Pay ${staff.name}`}
      description={`${staff.role_display ?? titleCase(staff.role)} · ${staff.employee_id}`}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="pay-form" className="btn btn-primary" disabled={busy || net <= 0}>
            {busy ? "Saving…" : `Pay ${formatMoney(net)}`}
          </button>
        </>
      }
    >
      <form
        id="pay-form"
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const payment = await api.paySalary({
              staff: staff.id,
              month: `${f.month}-01`,
              basic_salary: num(f.basic).toFixed(2),
              overtime: num(f.overtime).toFixed(2),
              bonuses: num(f.bonuses).toFixed(2),
              deductions: num(f.deductions).toFixed(2),
              net_salary: net.toFixed(2),
              payment_method: f.method,
              is_paid: true,
              payment_date: f.date,
            });
            toast.success("Salary recorded");
            onPaid(payment);
          } catch (err) {
            if (isQueuedOfflineError(err)) onClose();
            else toast.error(apiErrorMessage(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Month" htmlFor="pm-month" required>
          <input id="pm-month" type="month" className="input" required value={f.month} onChange={set("month")} />
        </Field>
        <Field label="Paid on" htmlFor="pm-date" required>
          <input id="pm-date" type="date" className="input" required value={f.date} onChange={set("date")} />
        </Field>
        <Field label="Basic salary" htmlFor="pm-basic" required>
          <input id="pm-basic" type="number" min={0} step="0.01" className="input" required value={f.basic} onChange={set("basic")} />
        </Field>
        <Field label="Overtime" htmlFor="pm-ot">
          <input id="pm-ot" type="number" min={0} step="0.01" className="input" value={f.overtime} onChange={set("overtime")} />
        </Field>
        <Field label="Bonuses" htmlFor="pm-bonus">
          <input id="pm-bonus" type="number" min={0} step="0.01" className="input" value={f.bonuses} onChange={set("bonuses")} />
        </Field>
        <Field label="Deductions" htmlFor="pm-ded">
          <input id="pm-ded" type="number" min={0} step="0.01" className="input" value={f.deductions} onChange={set("deductions")} />
        </Field>
        <Field label="Method" htmlFor="pm-method">
          <select id="pm-method" className="input" value={f.method} onChange={set("method")}>
            <option value="bank_transfer">Bank transfer</option>
            <option value="mobile_money">Mobile Money</option>
            <option value="cash">Cash</option>
          </select>
        </Field>
        <div className="flex flex-col justify-end">
          <p className="text-xs text-muted">Net pay</p>
          <p className="tabular text-xl font-semibold text-foreground">{formatMoney(net)}</p>
        </div>
      </form>
    </Modal>
  );
}

function StaffModal({ staff, onClose, onPay, highlight }: { staff: Staff; onClose: () => void; onPay: () => void; highlight?: string }) {
  const { data: history = [], isLoading } = useQuery({ queryKey: historyKey(staff.id), queryFn: () => api.salaryHistory(staff.id) });
  const [printing, setPrinting] = useState<SalaryPayment | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const print = useReactToPrint({ contentRef: ref, documentTitle: `Payslip-${staff.employee_id}` });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          {staff.name} <StatusBadge status={staff.status} />
        </span>
      }
      description={`${staff.role_display ?? titleCase(staff.role)} · ${staff.employee_id} · since ${formatDate(staff.hire_date)}`}
      footer={
        staff.status === "active" && (
          <button type="button" className="btn btn-primary" onClick={onPay}>
            <Banknote className="size-4" /> Pay salary
          </button>
        )
      }
    >
      <div className="space-y-5">
        <dl className="grid gap-x-6 divide-y divide-border sm:grid-cols-2 sm:divide-y-0">
          <DetailRow label="Phone">{staff.phone}</DetailRow>
          <DetailRow label="E-mail">{staff.email}</DetailRow>
          <DetailRow label="Salary">{formatMoney(staff.salary)}</DetailRow>
          <DetailRow label="Bank">{staff.account_number ? `${staff.bank_name} · ${staff.account_number}` : "—"}</DetailRow>
          {staff.role === "driver" && <DetailRow label="Licence">{staff.driver_license_id ? `${staff.driver_license_id} (${staff.driver_license_class})` : "—"}</DetailRow>}
          {staff.role === "driver" && <DetailRow label="Trips completed">{staff.completed_bookings ?? 0}</DetailRow>}
        </dl>
        <section>
          <h3 className="mb-2 text-sm font-semibold text-foreground">Salary history</h3>
          {isLoading ? (
            <Skeleton className="h-24" />
          ) : !history.length ? (
            <p className="text-sm text-muted">No payments recorded yet.</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {history.map((p) => (
                <li key={p.id} className={`flex flex-wrap items-center gap-2 px-3 py-2.5 ${p.id === highlight ? "bg-success-soft" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-foreground">{formatDate(p.month, { month: "long", year: "numeric" })}</p>
                    <p className="text-xs text-muted">
                      {p.is_paid ? `Paid ${formatDate(p.payment_date)}` : "Pending"} · {titleCase(p.payment_method)}
                    </p>
                  </div>
                  <span className="tabular text-sm font-medium">{formatMoney(p.net_salary)}</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className="btn-icon size-8"
                      aria-label="Print payslip"
                      title="Print payslip"
                      onClick={() => {
                        setPrinting(p);
                        setTimeout(() => print(), 0);
                      }}
                    >
                      <Printer className="size-4" />
                    </button>
                    <button type="button" className="btn-icon size-8" aria-label="E-mail payslip" title="E-mail payslip" onClick={() => attempt(() => api.salaryEmail(p.id), "Payslip e-mailed", () => {})}>
                      <Mail className="size-4" />
                    </button>
                    <button type="button" className="btn-icon size-8" aria-label="SMS payment notice" title="SMS payment notice" onClick={() => attempt(() => api.salarySms(p.id), "SMS sent", () => {})}>
                      <MessageSquare className="size-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="hidden">{printing && <Payslip ref={ref} staff={staff} payment={printing} />}</div>
      </div>
    </Modal>
  );
}

export default function StaffPage() {
  const qc = useQueryClient();
  const { data: staff = [], isLoading, error, refetch } = useStaff();
  const [filter, setFilter] = useState<"active" | "driver" | "inactive" | "all">("active");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<Staff | null>(null);
  const [paying, setPaying] = useState<Staff | null>(null);
  const [justPaid, setJustPaid] = useState<string>();

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((s) => {
      if (filter === "active" && s.status !== "active") return false;
      if (filter === "driver" && (s.role !== "driver" || s.status !== "active")) return false;
      if (filter === "inactive" && s.status === "active") return false;
      return !q || `${s.name} ${s.employee_id} ${s.phone} ${s.email} ${s.role}`.toLowerCase().includes(q);
    });
  }, [staff, filter, search]);

  const payroll = staff.filter((s) => s.status === "active").reduce((sum, s) => sum + num(s.salary), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff & payroll"
        description={`${staff.filter((s) => s.status === "active").length} active staff · monthly payroll ${formatMoney(payroll)}`}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            <UserPlus className="size-4" /> Add staff
          </button>
        }
      />
      <Panel bodyClassName="">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <Segmented
            label="Staff filter"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "active", label: "Active" },
              { value: "driver", label: "Drivers" },
              { value: "inactive", label: "Inactive" },
              { value: "all", label: "All" },
            ]}
          />
          <SearchInput value={search} onChange={setSearch} placeholder="Name, ID or phone" className="w-full lg:w-72" />
        </div>
        {isLoading && !staff.length ? (
          <div className="space-y-3 p-5">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : error && !staff.length ? (
          <ErrorState onRetry={() => refetch()} />
        ) : !rows.length ? (
          <EmptyState icon={Users} title="No staff here" />
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                <button type="button" onClick={() => setSelected(s)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <Avatar name={s.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{s.name}</p>
                    <p className="truncate text-xs text-muted">
                      {s.role_display ?? titleCase(s.role)} · {s.employee_id} · {s.phone}
                    </p>
                  </div>
                  <span className="tabular hidden text-sm text-foreground sm:block">{formatMoney(s.salary)}</span>
                  {s.status !== "active" && <StatusBadge status={s.status} />}
                </button>
                {s.status === "active" && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPaying(s)}>
                    <Banknote className="size-4" /> <span className="hidden sm:inline">Pay</span>
                  </button>
                )}
                <ChevronRight className="hidden size-4 shrink-0 text-muted sm:block" />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {adding && <AddStaffModal onClose={() => setAdding(false)} />}
      {selected && !paying && (
        <StaffModal
          staff={selected}
          highlight={justPaid}
          onClose={() => {
            setSelected(null);
            setJustPaid(undefined);
          }}
          onPay={() => setPaying(selected)}
        />
      )}
      {paying && (
        <PayModal
          staff={paying}
          onClose={() => setPaying(null)}
          onPaid={(p) => {
            void qc.invalidateQueries({ queryKey: historyKey(paying.id) });
            setJustPaid(p.id);
            setSelected(paying); // open the history so the payslip can be printed or sent
            setPaying(null);
          }}
        />
      )}
    </div>
  );
}
