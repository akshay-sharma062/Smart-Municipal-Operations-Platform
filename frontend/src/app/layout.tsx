import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from '@/components/Providers';

export const metadata: Metadata = {
  title: 'Nagar Nigam Smart Operations & Intelligence Platform',
  description:
    'Centralized Municipal Workforce, Fleet GPS Tracking, and Smart City Operations Control Room',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#0b1426',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

