import type { Metadata } from "next";
import { StatusPage } from "@/components/shell/StatusPage";

export const metadata: Metadata = { title: "Page not found · TripSplit" };

/** Shown for any URL that does not match a page. */
export default function NotFound() {
  return (
    <StatusPage title="Page not found">
      This page does not exist. If someone sent you an invite, check the link or ask them for the code.
    </StatusPage>
  );
}
