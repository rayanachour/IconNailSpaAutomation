"use client";

import { useEffect, useRef, useState } from "react";
import {
  type BookingRequest,
  DEMO_REQUEST_PAYLOAD,
  type RequestStatus,
  SOURCE_LABELS,
  STATUS_LABELS,
  sortNewestFirst,
  telHref,
} from "@/lib/requests";

const POLL_INTERVAL_MS = 5_000;

const timeFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  hour: "numeric",
  minute: "2-digit",
});

function formatEastern(iso: string): string {
  return `${timeFormat.format(new Date(iso))} ET`;
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof (data as { error: unknown }).error === "string"
    ) {
      return (data as { error: string }).error;
    }
  } catch {
    // Ignore non-JSON error bodies and use fallback message.
  }
  return fallback;
}

export default function BookingInbox() {
  const [requests, setRequests] = useState<BookingRequest[] | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const mutationVersionRef = useRef(0);
  const pollInFlightRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    async function syncRequests() {
      if (pollInFlightRef.current) return;
      pollInFlightRef.current = true;
      const versionAtStart = mutationVersionRef.current;

      try {
        const response = await fetch("/api/booking-requests", {
          method: "GET",
          cache: "no-store",
        });

        if (!response.ok) {
          const message = await readErrorMessage(
            response,
            "Could not load booking requests. Will retry automatically.",
          );
          if (!cancelled) {
            setErrorMessage(message);
          }
          return;
        }

        const data = (await response.json()) as { requests: BookingRequest[] };
        if (!cancelled && mutationVersionRef.current === versionAtStart) {
          setRequests(data.requests);
          setErrorMessage(null);
        }
      } catch {
        if (!cancelled) {
          setErrorMessage("Network error while syncing booking requests. Check Wi-Fi connection.");
        }
      } finally {
        pollInFlightRef.current = false;
      }
    }

    function startPolling() {
      if (intervalId !== null) return;
      intervalId = setInterval(() => {
        if (document.visibilityState === "visible") {
          void syncRequests();
        }
      }, POLL_INTERVAL_MS);
    }

    function stopPolling() {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        void syncRequests();
        startPolling();
      } else {
        stopPolling();
      }
    }

    void syncRequests();
    if (document.visibilityState === "visible") {
      startPolling();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      cancelled = true;
      stopPolling();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  async function handleSimulateMissedCall() {
    mutationVersionRef.current += 1;
    setBusyAction("create");
    try {
      const response = await fetch("/api/booking-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(DEMO_REQUEST_PAYLOAD),
      });

      if (!response.ok) {
        const message = await readErrorMessage(
          response,
          "Could not create simulated missed-call request.",
        );
        setErrorMessage(message);
        return;
      }

      const data = (await response.json()) as { request: BookingRequest };
      setRequests((prev) => {
        const existing = prev ?? [];
        const withoutSameId = existing.filter((item) => item.id !== data.request.id);
        return [data.request, ...withoutSameId];
      });
      setErrorMessage(null);
    } catch {
      setErrorMessage("Network error: could not simulate missed call.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSetStatus(id: string, status: RequestStatus) {
    mutationVersionRef.current += 1;
    setBusyAction(id);
    try {
      const response = await fetch(`/api/booking-requests/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      if (!response.ok) {
        const message = await readErrorMessage(
          response,
          "Could not update booking request status.",
        );
        setErrorMessage(message);
        return;
      }

      const data = (await response.json()) as { request: BookingRequest };
      setRequests((prev) =>
        (prev ?? []).map((item) => (item.id === data.request.id ? data.request : item)),
      );
      setErrorMessage(null);
    } catch {
      setErrorMessage("Network error: could not update request status.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleResetDemo() {
    if (!window.confirm("Clear all demo requests? Phone AI requests will be kept.")) {
      return;
    }

    mutationVersionRef.current += 1;
    setBusyAction("reset");
    try {
      const response = await fetch("/api/booking-requests/demo", {
        method: "DELETE",
      });

      if (!response.ok) {
        const message = await readErrorMessage(response, "Could not reset demo requests.");
        setErrorMessage(message);
        return;
      }

      setRequests((prev) => (prev ?? []).filter((item) => item.source !== "demo"));
      setErrorMessage(null);
    } catch {
      setErrorMessage("Network error: could not reset demo requests.");
    } finally {
      setBusyAction(null);
    }
  }

  const loaded = requests !== null;
  const sorted = loaded ? sortNewestFirst(requests) : [];
  const needsCallback = sorted.filter((r) => r.status === "needs_callback").length;
  const hasDemoRequests = sorted.some((r) => r.source === "demo");

  return (
    <main className="page">
      <header className="header">
        <div>
          <p className="eyebrow">Icon Nails &amp; Spa · Pickerington, Ohio</p>
          <h1>Booking Requests</h1>
        </div>
        {loaded && (
          <p className="summary" role="status">
            {needsCallback === 0
              ? "No callbacks waiting"
              : `${needsCallback} need${needsCallback === 1 ? "s" : ""} callback`}
          </p>
        )}
      </header>

      <section className="toolbar">
        <button
          type="button"
          className="button button-primary"
          onClick={handleSimulateMissedCall}
          disabled={!loaded || busyAction === "create"}
        >
          Simulate missed call
        </button>
        <p className="note">
          Demo button simulates a request taken by the AI during a missed call. Nothing here books
          an appointment. Check the appointment book, then call the customer back.
        </p>
      </section>

      {errorMessage && (
        <div className="error-banner" role="alert">
          <p className="error-text">{errorMessage}</p>
          <button
            type="button"
            className="button button-quiet"
            onClick={() => setErrorMessage(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {!loaded ? (
        <p className="empty">Loading requests…</p>
      ) : sorted.length === 0 ? (
        <div className="empty">
          <p className="empty-title">Inbox is empty</p>
          <p>Missed-call booking requests will show up here, newest first.</p>
        </div>
      ) : (
        <ol className="list" aria-label="Booking requests, newest first">
          {sorted.map((request) => (
            <li key={request.id}>
              <RequestCard
                request={request}
                busy={busyAction === request.id}
                onSetStatus={handleSetStatus}
              />
            </li>
          ))}
        </ol>
      )}

      {loaded && hasDemoRequests && (
        <footer className="footer">
          <button
            type="button"
            className="button button-quiet"
            onClick={handleResetDemo}
            disabled={busyAction === "reset"}
          >
            Reset demo data
          </button>
        </footer>
      )}
    </main>
  );
}

function RequestCard({
  request,
  busy,
  onSetStatus,
}: {
  request: BookingRequest;
  busy: boolean;
  onSetStatus: (id: string, status: RequestStatus) => void;
}) {
  const handled = request.status === "handled";

  return (
    <article className={`card ${handled ? "card-handled" : ""}`}>
      <div className="card-top">
        <span className={`status status-${request.status}`}>{STATUS_LABELS[request.status]}</span>
        <span className={`source-badge source-${request.source}`}>
          {SOURCE_LABELS[request.source]}
        </span>
        <span className="received">Received {formatEastern(request.createdAt)}</span>
      </div>

      <h2 className="customer">{request.customerName}</h2>

      <dl className="details">
        <div>
          <dt>Service</dt>
          <dd>{request.service}</dd>
        </div>
        <div>
          <dt>Preferred time</dt>
          <dd>{request.preferredTime}</dd>
        </div>
        <div>
          <dt>Technician</dt>
          <dd>{request.technician}</dd>
        </div>
        <div>
          <dt>Callback</dt>
          <dd>{request.callbackPhone}</dd>
        </div>
        {request.notes && (
          <div className="details-notes">
            <dt>Notes</dt>
            <dd>{request.notes}</dd>
          </div>
        )}
      </dl>

      <div className="actions">
        <a className="button button-call" href={telHref(request.callbackPhone)}>
          Call {request.callbackPhone}
        </a>
        {handled ? (
          <button
            type="button"
            className="button button-secondary"
            disabled={busy}
            onClick={() => onSetStatus(request.id, "needs_callback")}
          >
            Undo: needs callback
          </button>
        ) : (
          <button
            type="button"
            className="button button-secondary"
            disabled={busy}
            onClick={() => onSetStatus(request.id, "handled")}
          >
            Mark handled
          </button>
        )}
      </div>

      {handled && request.handledAt && (
        <p className="handled-note">
          Staff followed up {formatEastern(request.handledAt)}. Appointment status is in the
          appointment book.
        </p>
      )}
    </article>
  );
}
