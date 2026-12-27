import Planner from "@/components/planner/Planner";

export default async function TripPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <Planner key={id} id={id} />;
}
