"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { ChevronRight, MessageSquare, Phone, Plus, Users } from "lucide-react";
import PageHeader from "@/app/components/ui/PageHeader";
import Panel from "@/app/components/ui/Panel";
import Modal from "@/app/components/ui/Modal";
import EmptyState, { ErrorState } from "@/app/components/ui/EmptyState";
import { StatusBadge } from "@/app/components/ui/Badge";
import { Avatar, DetailRow, Field, SearchInput, Skeleton } from "@/app/components/ui/Controls";
import { api } from "@/app/lib/api";
import { useCustomerBookings, useCustomers } from "@/app/lib/queries";
import { carOf, type Customer } from "@/app/lib/types";
import { formatDate, formatMoney, titleCase } from "@/app/lib/format";
import { apiErrorMessage } from "@/app/lib/errors";
import { isQueuedOfflineError } from "@/app/lib/client";

const PAGE = 40;

function SmsForm({ customer, onDone }: { customer: Customer; onDone: () => void }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await api.smsCustomer(customer.id, message.trim());
          toast.success("SMS sent");
          onDone();
        } catch (err) {
          if (isQueuedOfflineError(err)) onDone();
          else toast.error(apiErrorMessage(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field label={`Message to ${customer.phone}`} htmlFor="sms-msg" hint={`${message.length}/160`}>
        <textarea id="sms-msg" rows={3} maxLength={459} className="input" value={message} onChange={(e) => setMessage(e.target.value)} />
      </Field>
      <button type="submit" className="btn btn-primary w-full" disabled={busy || !message.trim()}>
        {busy ? "Sending…" : "Send SMS"}
      </button>
    </form>
  );
}

function CustomerModal({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const { data: bookings = [], isLoading } = useCustomerBookings(customer.id);
  const [sms, setSms] = useState(false);
  const g = customer.guarantor;
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          {customer.full_name} <StatusBadge status={customer.status} />
        </span>
      }
      description={`Customer since ${formatDate(customer.created_at, { month: "long", year: "numeric" })}`}
      footer={
        <>
          <a href={`tel:${customer.phone}`} className="btn btn-secondary">
            <Phone className="size-4" /> Call
          </a>
          <button type="button" className="btn btn-secondary" onClick={() => setSms((v) => !v)}>
            <MessageSquare className="size-4" /> SMS
          </button>
          <Link href="/dashboard/bookings/new" className="btn btn-primary">
            <Plus className="size-4" /> New booking
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        {sms && (
          <div className="rounded-xl border border-border p-4">
            <SmsForm customer={customer} onDone={() => setSms(false)} />
          </div>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          <dl className="divide-y divide-border">
            <DetailRow label="Phone">{customer.phone}</DetailRow>
            <DetailRow label="E-mail">{customer.email || "—"}</DetailRow>
            <DetailRow label="Ghana Card">{customer.ghana_card_id || "—"}</DetailRow>
            <DetailRow label="GPS">{customer.gps_address || "—"}</DetailRow>
            <DetailRow label="Occupation">{customer.occupation || "—"}</DetailRow>
          </dl>
          <dl className="divide-y divide-border">
            <DetailRow label="Bookings">{customer.total_bookings}</DetailRow>
            <DetailRow label="Total spent">{formatMoney(customer.total_spent)}</DetailRow>
            <DetailRow label="Tier">{titleCase(customer.loyalty_tier) || "—"}</DetailRow>
            <DetailRow label="Guarantor">{g ? `${g.first_name} ${g.last_name}` : "—"}</DetailRow>
            {g && <DetailRow label="Guarantor phone">{g.phone}</DetailRow>}
          </dl>
        </div>
        <section>
          <h3 className="mb-2 text-sm font-semibold text-foreground">Rental history</h3>
          {isLoading ? (
            <Skeleton className="h-24" />
          ) : !bookings.length ? (
            <p className="text-sm text-muted">No bookings yet.</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {bookings.map((b) => {
                const car = carOf(b);
                return (
                  <li key={b.id}>
                    <Link href={`/dashboard/bookings?open=${b.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-surface-muted/60">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-foreground">{car ? `${car.make} ${car.model}` : "Vehicle"}</p>
                        <p className="text-xs text-muted">
                          {formatDate(b.start_date)} – {formatDate(b.end_date)}
                        </p>
                      </div>
                      <span className="tabular text-sm">{formatMoney(b.total_amount)}</span>
                      <StatusBadge status={b.status} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
}

export default function CustomersPage() {
  const { data: customers = [], isLoading, error, refetch } = useCustomers();
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [selected, setSelected] = useState<Customer | null>(null);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = [...customers].sort((a, b) => (b.last_booking ?? b.created_at).localeCompare(a.last_booking ?? a.created_at));
    return q ? list.filter((c) => `${c.full_name} ${c.phone} ${c.email} ${c.ghana_card_id ?? ""}`.toLowerCase().includes(q)) : list;
  }, [customers, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        description="Contact details, guarantors and rental history. New customers are added while booking."
        actions={
          <Link href="/dashboard/bookings/new" className="btn btn-primary">
            <Plus className="size-4" /> New booking
          </Link>
        }
      />
      <Panel bodyClassName="">
        <div className="border-b border-border p-4 sm:px-5">
          <SearchInput value={search} onChange={setSearch} placeholder="Name, phone, e-mail or Ghana Card" className="w-full sm:max-w-sm" />
        </div>
        {isLoading && !customers.length ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : error && !customers.length ? (
          <ErrorState onRetry={() => refetch()} />
        ) : !rows.length ? (
          <EmptyState icon={Users} title={search ? "No matching customers" : "No customers yet"} />
        ) : (
          <>
            <ul className="divide-y divide-border">
              {rows.slice(0, shown).map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => setSelected(c)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-muted/60 sm:px-5">
                    <Avatar name={c.full_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{c.full_name}</p>
                      <p className="truncate text-xs text-muted">
                        {c.phone}
                        <span className="hidden sm:inline"> · {c.email}</span>
                      </p>
                    </div>
                    <div className="hidden text-right sm:block">
                      <p className="tabular text-sm text-foreground">{formatMoney(c.total_spent)}</p>
                      <p className="text-xs text-muted">
                        {c.total_bookings} booking{c.total_bookings === 1 ? "" : "s"}
                      </p>
                    </div>
                    {c.status !== "active" && <StatusBadge status={c.status} />}
                    <ChevronRight className="size-4 shrink-0 text-muted" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm text-muted sm:px-5">
              <span>
                Showing {Math.min(shown, rows.length)} of {rows.length}
              </span>
              {shown < rows.length && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShown((n) => n + PAGE)}>
                  Show more
                </button>
              )}
            </div>
          </>
        )}
      </Panel>
      {selected && <CustomerModal customer={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
