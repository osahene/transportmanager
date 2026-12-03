/* eslint-disable @typescript-eslint/no-explicit-any -- request bodies mirror the DRF serializers */
import $axios from "./client";
import type { Booking, Car, CarDetail, Customer, InsurancePolicy, MaintenanceRecord, SalaryPayment, Staff } from "./types";

/** Follow DRF pagination and return every row (the fleet/customer lists are small). */
async function fetchAll<T>(url: string, params?: Record<string, unknown>): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; page <= 100; page++) {
    const { data } = await $axios.get(url, { params: { ...params, page } });
    if (Array.isArray(data)) return data as T[];
    rows.push(...(data.results ?? []));
    if (!data.next) break;
  }
  return rows;
}

/** Every call the transport manager makes. Requests go to this app's BFF (/api/proxy). */
export const api = {
  // Fleet
  cars: () => fetchAll<Car>("/cars/"),
  car: async (id: string) => (await $axios.get<CarDetail>(`/cars/${id}/`)).data,
  updateCarStatus: (id: string, status: string, reason?: string) => $axios.post(`/cars/${id}/update_status/`, { status, reason }),
  logCarEvent: (id: string, payload: Record<string, unknown>) => $axios.patch(`/cars/${id}/payload/`, payload),
  carMaintenance: async (id: string) => (await $axios.get<MaintenanceRecord[]>(`/cars/${id}/maintenance_records/`)).data,

  // Bookings
  bookings: () => fetchAll<Booking>("/bookings/"),
  booking: async (id: string) => (await $axios.get<Booking>(`/bookings/${id}/`)).data,
  checkAvailability: async (car_id: string, start_date: string, end_date: string) =>
    (await $axios.get<{ available: boolean }>("/bookings/check_availability/", { params: { car_id, start_date, end_date } })).data,
  createBooking: async (payload: any) => (await $axios.post<Booking>("/bookings/", payload)).data,
  cancelBooking: (id: string, reason: string, refund_amount: number) => $axios.post(`/bookings/${id}/cancel/`, { reason, refund_amount }),
  recordPayment: (id: string, amount: number, reference?: string) => $axios.post(`/bookings/${id}/record_payment/`, { amount, reference }),
  pickUpBooking: (id: string) => $axios.post(`/bookings/${id}/mark_picked_up/`),
  returnBooking: async (id: string, data: { actual_return_time: string; return_mileage?: number }) =>
    (await $axios.post<{ penalty: number }>(`/bookings/${id}/mark_returned/`, data)).data,
  extendBooking: async (id: string, new_end_date: string) =>
    (await $axios.post<{ extra_amount: number; booking: Booking }>(`/bookings/${id}/extend/`, { new_end_date })).data,
  smsReceipt: (id: string) => $axios.post(`/bookings/${id}/send_sms_receipt/`),
  emailReceipt: (id: string) => $axios.post(`/bookings/${id}/send_email_receipt/`),

  // Customers
  customers: () => fetchAll<Customer>("/customers/"),
  customer: async (id: string) => (await $axios.get<Customer>(`/customers/${id}/`)).data,
  customerBookings: async (id: string) => (await $axios.get<{ bookings: Booking[] }>(`/customers/${id}/bookings/`)).data.bookings,
  smsCustomer: (id: string, message: string) => $axios.post(`/customers/${id}/send-sms/`, { message }),
  smsCustomers: (customer_ids: string[], message: string) => $axios.post("/customers/send-bulk-sms/", { customer_ids, message }),

  // Staff & payroll
  staff: () => fetchAll<Staff>("/staff/"),
  createStaff: (payload: any) => $axios.post<Staff>("/staff/", payload),
  salaryHistory: (id: string) => fetchAll<SalaryPayment>(`/staff/${id}/salary_history/`),
  driverTrips: (id: string) => fetchAll<Booking>(`/staff/${id}/bookings/`),
  paySalary: async (payload: any) => (await $axios.post<SalaryPayment>("/staff/salary-payments/", payload)).data,
  salaryEmail: (id: string) => $axios.post(`/staff/salary-payments/${id}/send_email/`),
  salarySms: (id: string) => $axios.post(`/staff/salary-payments/${id}/send_sms/`),

  // Maintenance & insurance
  maintenance: () => fetchAll<MaintenanceRecord>("/events/maintenance/"),
  createMaintenance: (payload: any) => $axios.post("/events/maintenance/", payload),
  completeMaintenance: (id: string, actual_end_date?: string) => $axios.post(`/events/maintenance/${id}/complete/`, { actual_end_date }),
  extendMaintenance: (id: string, new_estimated_date: string, reason: string) =>
    $axios.post(`/events/maintenance/${id}/extend_deadline/`, { new_estimated_date, reason }),
  insurance: (vehicleId?: string) => fetchAll<InsurancePolicy>("/insurance/", vehicleId ? { vehicleId } : undefined),
  expiringInsurance: async (days = 30) => (await $axios.get<InsurancePolicy[]>("/insurance/expiring/", { params: { days } })).data,
  renewInsurance: (id: string, payload: { endDate: string; premium: number; startDate?: string }) =>
    $axios.post(`/insurance/${id}/renew/`, payload),
};
