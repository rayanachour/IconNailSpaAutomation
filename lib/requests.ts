import type { BookingRequest as PrismaBookingRequest } from "@prisma/client";

export type RequestStatus = "needs_callback" | "handled";
export type RequestSource = "demo" | "phone_ai";

export const STATUS_LABELS: Record<RequestStatus, string> = {
  needs_callback: "Needs callback",
  handled: "Handled",
};

export const SOURCE_LABELS: Record<RequestSource, string> = {
  demo: "Demo",
  phone_ai: "Phone AI",
};

export interface BookingRequest {
  id: string;
  customerName: string;
  callbackPhone: string;
  service: string;
  preferredTime: string;
  technician: string;
  notes: string | null;
  status: RequestStatus;
  source: RequestSource;
  callId: string | null;
  createdAt: string;
  handledAt: string | null;
}

export interface CreateBookingRequestInput {
  customerName: string;
  callbackPhone: string;
  service: string;
  preferredTime: string;
  technician: string;
  notes: string | null;
  source: RequestSource;
  callId: string | null;
}

export const DEMO_REQUEST_PAYLOAD = {
  customerName: "Jasmine",
  callbackPhone: "(614) 555-0142",
  service: "Gel manicure with old gel removal",
  preferredTime: "Friday at 3:00 p.m. Eastern",
  technician: "Any",
  source: "demo" as const,
};

export function serializeBookingRequest(row: PrismaBookingRequest): BookingRequest {
  return {
    id: row.id,
    customerName: row.customerName,
    callbackPhone: row.callbackPhone,
    service: row.service,
    preferredTime: row.preferredTime,
    technician: row.technician,
    notes: row.notes,
    status: row.status,
    source: row.source,
    callId: row.callId,
    createdAt: row.createdAt.toISOString(),
    handledAt: row.handledAt ? row.handledAt.toISOString() : null,
  };
}

export function telHref(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const withCountry = digits.length === 10 ? `1${digits}` : digits;
  return `tel:+${withCountry}`;
}

export function sortNewestFirst(requests: BookingRequest[]): BookingRequest[] {
  return [...requests].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
  );
}

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRequiredString(
  obj: Record<string, unknown>,
  field: string,
  maxLength: number,
): ValidationResult<string> {
  const raw = obj[field];
  if (typeof raw !== "string") {
    return { ok: false, error: `${field} is required and must be a string.` };
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: `${field} cannot be empty.` };
  }
  if (trimmed.length > maxLength) {
    return { ok: false, error: `${field} must be at most ${maxLength} characters.` };
  }
  return { ok: true, value: trimmed };
}

function readOptionalString(
  obj: Record<string, unknown>,
  field: string,
  maxLength: number,
): ValidationResult<string | null> {
  const raw = obj[field];
  if (raw === undefined || raw === null) {
    return { ok: true, value: null };
  }
  if (typeof raw !== "string") {
    return { ok: false, error: `${field} must be a string when provided.` };
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: true, value: null };
  }
  if (trimmed.length > maxLength) {
    return { ok: false, error: `${field} must be at most ${maxLength} characters.` };
  }
  return { ok: true, value: trimmed };
}

export function extractSource(body: unknown): ValidationResult<RequestSource> {
  if (!isPlainObject(body)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }
  if (body.source !== "demo" && body.source !== "phone_ai") {
    return { ok: false, error: 'source must be "demo" or "phone_ai".' };
  }
  return { ok: true, value: body.source };
}

export function validateCreateInput(body: unknown): ValidationResult<CreateBookingRequestInput> {
  if (!isPlainObject(body)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const source = extractSource(body);
  if (!source.ok) return source;

  if (body.status !== undefined && body.status !== "needs_callback") {
    return { ok: false, error: 'New requests must have status "needs_callback".' };
  }

  const customerName = readRequiredString(body, "customerName", 120);
  if (!customerName.ok) return customerName;

  const callbackPhone = readRequiredString(body, "callbackPhone", 40);
  if (!callbackPhone.ok) return callbackPhone;
  const digitCount = callbackPhone.value.replace(/\D/g, "").length;
  if (digitCount < 7 || digitCount > 15) {
    return { ok: false, error: "callbackPhone must contain between 7 and 15 digits." };
  }

  const service = readRequiredString(body, "service", 200);
  if (!service.ok) return service;

  const preferredTime = readRequiredString(body, "preferredTime", 200);
  if (!preferredTime.ok) return preferredTime;

  const technician = readOptionalString(body, "technician", 120);
  if (!technician.ok) return technician;

  const notes = readOptionalString(body, "notes", 1000);
  if (!notes.ok) return notes;

  const callId = readOptionalString(body, "callId", 200);
  if (!callId.ok) return callId;

  return {
    ok: true,
    value: {
      customerName: customerName.value,
      callbackPhone: callbackPhone.value,
      service: service.value,
      preferredTime: preferredTime.value,
      technician: technician.value ?? "Any",
      notes: notes.value,
      source: source.value,
      callId: callId.value,
    },
  };
}

export function validatePatchInput(
  rawText: string,
): ValidationResult<{ status?: RequestStatus }> {
  if (rawText.trim().length === 0) {
    return { ok: true, value: {} };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "Request body must be valid JSON." };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  if (parsed.status === undefined) {
    return { ok: true, value: {} };
  }

  if (parsed.status !== "needs_callback" && parsed.status !== "handled") {
    return { ok: false, error: 'status must be "needs_callback" or "handled".' };
  }

  return { ok: true, value: { status: parsed.status } };
}
