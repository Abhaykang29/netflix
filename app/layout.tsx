import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  ),
  title: 'Black Bell — A Shared-Screen Mystery',
  description:
    'Create a room, invite phones, and solve a gothic academy mystery together.',
  openGraph: {
    title: 'Black Bell',
    description: 'Private clues. One shared mystery.',
    type: 'website',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Black Bell' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Black Bell',
    description: 'Private clues. One shared mystery.',
    images: ['/og.png'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
