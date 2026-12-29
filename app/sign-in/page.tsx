import type { Metadata } from "next";
import SignIn from "@/components/account/SignIn";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ failed?: string }>;
}) {
  const { failed } = await searchParams;
  return (
    <>
      <h1>Sign in</h1>
      <SignIn failed={failed !== undefined} />
    </>
  );
}
