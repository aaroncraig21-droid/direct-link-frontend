"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { Brand } from "@/components/nav/Brand";
import { apiPost, backendPageUrl, clearAuthTokens } from "@/lib/api";
import { cn } from "@/lib/utils";

const links = [
    { href: "/dashboard", label: "Overview" },
    { href: "/dashboard/bills", label: "Bills" },
    { href: "/dashboard/surveys", label: "Surveys" },
    { href: "/dashboard/notifications", label: "Notifications" },
    { href: "/dashboard/profile", label: "Profile" },
];

export function Sidebar({ role }: { role: string }) {
    const representative = role === "representative";
    const visibleLinks = representative
        ? links.filter(({ href }) => href !== "/dashboard/notifications" && href !== "/dashboard/surveys")
        : links;
    const pathname = usePathname();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const menuButton = useRef<HTMLButtonElement>(null);

    const handleSignOut = async () => {
        try {
            await apiPost("/auth/logout", {});
        } catch {
            // The server session may already have expired.
        } finally {
            clearAuthTokens();
            router.replace(representative ? "/representative/login" : "/login");
        }
    };

    return (
        <aside
            className="dls-sidebar border-b md:flex md:w-60 md:shrink-0 md:flex-col md:border-b-0 md:border-r"
            onKeyDown={(event) => {
                if (event.key === "Escape" && open) {
                    setOpen(false);
                    menuButton.current?.focus();
                }
            }}
        >
            <div className="flex items-center justify-between gap-3 px-4 py-2 md:px-5 md:py-4">
                <Brand />
                <button
                    ref={menuButton}
                    type="button"
                    aria-controls="dashboard-menu"
                    aria-expanded={open}
                    onClick={() => setOpen(!open)}
                    className="dls-button dls-button-outline md:hidden"
                >
                    Menu
                </button>
            </div>

            <div id="dashboard-menu" className={cn("flex-1 flex-col px-3 pb-3 md:flex", open ? "flex" : "hidden")}>
                <nav className="flex-1 space-y-1" aria-label="Dashboard">
                    {visibleLinks.map(({ href, label }) => {
                        const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(href + "/"));
                        return (
                            <Link
                                key={href}
                                href={href}
                                aria-current={pathname === href ? "page" : undefined}
                                onClick={() => {
                                    setOpen(false);
                                    if (open) menuButton.current?.focus();
                                }}
                                className={cn(
                                    "dls-sidebar-link flex min-h-11 items-center rounded-md px-3 py-2 text-sm font-medium",
                                    active && "dls-sidebar-active",
                                )}
                            >
                                {label}
                            </Link>
                        );
                    })}
                    {representative && <a className="dls-sidebar-link flex min-h-11 items-center rounded-md px-3 py-2 text-sm font-medium"
                        href={backendPageUrl("/rep-login")}>Office portal</a>}
                </nav>
                <button
                    type="button"
                    onClick={handleSignOut}
                    className="dls-sidebar-link mt-2 min-h-11 rounded-md px-3 text-left text-sm font-medium"
                >
                    Sign out
                </button>
            </div>
        </aside>
    );
}
