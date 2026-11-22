import { prisma } from "@/lib/prisma";
import {
  type RequestStatus,
  serializeBookingRequest,
  validatePatchInput,
} from "@/lib/requests";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const trimmedId = id.trim();
  if (!trimmedId) {
    return Response.json(
      { error: "Booking request id is required." },
      { status: 400 },
    );
  }

  let rawText = "";
  try {
    rawText = await request.text();
  } catch {
    return Response.json(
      { error: "Failed to read request body." },
      { status: 400 },
    );
  }

  const parsed = validatePatchInput(rawText);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const existing = await prisma.bookingRequest.findUnique({
      where: { id: trimmedId },
    });

    if (!existing) {
      return Response.json(
        { error: "Booking request not found." },
        { status: 404 },
      );
    }

    const nextStatus: RequestStatus =
      parsed.value.status ??
      (existing.status === "handled" ? "needs_callback" : "handled");

    const nextHandledAt =
      nextStatus === "handled"
        ? existing.status === "handled" && existing.handledAt
          ? existing.handledAt
          : new Date()
        : null;

    const updated = await prisma.bookingRequest.update({
      where: { id: trimmedId },
      data: {
        status: nextStatus,
        handledAt: nextHandledAt,
      },
    });

    return Response.json({ request: serializeBookingRequest(updated) });
  } catch (error) {
    console.error("Failed to update booking request:", error);
    return Response.json(
      { error: "Failed to update booking request." },
      { status: 500 },
    );
  }
}
