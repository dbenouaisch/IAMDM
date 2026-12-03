import type { Metadata } from 'next';
import { Open_Sans, Raleway } from 'next/font/google';
import './globals.css';

// Polices téléchargées une fois à la construction et servies par l'application : aucune requête vers Google à l'usage.
const texte = Open_Sans({ subsets: ['latin'], weight: ['400', '600'], variable: '--police-texte', display: 'swap' });
const titre = Raleway({ subsets: ['latin'], weight: ['600', '700'], variable: '--police-titre', display: 'swap' });

export const metadata: Metadata = { title: { default: 'Pilotage du réseau · Idéal Audition', template: '%s · Idéal Audition' }, robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={texte.variable + ' ' + titre.variable}>
      <body>
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-ia focus:bg-white focus:p-3">Aller au contenu</a>
        {children}
      </body>
    </html>
  );
}
