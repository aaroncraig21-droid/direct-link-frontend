import { timingSafeEqual } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
    if (!process.env.DLS_PILOT_MODE || process.env.DLS_PILOT_MODE === "0") {
        return NextResponse.next();
    }
    const expected = process.env.DLS_PILOT_EDGE_KEY ?? "";
    const supplied = request.headers.get("x-dls-pilot-edge-key") ?? "";
    if (process.env.DLS_PILOT_MODE !== "1" ||
        !/^[a-f0-9]{64}$/.test(expected) ||
        !/^[a-f0-9]{64}$/.test(supplied) ||
        !timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))) {
        return new NextResponse("Pilot access required.", {
            status: 403,
            headers: { "Cache-Control": "no-store" },
        });
    }
    const headers = new Headers(request.headers);
    headers.delete("x-dls-pilot-edge-key");
    return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/:path*"] };
