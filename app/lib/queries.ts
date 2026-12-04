"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

/** Shared React Query hooks. Offline, the API client serves the last saved copy. */
export const keys = {
  cars: ["cars"] as const,
  car: (id: string) => ["cars", id] as const,
  bookings: ["bookings"] as const,
  booking: (id: string) => ["bookings", id] as const,
  customers: ["customers"] as const,
  customer: (id: string) => ["customers", id] as const,
  customerBookings: (id: string) => ["customers", id, "bookings"] as const,
  staff: ["staff"] as const,
  maintenance: ["maintenance"] as const,
  insurance: ["insurance"] as const,
  expiring: ["insurance", "expiring"] as const,
  alerts: ["cars", "alerts"] as const,
  incidents: ["incidents"] as const,
};

export const useCars = () => useQuery({ queryKey: keys.cars, queryFn: api.cars });
export const useCar = (id: string) => useQuery({ queryKey: keys.car(id), queryFn: () => api.car(id), enabled: !!id });
export const useBookings = () => useQuery({ queryKey: keys.bookings, queryFn: api.bookings });
export const useBooking = (id: string | null) =>
  useQuery({ queryKey: keys.booking(id ?? ""), queryFn: () => api.booking(id!), enabled: !!id });
export const useCustomers = () => useQuery({ queryKey: keys.customers, queryFn: api.customers });
export const useCustomer = (id: string | null) =>
  useQuery({ queryKey: keys.customer(id ?? ""), queryFn: () => api.customer(id!), enabled: !!id });
export const useCustomerBookings = (id: string | null) =>
  useQuery({ queryKey: keys.customerBookings(id ?? ""), queryFn: () => api.customerBookings(id!), enabled: !!id });
export const useStaff = () => useQuery({ queryKey: keys.staff, queryFn: api.staff });
export const useMaintenance = () => useQuery({ queryKey: keys.maintenance, queryFn: api.maintenance });
export const useInsurance = () => useQuery({ queryKey: keys.insurance, queryFn: () => api.insurance() });
export const useExpiringInsurance = () => useQuery({ queryKey: keys.expiring, queryFn: () => api.expiringInsurance(30) });
export const useFleetAlerts = () => useQuery({ queryKey: keys.alerts, queryFn: api.fleetAlerts });
export const useIncidents = () => useQuery({ queryKey: keys.incidents, queryFn: () => api.incidents(true) });
