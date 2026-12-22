import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import { IBM_Plex_Mono, Inter, Outfit } from 'next/font/google';
import '@/styles/globals.css';
import { I18nProvider } from '@/lib/i18n/context';
import { AuthProvider } from '@/lib/auth/context';
import { ThemeProvider } from '@/lib/theme/context';
import { TelegramProvider } from '@/lib/telegram/context';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { InAppBrowserNotice } from '@/components/InAppBrowserNotice';
import { CookieConsentBar } from '@/components/CookieConsentBar';
import { RouteGuard } from '@/components/RouteGuard';
import { TmaBottomNav } from '@/components/TmaBottomNav';
import { TmaOnboarding } from '@/components/TmaOnboarding';
import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from '@/lib/site';

/** Runs before first paint: returning users and Telegram Mini App launches skip the landing. */
const SESSION_FLAG_SCRIPT = `try{if(localStorage.getItem('sprachwerk_access_token')||localStorage.getItem('sprachwerk_refresh_token')||location.hash.indexOf('tgWebAppData=')>-1||sessionStorage.getItem('__telegram__initParams'))document.documentElement.dataset.session='1'}catch(e){}`;

const inter = Inter({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-inter',
  display: 'swap',
});

const outfit = Outfit({
  subsets: ['latin', 'latin-ext'],
  weight: ['600', '700', '800', '900'],
  variable: '--font-outfit',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  openGraph: {
    type: 'website',
    siteName: 'doycha',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: '/',
    locale: 'uz_UZ',
  },
  twitter: { card: 'summary_large_image' },
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'doycha',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F6F4EE' },
    { media: '(prefers-color-scheme: dark)', color: '#141413' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="uz-Latn"
      className={`${inter.variable} ${outfit.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <body>
        <script dangerouslySetInnerHTML={{ __html: SESSION_FLAG_SCRIPT }} />
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
        <TelegramProvider>
          <ThemeProvider>
            <I18nProvider>
              <AuthProvider>
                <InAppBrowserNotice />
                <Header />
                <main id="main-content" tabIndex={-1}>
                  <RouteGuard>{children}</RouteGuard>
                </main>
                <Footer />
                <TmaBottomNav />
                <TmaOnboarding />
                <CookieConsentBar />
              </AuthProvider>
            </I18nProvider>
          </ThemeProvider>
        </TelegramProvider>
      </body>
    </html>
  );
}
