import Link from "next/link";
import { ScanLine, ArrowLeft } from "lucide-react";
export function Logo() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2.5 font-extrabold text-[24px] tracking-[-1.1px]"
    >
      <svg width="38" height="36" viewBox="0 0 38 36" fill="none" aria-hidden>
        <path
          d="M0 13Q0 9 4 7L19 1Q23 -1 23 4V21Q23 25 19 27L4 33Q0 35 0 30Z"
          fill="#0d9480"
        />
        <path
          d="M15 15Q15 11 19 9L34 3Q38 1 38 6V23Q38 27 34 29L19 35Q15 37 15 32Z"
          fill="#56d8b3"
        />
        <path
          d="M15 15Q15 11 19 9L23 7.4V21Q23 25 19 27L15 28.6Z"
          fill="#085749"
        />
      </svg>
      Parallax
    </Link>
  );
}
export function Header({ back = false }) {
  return (
    <header className="flex items-center justify-between py-6 md:py-8 shell">
      <Logo />
      <a
        className="inline-flex items-center gap-2 font-bold text-sm hover:text-teal-700"
        href={back ? "/" : "/test"}
      >
        {back ? (
          <>
            <ArrowLeft size={17} /> Home
          </>
        ) : (
          <>
            <ScanLine size={19} /> Camera test
          </>
        )}
      </a>
    </header>
  );
}
