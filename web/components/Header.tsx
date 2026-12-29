import Image from 'next/image';
import Link from 'next/link';
// A PNG of dsm-theme/nbdc/logos/nbdc-mark-color.svg, which is blank in Firefox.
import logo from './logo.png';
import { ThemeToggle } from './ThemeToggle';

export function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-nav">
      <nav
        className="mx-auto flex max-w-[108rem] items-center justify-between gap-4 px-4 py-3"
        aria-label="Main"
      >
        <Link href="/" className="flex items-center gap-2 font-bold tracking-tight text-headings">
          <Image src={logo} alt="" className="h-8 w-auto" priority />
          NBDC<span className="text-link">·</span>Publications
        </Link>

        <div className="flex items-center gap-4">
          <Link
            href="/about/"
            className="rounded-md px-2 py-1 text-sm font-semibold text-nav-text transition-colors hover:bg-tint-hover"
          >
            About
          </Link>
          <ThemeToggle />
        </div>
      </nav>
    </header>
  );
}
