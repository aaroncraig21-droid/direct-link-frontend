import Image from "next/image";
import Link from "next/link";

export function Brand() {
    return (
        <Link href="/" className="dls-brand" aria-label="Direct Link Systems home">
            <Image src="/direct-link-seal.png" width={40} height={40} alt="" unoptimized />
            <span>Direct Link<small>Systems</small></span>
        </Link>
    );
}
