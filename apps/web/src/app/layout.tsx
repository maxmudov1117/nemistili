import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Serif } from 'next/font/google';
import '@/styles/globals.css';
import { I18nProvider } from '@/lib/i18n/context';
import { AuthProvider } from '@/lib/auth/context';
import { ThemeProvider } from '@/lib/theme/context';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { InAppBrowserNotice } from '@/components/InAppBrowserNotice';
import { CookieConsentBar } from '@/components/CookieConsentBar';
import { RouteGuard } from '@/components/RouteGuard';

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ibm-plex-sans',
  display: 'swap',
});

const ibmPlexSerif = IBM_Plex_Serif({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-plex-serif',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Sprachwerk — Nemis tili imtihoniga aniq tayyorgarlik (Goethe / telc A1–C1)',
  description:
    'Goethe va telc A1–C1 formati bo‘yicha jonli AI-Sprechen, Schreiben baholash mezonlari, Lesen va Hören sinovlari. O‘zbekiston mobil tarmoqlari uchun PWA.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Sprachwerk',
  },
};

export const viewport: Viewport = {
  themeColor: '#111111',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="uz-Latn"
      className={`${ibmPlexSans.variable} ${ibmPlexSerif.variable} ${ibmPlexMono.variable}`}
    >
      <body>
        <ThemeProvider>
          <I18nProvider>
            <AuthProvider>
              <InAppBrowserNotice />
              <Header />
              <main id="main-content" tabIndex={-1}>
                <RouteGuard>{children}</RouteGuard>
              </main>
              <Footer />
              <CookieConsentBar />
            </AuthProvider>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
