import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import '@fontsource-variable/outfit';
import '@fontsource-variable/jetbrains-mono';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'AnderAudio Studio', template: '%s · AnderAudio Studio' },
  description: 'Car audio engineering studio: vehicle fitment, enclosures, electrical and fabrication.',
};

export const viewport: Viewport = { themeColor: '#080b0f' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
