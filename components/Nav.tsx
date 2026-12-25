"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
const LINKS = [["/", "Discover"], ["/trips", "My trips"], ["/saved", "Saved places"]];
export default function Nav() {
  const path = usePathname();
  return (
    <header className="nav">
      <Link href="/" className="brand">Wanderboard</Link>
      <nav aria-label="Main">{LINKS.map(([href, label]) => {
        const on = href === "/" ? path === "/" : path.startsWith(href);
        return <Link key={href} href={href} aria-current={on ? "page" : undefined}>{label}</Link>;
      })}</nav>
    </header>
  );
}
