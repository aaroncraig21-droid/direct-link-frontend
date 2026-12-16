"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Brand } from "@/components/nav/Brand";
import { backendPageUrl } from "@/lib/api";

export function MainNav() {
    const pathname = usePathname();
    if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) return null;

    return (
        <header className="dls-header">
            <div className="dls-frame flex min-h-16 items-center justify-between gap-2 py-2 sm:gap-4">
                <Brand />
                <nav aria-label="Public navigation" className="flex items-center gap-1.5 sm:gap-4">
                    <a href={backendPageUrl("/find-your-officials")} className="dls-nav-link hidden sm:inline-flex">
                        Find Your Officials
                    </a>
                    <Link href="/about" className="dls-nav-link hidden md:inline-flex">About</Link>
                    <Link href="/contact" className="dls-nav-link hidden md:inline-flex">Contact</Link>
                    <Link href="/login" className="dls-nav-link inline-flex">Sign in</Link>
                </nav>
            </div>
        </header>
    );
}
