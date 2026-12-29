import type { Metadata } from "next";
import Planner from "@/components/planner/Planner";

export const metadata: Metadata = { title: "Your trip | Wanderboard" };

export default async function TripPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <Planner key={id} id={id} />;
}
