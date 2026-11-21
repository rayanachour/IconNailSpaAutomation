import type { Metadata } from "next";
import BookingInbox from "@/components/BookingInbox";

export const metadata: Metadata = {
  title: "Icon Nails & Spa | Booking Requests",
};

export default function Page() {
  return <BookingInbox />;
}
