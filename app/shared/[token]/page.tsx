import type { Metadata } from "next";
import SharedTripView from "@/components/shared/SharedTripView";

/** Keeps the link out of search engines, and out of what other sites are told about visitors. */
export const metadata: Metadata = {
  title: "A shared trip on Wanderboard",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function SharedTripPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <SharedTripView key={token} token={token} />;
}
