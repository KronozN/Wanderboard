"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import icon from "@/app/icon.svg";
import { useKeptFocus } from "@/hooks/useKeptFocus";
import AccountMenu from "./account/AccountMenu";

const LINKS = [
  { href: "/", label: "Discover" },
  { href: "/plan", label: "Plan for me" },
  { href: "/trips", label: "My trips" },
  { href: "/saved", label: "Saved places" },
];

export default function Nav() {
  const path = usePathname();
  useKeptFocus(); // here because the navigation is on every page
  const isCurrent = (href: string) =>
    href === "/" ? path === "/" : path.startsWith(href);
  return (
    <header className="nav">
      <Link href="/" className="brand">
        <img src={icon.src} alt="" width={28} height={28} />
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
