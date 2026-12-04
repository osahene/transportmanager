/** Shapes returned by the Django API (snake_case, as sent). Money fields arrive as strings. */

export type Money = number | string;

export type CarStatus = "available" | "rented" | "reserved" | "extended_booking" | "maintenance" | "retired";

export interface Car {
  id: string;
  make: string;
  model: string;
  year: number;
  color: string;
  color_hex?: string;
  license_plate: string;
  vin?: string | null;
  fuel_type: string;
  transmission: string;
  seats: number;
  mileage: number;
  features: string[];
  description?: string;
  status: CarStatus;
  status_display?: string;
  images: string[];
  created_at?: string;
  total_revenue?: Money;
  total_expenses?: Money;
  roadworthy_expiry?: string | null;
  service_interval_km?: number;
  next_service_km?: number | null;
  next_service_date?: string | null;
  disposal_date?: string | null;
}

/** Something about a car that needs attention (from /cars/alerts/ or a car's detail). */
export interface FleetAlert {
  level: "danger" | "warning";
  kind: "insurance" | "roadworthy" | "service" | "maintenance" | "overdue" | "incident";
  car_id: string;
  car: string;
  license_plate: string;
  title: string;
  detail?: string;
  date?: string | null;
  link?: string | null;
}

export interface Inspection {
  id: string;
  booking?: string | null;
  booking_reference?: string | null;
  kind: "pickup" | "return" | "routine";
  kind_display: string;
  odometer?: number | null;
  fuel_level?: number | null;
  checklist?: Record<string, boolean>;
  damage_notes?: string;
  notes?: string;
  recorded_at: string;
  recorded_by_name?: string;
}

export interface Incident {
  id: string;
  car: string;
  booking?: string | null;
  event_type: "accident" | "damage" | "fine";
  event_type_display: string;
  title: string;
  description?: string;
  date: string;
  amount?: Money | null;
  responsible?: string;
  responsible_display?: string;
  resolved: boolean;
  resolution?: string;
  created_by_name?: string;
}

export interface CarDetail extends Car {
  purchase_price?: Money;
  purchase_date?: string;
  bookings?: Booking[];
  maintenance_records?: MaintenanceRecord[];
  insurance_policies?: InsurancePolicy[];
  inspections?: Inspection[];
  incidents?: Incident[];
  alerts?: FleetAlert[];
  timeline_events?: {
    id: string;
    type?: string;
    event_type: string;
    title: string;
    description?: string;
    date: string;
    amount?: number;
    cost?: number;
    status?: string;
    by?: string;
  }[];
}

export interface Guarantor {
  id: string;
  first_name: string;
  last_name: string;
  full_name?: string;
  email?: string;
  phone: string;
  ghana_card_id?: string;
  relationship?: string;
  occupation?: string;
  gps_address?: string;
  address_city?: string;
  address_region?: string;
  address_country?: string;
}

export interface Customer {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  phone: string;
  occupation?: string;
  address_city?: string;
  address_region?: string;
  address_country?: string;
  gps_address?: string;
  ghana_card_id?: string;
  status: string;
  status_display?: string;
  loyalty_tier?: string;
  total_bookings: number;
  total_spent: Money;
  last_booking?: string | null;
  created_at: string;
  guarantor?: Guarantor | null;
}

export type BookingStatus = "reserved" | "rented" | "extended_booking" | "completed" | "cancelled";

export interface Booking {
  id: string;
  car: string | Car;
  car_details?: Car;
  customer: Customer;
  guarantor?: Guarantor | null;
  driver?: string | null;
  start_date: string;
  end_date: string;
  duration_days: number;
  daily_rate: Money;
  discount?: Money;
  total_amount: Money;
  amount_paid?: Money | null;
  status: BookingStatus;
  status_display?: string;
  payment_status: string;
  payment_status_display?: string;
  payment_method: string;
  payment_method_display?: string;
  pickup_location?: string;
  dropoff_location?: string;
  special_requests?: string;
  is_self_drive: boolean;
  driver_license_id?: string;
  driver_license_class?: string;
  driver_license_issue_date?: string | null;
  driver_license_expiry_date?: string | null;
  penalty_amount?: Money | null;
  refund_amount?: Money | null;
  /** Rental total plus any late charge. */
  amount_due?: Money;
  balance_due?: Money;
  actual_return_time?: string | null;
  return_mileage?: number | null;
  payments?: BookingPaymentRow[];
  inspections?: Inspection[];
  cancellation_reason?: string;
  mobile_money_provider?: string;
  mobile_money_number?: string;
  pay_in_slip_bank?: string;
  pay_in_slip_number?: string;
  created_at: string;
}

export interface BookingPaymentRow {
  id: string;
  kind: "payment" | "refund";
  amount: number;
  method: string;
  method_display: string;
  reference?: string;
  note?: string;
  received_at: string;
}

export interface Staff {
  id: string;
  employee_id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  role_display?: string;
  department?: string;
  employment_type: string;
  employment_type_display?: string;
  shift: string;
  shift_display?: string;
  salary: Money;
  bank_name?: string;
  account_number?: string;
  account_name?: string;
  status: string;
  status_display?: string;
  hire_date: string;
  driver_license_id?: string;
  driver_license_class?: string;
  completed_bookings?: number;
}

export interface SalaryPayment {
  id: string;
  staff: string;
  staff_name?: string;
  staff_role?: string;
  month: string;
  basic_salary: Money;
  overtime?: Money | null;
  bonuses?: Money | null;
  deductions?: Money | null;
  net_salary: Money;
  is_paid: boolean;
  payment_date?: string | null;
  payment_method?: string;
  created_at: string;
}

export interface MaintenanceRecord {
  id: string;
  car: string;
  type: string;
  type_display?: string;
  title: string;
  description?: string;
  start_date: string;
  estimated_end_date: string;
  actual_end_date?: string | null;
  cost: Money;
  garage?: string;
  status: string;
  status_display?: string;
}

export interface InsurancePolicy {
  id: string;
  provider: string;
  policyNumber: string;
  coverageType: string;
  startDate: string;
  endDate: string;
  premium: Money;
  status: string;
  vehicleId: string;
  is_current?: boolean;
}

export interface SessionUser {
  id: string;
  full_name: string;
  first_name?: string | null;
  last_name?: string | null;
  email: string;
  role: string;
  staff?: { id: string; employee_id: string; role: string; role_display: string } | null;
  apps: string[];
}

export const num = (v: unknown) => Number(v) || 0;
export const carOf = (b: Booking): Car | undefined => b.car_details ?? (typeof b.car === "object" ? b.car : undefined);
