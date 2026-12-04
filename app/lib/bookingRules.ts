import type { Booking } from "./types";
import { num } from "./types";

/** Business rules shared by the booking screens, receipts and alerts. */
export const ON_RENT: Booking["status"][] = ["rented", "extended_booking"];
export const VAT_RATE = 0.12; // receipts show the 12% tax included in the daily rate
export const RETURN_HOUR = 8; // cars are due back by 08:00 on the end date
const LATE_AFTER_HOUR = 9; // one hour of grace, as the server calculates it

export const todayISO = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time

export const daysBetween = (start: string, end: string) =>
  Math.max(1, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86_400_000));

export const overdueBookings = (bookings: Booking[]) =>
  bookings.filter((b) => ON_RENT.includes(b.status) && b.end_date < todayISO());

export const dueToday = (bookings: Booking[]) => bookings.filter((b) => ON_RENT.includes(b.status) && b.end_date === todayISO());

export const pickupsToday = (bookings: Booking[]) =>
  bookings.filter((b) => ["reserved", "rented"].includes(b.status) && b.start_date === todayISO());

/** Money received so far, net of refunds. */
export function paidAmount(b: Booking) {
  return b.amount_paid != null ? num(b.amount_paid) : b.payment_status === "paid" ? num(b.total_amount) : 0;
}

/** Rental total plus any late charge. */
export const amountDue = (b: Booking) => (b.amount_due != null ? num(b.amount_due) : num(b.total_amount) + num(b.penalty_amount));

export const balanceDue = (b: Booking) =>
  b.status === "cancelled" ? 0 : b.balance_due != null ? num(b.balance_due) : Math.max(0, amountDue(b) - paidAmount(b));

/** Late-return estimate shown before marking a car returned (the server computes the final figure). */
export function latePenalty(endDate: string, returnedAt: Date, dailyRate: number) {
  const due = new Date(`${endDate}T0${LATE_AFTER_HOUR}:00:00`);
  const hoursLate = (returnedAt.getTime() - due.getTime()) / 3_600_000;
  if (hoursLate <= 0) return { daysLate: 0, amount: 0 };
  const daysLate = Math.ceil(hoursLate / 24);
  return { daysLate, amount: Math.round(daysLate * dailyRate * 1.1 * 100) / 100 };
}

/**
 * Price breakdown. Rates are tax-inclusive, so the tax inside an amount is amount x r / (1 + r)
 * (12/112 of it at 12%), worked out after the discount.
 */
export function priceBreakdown(dailyRate: number, days: number, discount: number) {
  const gross = dailyRate * days;
  const total = Math.max(0, gross - discount);
  const net = total / (1 + VAT_RATE);
  return { gross, discount, total, net, tax: total - net };
}
