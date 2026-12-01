"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "cn";

const links = [
  { href: "/", label: "賽事日", active: (path: string) => path === "/" || path.startsWith("/m/") },
  { href: "/search", label: "搜尋", active: (path: string) => path.startsWith("/search") },
  { href: "/import", label: "匯入", active: (path: string) => path.startsWith("/import") },
];

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-20 border-b bg-card/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="min-w-0">
          <span className="font-heading text-2xl leading-none tracking-wide">賽事簿</span>
          <span className="mt-1 block truncate text-xs text-muted-foreground">香港本地賽果 · 每場每匹馬</span>
        </Link>
        <nav className="flex items-center gap-1">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(buttonVariants({ variant: link.active(pathname) ? "default" : "ghost", size: "sm" }))}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
