import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: { default: 'Pilotage du réseau · Idéal Audition', template: '%s · Idéal Audition' }, robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600&family=Raleway:wght@600;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-ia focus:bg-white focus:p-3">Aller au contenu</a>
        {children}
      </body>
    </html>
  );
}
