import SignIn from "@/components/account/SignIn";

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
