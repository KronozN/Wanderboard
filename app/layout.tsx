import type { Metadata } from "next";
import { Caveat, DM_Sans, DM_Serif_Display } from "next/font/google";
import LibraryError from "@/components/account/LibraryError";
import LibraryProvider from "@/components/LibraryProvider";
import Nav from "@/components/Nav";
import PageStats from "@/components/PageStats";
import "./journal.css";

const display = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  variable: "--display",
});
const body = DM_Sans({ subsets: ["latin"], variable: "--body" });
const hand = Caveat({ subsets: ["latin"], variable: "--hand" });
export const metadata: Metadata = {
  title: { default: "Wanderboard", template: "%s | Wanderboard" },
  description:
    "Discover places, plan your days, and adapt when the weather turns.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${body.variable} ${hand.variable}`}
    >
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <LibraryProvider>
          <Nav />
          <main id="main">
            <LibraryError />
            {children}
          </main>
        </LibraryProvider>
        <PageStats />
      </body>
    </html>
  );
}
