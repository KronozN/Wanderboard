import Planner from "@/components/Planner";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Planner id={(await params).id} />;
}
