import type { Metadata, Viewport } from 'next';
import './globals.css';
import { LoungeProvider } from '../context/LoungeContext';
import { Navbar } from '../components/shared/Navbar';

export const metadata: Metadata = {
  title: 'Clash - PlayStation Lounge & Cafe',
  description: 'Minimal PlayStation Lounge and Cafe Management System',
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
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#171717',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" dir="ltr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Rubik+Burned&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-dvh bg-[#171717] text-[#DEDEDE] antialiased selection:bg-[#F25623] selection:text-white">
        <LoungeProvider>
          {children}
          <Navbar />
        </LoungeProvider>
      </body>
    </html>
  );
}
