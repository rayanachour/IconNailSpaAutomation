-- CreateTable
CREATE TABLE "BookingRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "customerName" TEXT NOT NULL,
    "callbackPhone" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "preferredTime" TEXT NOT NULL,
    "technician" TEXT NOT NULL DEFAULT 'Any',
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'needs_callback',
    "source" TEXT NOT NULL,
    "callId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handledAt" DATETIME
);

-- CreateIndex
CREATE UNIQUE INDEX "BookingRequest_callId_key" ON "BookingRequest"("callId");

-- CreateIndex
CREATE INDEX "BookingRequest_createdAt_idx" ON "BookingRequest"("createdAt" DESC);
