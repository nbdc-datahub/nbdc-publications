'use client';

import { ThemeProvider as NextThemeProvider } from 'next-themes';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      // the theme's CSS sets color-scheme, and keeps it light on paper
      enableColorScheme={false}
    >
      {children}
    </NextThemeProvider>
  );
}
