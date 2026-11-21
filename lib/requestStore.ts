import {
  type BookingRequest,
  type RequestStatus,
  createDemoRequest,
  parseRequests,
} from "./requests";

const STORAGE_KEY = "icon-nails:booking-requests:v1";

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedRequests: BookingRequest[] = [];

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function write(requests: BookingRequest[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(requests));
  } catch {
    // Storage can be unavailable (e.g. Safari private mode); the UI still updates via the cache below.
    cachedRaw = JSON.stringify(requests);
    cachedRequests = requests;
  }
  listeners.forEach((listener) => listener());
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function getSnapshot(): BookingRequest[] {
  const raw = readRaw() ?? cachedRaw;
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedRequests = parseRequests(raw);
  }
  return cachedRequests;
}

export function getServerSnapshot(): null {
  return null;
}

export function addDemoRequest(): void {
  write([createDemoRequest(), ...getSnapshot()]);
}

export function setRequestStatus(id: string, status: RequestStatus): void {
  write(
    getSnapshot().map((request) =>
      request.id === id
        ? {
            ...request,
            status,
            handledAt: status === "handled" ? new Date().toISOString() : null,
          }
        : request,
    ),
  );
}

export function clearRequests(): void {
  write([]);
}
