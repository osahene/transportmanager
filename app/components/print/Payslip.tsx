import { forwardRef } from "react";
import { formatDate, formatMoney, titleCase } from "@/app/lib/format";
import { num, type SalaryPayment, type Staff } from "@/app/lib/types";
import { COMPANY } from "./Receipt";

/** Printable payslip - black on white regardless of theme. */
const Payslip = forwardRef<HTMLDivElement, { staff: Staff; payment: SalaryPayment }>(function Payslip({ staff, payment }, ref) {
  const rows: [string, number][] = [
    ["Basic salary", num(payment.basic_salary)],
    ["Overtime", num(payment.overtime)],
    ["Bonuses", num(payment.bonuses)],
  ];
  return (
    <div ref={ref} className="bg-white p-8 text-[13px] text-gray-900" style={{ colorScheme: "light" }}>
      <style>{`@page { size: A5; margin: 12mm; }`}</style>
      <header className="flex items-start justify-between border-b-2 border-gray-900 pb-3">
        <div>
          <p className="text-xl font-bold">{COMPANY.name}</p>
          <p className="text-gray-600">{COMPANY.address}</p>
        </div>
        <div className="text-right">
          <p className="font-bold uppercase">Payslip</p>
          <p>{formatDate(payment.month, { month: "long", year: "numeric" })}</p>
        </div>
      </header>
      <section className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <p className="text-xs text-gray-500 uppercase">Employee</p>
          <p className="font-semibold">{staff.name}</p>
          <p>
            {staff.employee_id} · {staff.role_display || titleCase(staff.role)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-500 uppercase">Paid</p>
          <p>{payment.payment_date ? formatDate(payment.payment_date) : "Pending"}</p>
          <p>{titleCase(payment.payment_method) || "—"}</p>
          {staff.account_number && (
            <p>
              {staff.bank_name} · {staff.account_number}
            </p>
          )}
        </div>
      </section>
      <table className="mt-5 w-full">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-b border-gray-200">
              <td className="py-1.5">{label}</td>
              <td className="py-1.5 text-right tabular-nums">{formatMoney(value)}</td>
            </tr>
          ))}
          <tr className="border-b border-gray-200">
            <td className="py-1.5">Deductions</td>
            <td className="py-1.5 text-right tabular-nums">− {formatMoney(payment.deductions)}</td>
          </tr>
          <tr className="text-base font-bold">
            <td className="pt-2">Net pay</td>
            <td className="pt-2 text-right tabular-nums">{formatMoney(payment.net_salary)}</td>
          </tr>
        </tbody>
      </table>
      <footer className="mt-10 grid grid-cols-2 gap-8 text-xs">
        <div>
          <div className="border-b border-dotted border-gray-500 pt-8" />
          <p className="mt-1">Employee signature</p>
        </div>
        <div>
          <div className="border-b border-dotted border-gray-500 pt-8" />
          <p className="mt-1">Authorised by</p>
        </div>
      </footer>
    </div>
  );
});

export default Payslip;
