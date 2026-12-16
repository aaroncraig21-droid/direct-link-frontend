import Link from "next/link";

import { backendPageUrl } from "@/lib/api";

export default function Home() {
    return (
        <>
            <section className="dls-hero">
                <div className="dls-frame dls-hero-grid">
                    <div>
                        <h1>Know who represents <em>you.</em></h1>
                        <p className="dls-hero-copy">
                            See what’s coming up for a vote, tell your representatives where you stand,
                            and compare their votes with your views.
                        </p>
                    </div>
                    <section className="dls-card dls-lookup-card" aria-labelledby="lookup-title">
                        <p className="dls-eyebrow">No account needed</p>
                        <h2 id="lookup-title">Find Your Officials</h2>
                        <p>Use your street address to find the officials who represent you.</p>
                        <a className="dls-button mt-5" href={backendPageUrl("/find-your-officials")}>
                            Find Your Officials <span aria-hidden="true">→</span>
                        </a>
                    </section>
                </div>
            </section>

            <section className="dls-frame py-7 sm:py-9" aria-labelledby="paths-title">
                <h2 id="paths-title" className="mb-3">Choose your path</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                    <article className="dls-card">
                        <h3>For constituents</h3>
                        <p className="dls-muted mt-1 text-sm">
                            Follow bills, share your position, and see how your representatives vote.
                        </p>
                        <Link href="/signup" className="dls-link mt-2 inline-flex min-h-11 items-center">
                            Create an account <span aria-hidden="true">&nbsp;→</span>
                        </Link>
                    </article>
                    <article className="dls-card">
                        <h3>For representatives</h3>
                        <p className="dls-muted mt-1 text-sm">
                            Review constituent feedback and explain where you stand on a bill.
                        </p>
                        <div className="mt-2 flex flex-wrap gap-x-5">
                            <Link href="/representative/login" className="dls-link inline-flex min-h-11 items-center">
                                Representative sign-in
                            </Link>
                            <a href={backendPageUrl("/rep-signup")} className="dls-link inline-flex min-h-11 items-center">
                                Request access
                            </a>
                        </div>
                    </article>
                </div>
            </section>
        </>
    );
}
