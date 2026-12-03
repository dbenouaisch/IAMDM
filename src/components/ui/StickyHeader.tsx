'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const MENU = [['/', 'Accueil'], ['/a-faire', 'À faire'], ['/centres', 'Centres'], ['/societes', 'Sociétés'], ['/personnes', 'Personnes'], ['/contrats', 'Contrats']] as const;

/** Barre de navigation collante « intelligente » : cachée en descendant, de retour en remontant (norme UI v3). */
export function StickyHeader({ nom, referent, nbAFaire }: { nom: string; referent: boolean; nbAFaire: number }) {
  const chemin = usePathname();
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [chemin]);
  useEffect(() => {
    const H = document.documentElement; let y0 = window.scrollY, image = 0;
    const mesure = () => { const h = document.querySelector('.entete-collante') as HTMLElement | null; if (h) H.style.setProperty('--hh', h.offsetHeight + 'px'); };
    const vu = () => {
      const y = window.scrollY, d = y - y0;
      if (y > 4) H.setAttribute('data-ombre', ''); else H.removeAttribute('data-ombre');
      if (y < 80 || d < -6) H.removeAttribute('data-defile');
      else if (d > 6 && !document.querySelector('.entete-collante:focus-within')) H.setAttribute('data-defile', 'bas');
      if (Math.abs(d) > 6) y0 = y;
    };
    // Une seule mise à jour par image affichée, même quand le défilement envoie des dizaines d'événements.
    const auDefilement = () => { if (!image) image = requestAnimationFrame(() => { image = 0; vu(); }); };
    mesure();
    window.addEventListener('scroll', auDefilement, { passive: true }); window.addEventListener('resize', mesure);
    return () => { cancelAnimationFrame(image); window.removeEventListener('scroll', auDefilement); window.removeEventListener('resize', mesure); };
  }, []);
  const actif = (h: string) => (h === '/' ? chemin === '/' : chemin.startsWith(h));
  return (
    <div className="entete-collante sticky top-0 z-30 border-b border-ia-bord bg-white/95 backdrop-blur">
      <nav aria-label="Rubriques" className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 sm:px-8">
        <Link href="/" className="flex min-h-11 items-center gap-2 font-titre font-bold text-ia-titre">Idéal Audition<span className="h-1.5 w-1.5 rounded-full bg-ia-orange" aria-hidden="true" /></Link>
        <button type="button" className="btn-lien ml-auto sm:hidden" aria-expanded={menu} aria-controls="menu-principal" onClick={() => setMenu(!menu)}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={menu ? 'M5 5l10 10M15 5L5 15' : 'M3 6h14M3 10h14M3 14h14'} /></svg>{menu ? 'Fermer' : 'Menu'}
          {!menu && nbAFaire > 0 && <span className="rounded-full bg-statut-alerte-fond px-2 text-sm text-statut-alerte-texte">{nbAFaire}</span>}
        </button>
        <div id="menu-principal" className={(menu ? 'flex' : 'hidden') + ' w-full flex-col gap-1 pb-2 sm:flex sm:w-auto sm:flex-row sm:flex-wrap sm:pb-0'}>
          {MENU.map(([h, l]) => (
            <Link key={h} href={h} aria-current={actif(h) ? 'page' : undefined}
              className={'inline-flex min-h-11 items-center gap-2 rounded-ia px-3 ' + (actif(h) ? 'bg-ia-gris font-semibold text-ia-marine shadow-[inset_0_-2px_0_var(--color-ia-orange)]' : 'text-ia-titre hover:bg-ia-gris')}>
              {l}{h === '/a-faire' && nbAFaire > 0 && <span className="rounded-full bg-statut-alerte-fond px-2 text-sm font-semibold text-statut-alerte-texte">{nbAFaire}</span>}
            </Link>
          ))}
        </div>
        <div className={(menu ? 'flex' : 'hidden') + ' w-full items-center gap-3 pb-2 text-[15px] sm:ml-auto sm:flex sm:w-auto sm:pb-0'}>
          {referent && <Link href="/admin" aria-current={actif('/admin') ? 'page' : undefined} className={'inline-flex min-h-11 items-center gap-1.5 ' + (actif('/admin') ? 'font-semibold text-ia-marine' : 'text-ia-doux hover:text-ia-marine')}>
            <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="4" y="9" width="12" height="9" rx="2" /><path d="M7 9V6a3 3 0 0 1 6 0v3" /></svg>Administration</Link>}
          <Link href="/compte" aria-current={actif('/compte') ? 'page' : undefined} title="Mon compte : changer mon mot de passe" className={'inline-flex min-h-11 items-center ' + (actif('/compte') ? 'font-semibold text-ia-marine' : 'text-ia-doux hover:text-ia-marine')}>
            <span className="md:hidden">Mon compte</span><span className="hidden md:inline">{nom}</span></Link>
          <form action="/deconnexion" method="post"><button className="btn-lien text-[15px]">Je me déconnecte</button></form>
        </div>
      </nav>
    </div>
  );
}
