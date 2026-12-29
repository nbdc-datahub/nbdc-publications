import type { Metadata, Viewport } from 'next';
import { preload } from 'react-dom';
import { Header } from '../components/Header';
import { StudyBanner } from '../components/StudyBanner';
import { ThemeProvider } from '../components/ThemeProvider';
import favicon from '../dsm-theme/nbdc/favicon.png';
import tokens from '../dsm-theme/nbdc/tokens.json';
import './globals.css';

const SITE = 'Publications Using NBDC Data';
const DESC =
  'Browse, filter and export the catalog of publications that use data from the NBDC studies.';

// Absolute base for OG URLs — set NEXT_PUBLIC_SITE_URL at build; omitted (relative URLs)
// otherwise so a wrong domain never gets baked in.
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  title: { default: SITE, template: '%s — NBDC Publications' },
  description: DESC,
  applicationName: 'NBDC Publications',
  icons: { icon: favicon.src },
  openGraph: { title: SITE, description: DESC, type: 'website', url: '/' },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: tokens.light['navbar-bg'] },
    { media: '(prefers-color-scheme: dark)', color: tokens.dark['navbar-bg'] },
  ],
};

// The two font files of the first screen. The browser asks for them along with the page, not only
// after the CSS, so a slow visit shows another font for a shorter time. The theme's CSS loads the
// same files, and no file is loaded twice.
const FIRST_FONTS = [
  new URL('../dsm-theme/fonts/lato/lato-latin-400.woff2', import.meta.url),
  new URL('../dsm-theme/fonts/lato/lato-latin-700.woff2', import.meta.url),
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  for (const font of FIRST_FONTS) {
    preload(font.href, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  }
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen">
        <ThemeProvider>
          <Header />
          <StudyBanner />
          <main className="mx-auto max-w-[108rem] px-4 py-6 sm:py-10">{children}</main>
        </ThemeProvider>
      </body>
    </html>
  );
}
