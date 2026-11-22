import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { rmSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { after, before, test } from "node:test";

const ROOT = process.cwd();
const TEST_DB_FILES = [
  path.join(ROOT, "prisma", "test.db"),
  path.join(ROOT, "prisma", "test.db-journal"),
  path.join(ROOT, "prisma", "test.db-wal"),
  path.join(ROOT, "prisma", "test.db-shm"),
];
const TEST_DATABASE_URL = "file:./test.db";
const TEST_WEBHOOK_SECRET = "test-webhook-secret-icon-nails";

function cleanupTestDb() {
  for (const file of TEST_DB_FILES) {
    rmSync(file, { force: true });
  }
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : null;
      server.close((err) => {
        if (err || !port) reject(err ?? new Error("Failed to allocate port"));
        else resolve(port);
      });
    });
    server.on("error", reject);
  });
}

async function waitForServer(baseUrl, serverProc, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (serverProc.exitCode !== null) {
      throw new Error(`Next server exited early with code ${serverProc.exitCode}`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/booking-requests`);
      if (res.ok) return;
    } catch {
      // Server still starting up.
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Timed out waiting for Next server to become ready");
}

let baseUrl = "";
let serverProcess = null;

before(async () => {
  cleanupTestDb();

  const env = {
    ...process.env,
    DATABASE_URL: TEST_DATABASE_URL,
    WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
    XDG_CACHE_HOME: path.join(ROOT, ".next", "cache"),
  };

  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    cwd: ROOT,
    env,
    stdio: "pipe",
  });

  const port = await getFreePort();
  baseUrl = `http://127.0.0.1:${port}`;

  const nextBin = path.join(ROOT, "node_modules", ".bin", "next");
  serverProcess = spawn(nextBin, ["start", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: ROOT,
    env,
    stdio: "pipe",
  });

  await waitForServer(baseUrl, serverProcess);
});

after(async () => {
  if (serverProcess && serverProcess.exitCode === null) {
    serverProcess.kill("SIGTERM");
    await new Promise((resolve) => {
      serverProcess.once("exit", resolve);
      setTimeout(() => {
        if (serverProcess.exitCode === null) serverProcess.kill("SIGKILL");
        resolve();
      }, 3_000);
    });
  }
  cleanupTestDb();
});

test("(b) invalid or missing x-webhook-secret returns 401 for phone_ai requests", async () => {
  const payload = {
    source: "phone_ai",
    callId: "call_unauth_1",
    customerName: "Unauthorized Caller",
    callbackPhone: "(614) 555-0100",
    service: "Pedicure",
    preferredTime: "Tomorrow at 2 p.m.",
  };

  const missingHeaderRes = await fetch(`${baseUrl}/api/booking-requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  assert.equal(missingHeaderRes.status, 401);

  const wrongHeaderRes = await fetch(`${baseUrl}/api/booking-requests`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-webhook-secret": "wrong-secret",
    },
    body: JSON.stringify(payload),
  });
  assert.equal(wrongHeaderRes.status, 401);

  const listRes = await fetch(`${baseUrl}/api/booking-requests`);
  assert.equal(listRes.status, 200);
  const listBody = await listRes.json();
  assert.equal(listBody.requests.length, 0);
});

test("(a) duplicate callId webhooks return 200 with existing record and do not duplicate rows", async () => {
  const webhookPayload = {
    source: "phone_ai",
    callId: "call_dup_001",
    customerName: "Maya Patel",
    callbackPhone: "(614) 555-0198",
    service: "Builder gel fill",
    preferredTime: "Saturday at 1:30 p.m. ET",
    notes: "Prefers afternoon callback",
  };

  const firstRes = await fetch(`${baseUrl}/api/booking-requests`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-webhook-secret": TEST_WEBHOOK_SECRET,
    },
    body: JSON.stringify(webhookPayload),
  });
  assert.equal(firstRes.status, 201);
  const firstBody = await firstRes.json();
  assert.equal(firstBody.request.callId, "call_dup_001");
  assert.equal(firstBody.request.status, "needs_callback");
  assert.equal(firstBody.request.technician, "Any");
  assert.equal(firstBody.request.source, "phone_ai");

  const duplicateRes = await fetch(`${baseUrl}/api/booking-requests`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-webhook-secret": TEST_WEBHOOK_SECRET,
    },
    body: JSON.stringify(webhookPayload),
  });
  assert.equal(duplicateRes.status, 200);
  const duplicateBody = await duplicateRes.json();
  assert.equal(duplicateBody.request.id, firstBody.request.id);
  assert.equal(duplicateBody.request.createdAt, firstBody.request.createdAt);

  const concurrentPayload = {
    ...webhookPayload,
    callId: "call_dup_concurrent_002",
    customerName: "Concurrent Caller",
  };
  const concurrentResponses = await Promise.all(
    Array.from({ length: 3 }, () =>
      fetch(`${baseUrl}/api/booking-requests`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-secret": TEST_WEBHOOK_SECRET,
        },
        body: JSON.stringify(concurrentPayload),
      }),
    ),
  );
  const statuses = concurrentResponses.map((r) => r.status).sort();
  assert.deepEqual(statuses, [200, 200, 201]);

  const listRes = await fetch(`${baseUrl}/api/booking-requests`);
  assert.equal(listRes.status, 200);
  const listBody = await listRes.json();
  assert.equal(listBody.requests.length, 2);
  assert.equal(listBody.requests[0].callId, "call_dup_concurrent_002");
  assert.equal(listBody.requests[1].id, firstBody.request.id);
});

test("PATCH toggles status and handledAt while rejecting invalid statuses", async () => {
  const listRes = await fetch(`${baseUrl}/api/booking-requests`);
  const { requests } = await listRes.json();
  const targetId = requests[0].id;

  const markHandledRes = await fetch(`${baseUrl}/api/booking-requests/${targetId}`, {
    method: "PATCH",
  });
  assert.equal(markHandledRes.status, 200);
  const markHandledBody = await markHandledRes.json();
  assert.equal(markHandledBody.request.status, "handled");
  assert.equal(typeof markHandledBody.request.handledAt, "string");

  const undoRes = await fetch(`${baseUrl}/api/booking-requests/${targetId}`, {
    method: "PATCH",
  });
  assert.equal(undoRes.status, 200);
  const undoBody = await undoRes.json();
  assert.equal(undoBody.request.status, "needs_callback");
  assert.equal(undoBody.request.handledAt, null);

  const invalidStatusRes = await fetch(`${baseUrl}/api/booking-requests/${targetId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "invalid_status" }),
  });
  assert.equal(invalidStatusRes.status, 400);
});

