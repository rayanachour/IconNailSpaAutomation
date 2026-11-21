"use client";

import { useSyncExternalStore } from "react";
import {
  type BookingRequest,
  STATUS_LABELS,
  sortNewestFirst,
  telHref,
} from "@/lib/requests";
import {
  addDemoRequest,
  clearRequests,
  getServerSnapshot,
  getSnapshot,
  setRequestStatus,
  subscribe,
} from "@/lib/requestStore";

const timeFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  hour: "numeric",
  minute: "2-digit",
});

function formatEastern(iso: string): string {
  return `${timeFormat.format(new Date(iso))} ET`;
}

export default function BookingInbox() {
  const requests = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const loaded = requests !== null;
  const sorted = loaded ? sortNewestFirst(requests) : [];
  const needsCallback = sorted.filter((r) => r.status === "needs_callback").length;

  function handleReset() {
    if (window.confirm("Clear all demo requests from this device?")) clearRequests();
  }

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
          onClick={addDemoRequest}
          disabled={!loaded}
        >
          Simulate missed call
        </button>
        <p className="note">
          Demo only. This simulates a request taken by the AI during a missed call. Nothing here
          books an appointment. Check the appointment book, then call the customer back.
        </p>
      </section>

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
              <RequestCard request={request} />
            </li>
          ))}
        </ol>
      )}

      {loaded && sorted.length > 0 && (
        <footer className="footer">
          <button type="button" className="button button-quiet" onClick={handleReset}>
            Reset demo data
          </button>
        </footer>
      )}
    </main>
  );
}

function RequestCard({ request }: { request: BookingRequest }) {
  const handled = request.status === "handled";

  return (
    <article className={`card ${handled ? "card-handled" : ""}`}>
      <div className="card-top">
        <span className={`status status-${request.status}`}>{STATUS_LABELS[request.status]}</span>
        {request.isDemo && <span className="demo-badge">Demo request</span>}
        <span className="received">Received {formatEastern(request.receivedAt)}</span>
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
      </dl>

      <div className="actions">
        <a className="button button-call" href={telHref(request.callbackPhone)}>
          Call {request.callbackPhone}
        </a>
        {handled ? (
          <button
            type="button"
            className="button button-secondary"
            onClick={() => setRequestStatus(request.id, "needs_callback")}
          >
            Undo: needs callback
          </button>
        ) : (
          <button
            type="button"
            className="button button-secondary"
            onClick={() => setRequestStatus(request.id, "handled")}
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
