import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import { MainNav } from "@/components/nav/MainNav";

export const metadata: Metadata = {
    title: "Direct Link Systems",
    description: "Find your officials, follow bills, and see how your representatives vote.",
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en">
            <body className="dls-site">
                <a className="dls-skip" href="#main-content">Skip to content</a>
                <MainNav />
                <main id="main-content">{children}</main>
                <footer className="dls-footer">
                    <div className="dls-frame flex flex-wrap gap-x-5 gap-y-1">
                        <span>Direct Link Systems · Independent civic platform</span>
                        <Link className="dls-link" href="/about">About</Link>
                        <Link className="dls-link" href="/contact">Contact</Link>
                    </div>
                </footer>
            </body>
        </html>
    );
}