test("(c) DELETE /api/booking-requests/demo deletes demo rows and preserves phone_ai rows", async () => {
  for (const name of ["Jasmine Demo 1", "Jasmine Demo 2"]) {
    const demoRes = await fetch(`${baseUrl}/api/booking-requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "demo",
        customerName: name,
        callbackPhone: "(614) 555-0142",
        service: "Gel manicure with old gel removal",
        preferredTime: "Friday at 3:00 p.m. Eastern",
      }),
    });
    assert.equal(demoRes.status, 201);
  }

  const beforeResetRes = await fetch(`${baseUrl}/api/booking-requests`);
  const beforeResetBody = await beforeResetRes.json();
  assert.equal(beforeResetBody.requests.length, 4);

  const deleteRes = await fetch(`${baseUrl}/api/booking-requests/demo`, {
    method: "DELETE",
  });
  assert.equal(deleteRes.status, 200);
  const deleteBody = await deleteRes.json();
  assert.equal(deleteBody.deletedCount, 2);

  const afterResetRes = await fetch(`${baseUrl}/api/booking-requests`);
  const afterResetBody = await afterResetRes.json();
  assert.equal(afterResetBody.requests.length, 2);
  assert.ok(afterResetBody.requests.every((r) => r.source === "phone_ai"));
});
