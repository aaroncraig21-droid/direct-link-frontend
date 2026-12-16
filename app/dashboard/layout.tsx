"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { DashboardRole } from "@/lib/dashboard-role";
import { Sidebar } from "@/components/nav/Sidebar";
import { apiGet, clearAuthTokens } from "@/lib/api";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const [role, setRole] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        apiGet<{ role: string }>("/me")
            .then((user) => { if (active) setRole(user.role); })
            .catch(() => {
                clearAuthTokens();
                if (active) router.replace("/login");
            });
        return () => { active = false; };
    }, [router]);

    if (!role) {
        return <div className="flex min-h-[50vh] items-center justify-center text-sm text-gray-600" role="status">Checking your session…</div>;
    }

    return (
        <div className="dls-dashboard min-h-[80vh] md:flex">
            <Sidebar role={role} />
            <div className="min-w-0 flex-1 p-4 sm:p-6 md:p-8"><DashboardRole.Provider value={role}>{children}</DashboardRole.Provider></div>
        </div>
    );
}
