"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AccountMenu from "./account/AccountMenu";

const LINKS = [
  { href: "/", label: "Discover" },
  { href: "/plan", label: "Plan for me" },
  { href: "/trips", label: "My trips" },
  { href: "/saved", label: "Saved places" },
];

export default function Nav() {
  const path = usePathname();
  const isCurrent = (href: string) =>
    href === "/" ? path === "/" : path.startsWith(href);
  return (
    <header className="nav">
      <Link href="/" className="brand">
        Wanderboard
      </Link>
      <nav aria-label="Main">
        {LINKS.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={isCurrent(href) ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <AccountMenu />
    </header>
  );
}
