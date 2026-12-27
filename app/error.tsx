"use client";
import { useReportedError, type PageLoadError } from "@/hooks/useReportedError";

export default function PageError({
  error,
  reset,
}: {
  error: PageLoadError;
  reset: () => void;
}) {
  useReportedError(error);
  return (
    <>
      <h1>Something went wrong</h1>
      <p role="alert">
        This page couldn't be shown. Your saved trips are safe.
      </p>
      <button onClick={reset}>Try again</button>
    </>
  );
}
