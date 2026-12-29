import type { Metadata } from "next";
import type { ReactNode } from "react";

// The page itself runs in the browser, where it can't set its title.
export const metadata: Metadata = { title: "My trips" };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
