"use client";
import { useLibrary } from "@/components/LibraryProvider";

export default function LibraryError() {
  const { error } = useLibrary();
  if (!error) return null;
  return (
    <p className="banner" role="alert">
      {error}
    </p>
  );
}
