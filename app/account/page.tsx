import type { Metadata } from "next";
import AccountDetails from "@/components/account/AccountDetails";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string }>;
}) {
  const { deleted } = await searchParams;
  return (
    <>
      <h1>Your account</h1>
      <AccountDetails deleted={deleted !== undefined} />
    </>
  );
}
