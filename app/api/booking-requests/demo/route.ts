import { prisma } from "@/lib/prisma";

export async function DELETE() {
  try {
    const { count } = await prisma.bookingRequest.deleteMany({
      where: { source: "demo" },
    });

    return Response.json({ deletedCount: count });
  } catch (error) {
    console.error("Failed to delete demo booking requests:", error);
    return Response.json(
      { error: "Failed to reset demo booking requests." },
      { status: 500 },
    );
  }
}
