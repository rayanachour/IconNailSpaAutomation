import { createHash, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  extractSource,
  serializeBookingRequest,
  validateCreateInput,
} from "@/lib/requests";

function verifyWebhookSecret(provided: string | null): boolean {
  const expected = process.env.WEBHOOK_SECRET;
  if (!expected || !provided) {
    return false;
  }
  const providedDigest = createHash("sha256").update(provided).digest();
  const expectedDigest = createHash("sha256").update(expected).digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}

export async function GET() {
  await connection();

  try {
    const rows = await prisma.bookingRequest.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    return Response.json(
      { requests: rows.map(serializeBookingRequest) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to fetch booking requests:", error);
    return Response.json(
      { error: "Failed to load booking requests." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const sourceResult = extractSource(body);
  if (!sourceResult.ok) {
    return Response.json({ error: sourceResult.error }, { status: 400 });
  }

  if (sourceResult.value === "phone_ai") {
    const headerSecret = request.headers.get("x-webhook-secret");
    if (!verifyWebhookSecret(headerSecret)) {
      return Response.json(
        { error: "Invalid or missing x-webhook-secret." },
        { status: 401 },
      );
    }
  }

  const validation = validateCreateInput(body);
  if (!validation.ok) {
    return Response.json({ error: validation.error }, { status: 400 });
  }

  const input = validation.value;

  try {
    if (input.callId) {
      const existing = await prisma.bookingRequest.findUnique({
        where: { callId: input.callId },
      });
      if (existing) {
        if (existing.source === "phone_ai" && input.source !== "phone_ai") {
          return Response.json(
            { error: "Invalid or missing x-webhook-secret." },
            { status: 401 },
          );
        }
        return Response.json(
          { request: serializeBookingRequest(existing) },
          { status: 200 },
        );
      }
    }

    try {
      const created = await prisma.bookingRequest.create({
        data: {
          customerName: input.customerName,
          callbackPhone: input.callbackPhone,
          service: input.service,
          preferredTime: input.preferredTime,
          technician: input.technician,
          notes: input.notes,
          status: "needs_callback",
          source: input.source,
          callId: input.callId,
        },
      });

      return Response.json(
        { request: serializeBookingRequest(created) },
        { status: 201 },
      );
    } catch (error) {
      if (
        input.callId &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const existing = await prisma.bookingRequest.findUnique({
          where: { callId: input.callId },
        });
        if (existing) {
          return Response.json(
            { request: serializeBookingRequest(existing) },
            { status: 200 },
          );
        }
      }
      throw error;
    }
  } catch (error) {
    console.error("Failed to create booking request:", error);
    return Response.json(
      { error: "Failed to save booking request." },
      { status: 500 },
    );
  }
}
