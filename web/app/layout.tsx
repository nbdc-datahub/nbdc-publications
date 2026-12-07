import type { Metadata, Viewport } from 'next';
import { Lato, Roboto_Mono } from 'next/font/google';
import { Header } from '../components/Header';
import { StudyBanner } from '../components/StudyBanner';
import { ThemeProvider } from '../components/ThemeProvider';
import './globals.css';

// The brand fonts of the DSM design guide (spec §5). next/font downloads them at build and serves
// them with the site, so the browser never calls Google. Lato has no 500 or 600 weight.
const lato = Lato({
  subsets: ['latin'],
  weight: ['400', '700'],
  style: ['normal', 'italic'],
  variable: '--font-lato',
});
const robotoMono = Roboto_Mono({ subsets: ['latin'], variable: '--font-roboto-mono' });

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
  openGraph: { title: SITE, description: DESC, type: 'website', url: '/' },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#3b4252' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${lato.variable} ${robotoMono.variable}`} suppressHydrationWarning>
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
