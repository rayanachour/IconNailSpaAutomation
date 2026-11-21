export type RequestStatus = "needs_callback" | "handled";

export const STATUS_LABELS: Record<RequestStatus, string> = {
  needs_callback: "Needs callback",
  handled: "Handled",
};

export interface BookingRequest {
  id: string;
  isDemo: boolean;
  customerName: string;
  callbackPhone: string;
  service: string;
  preferredTime: string;
  technician: string;
  status: RequestStatus;
  receivedAt: string;
  handledAt: string | null;
}

function makeId(): string {
  // crypto.randomUUID is unavailable over plain http on a LAN IP (e.g. testing on an iPad).
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createDemoRequest(now: Date = new Date()): BookingRequest {
  return {
    id: makeId(),
    isDemo: true,
    customerName: "Jasmine",
    callbackPhone: "(614) 555-0142",
    service: "Gel manicure with old gel removal",
    preferredTime: "Friday at 3:00 p.m. Eastern",
    technician: "Any",
    status: "needs_callback",
    receivedAt: now.toISOString(),
    handledAt: null,
  };
}

export function telHref(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const withCountry = digits.length === 10 ? `1${digits}` : digits;
  return `tel:+${withCountry}`;
}

export function sortNewestFirst(requests: BookingRequest[]): BookingRequest[] {
  return [...requests].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}

function isBookingRequest(value: unknown): value is BookingRequest {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    typeof r.isDemo === "boolean" &&
    typeof r.customerName === "string" &&
    typeof r.callbackPhone === "string" &&
    typeof r.service === "string" &&
    typeof r.preferredTime === "string" &&
    typeof r.technician === "string" &&
    (r.status === "needs_callback" || r.status === "handled") &&
    typeof r.receivedAt === "string" &&
    (r.handledAt === null || typeof r.handledAt === "string")
  );
}

export function parseRequests(raw: string | null): BookingRequest[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    return Array.isArray(data) ? data.filter(isBookingRequest) : [];
  } catch {
    return [];
  }
}
