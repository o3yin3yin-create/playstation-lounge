import type { Metadata, Viewport } from 'next';
import './globals.css';
import { LoungeProvider } from '../context/LoungeContext';
import { Navbar } from '../components/shared/Navbar';
import { NoZoom } from '../components/shared/NoZoom';

export const metadata: Metadata = {
  title: 'كلاش - صالة بلايستيشن وكافيه',
  description: 'نظام إدارة صالة بلايستيشن وكافيه',
  applicationName: 'Clash',
  // Installed web app: the manifest gives the home-screen icon a start URL of
  // "/" and a scope of the whole site, so every route (admin and customer)
  // stays inside the installed app instead of opening a Safari window.
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    title: 'Clash',
    statusBarStyle: 'black',
  },
  icons: {
    icon: ['/icons/icon-192.png', '/icons/icon-512.png'],
    apple: '/icons/apple-touch-icon.png',
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // No zoom at all: the app is a fixed-layout lounge terminal, and a magnified
  // page leaves the nav pill and sheets off screen. iOS Safari ignores these
  // two values, so NoZoom + the 16px field rule in globals.css do the real work.
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#0B0B0B',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-dvh bg-[#0B0B0B] text-[#DEDEDE] antialiased selection:bg-white selection:text-black">
        <NoZoom />
        <LoungeProvider>
          {children}
          <Navbar />
        </LoungeProvider>
      </body>
    </html>
  );
}
