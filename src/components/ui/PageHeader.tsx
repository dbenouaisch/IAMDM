import Image from 'next/image';
import { RechercheGlobale } from './RechercheGlobale';

/**
 * En-tête de page (bandeau marine, liseré orange) : logo, sur-titre, titre, phrase d'usage, recherche générale.
 * Les chiffres clés (`chiffres`, des KpiCard) s'intègrent au bandeau : une seule scène, compacte sur ordinateur.
 */
export function PageHeader({ surTitre = 'Espace direction · Référentiel du réseau', titre, phrase, action, recherche = true, chiffres }: {
  surTitre?: string; titre: string; phrase: string; action?: React.ReactNode; recherche?: boolean; chiffres?: React.ReactNode;
}) {
  return (
    <header className="hero relative isolate rounded-hero border-b-4 border-ia-orange bg-gradient-to-br from-ia-nuit via-ia-marine-fonce to-ia-marine text-white shadow-ia">
      {/* Halo discret : profondeur sans bruit visuel */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-hero">
        <div className="absolute -right-24 -top-32 h-80 w-80 rounded-full bg-ia-orange/15 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgb(255_255_255/0.05)_1px,transparent_0)] [background-size:22px_22px]" />
      </div>

      <div className="flex flex-col gap-5 p-6 sm:p-8 lg:flex-row lg:items-center lg:gap-10 lg:px-10 lg:py-7">
        <div className="flex min-w-0 flex-1 flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-5 lg:gap-7">
          <Image src="/logo-blanc.png" alt="Idéal Audition" width={140} height={96} priority className="h-auto w-[64px] flex-none sm:w-[92px]" />
          <div className="flex min-w-0 flex-col gap-1.5 sm:border-l sm:border-white/15 sm:pl-5 lg:pl-7">
            <span className="text-sm font-semibold uppercase tracking-[0.12em] text-ia-orange-clair">{surTitre}</span>
            <h1 className="m-0 text-[28px] font-bold leading-[1.1] tracking-tight text-white sm:text-[36px]">{titre}</h1>
            <p className="m-0 max-w-[62ch] text-ia-hero-texte">{phrase}</p>
          </div>
        </div>
        {(recherche || action) && (
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center lg:w-[480px] lg:flex-none lg:flex-col lg:items-stretch">
            {recherche && <RechercheGlobale />}
            {action}
          </div>
        )}
      </div>

      {chiffres && (
        <div className="grid grid-cols-1 border-t border-white/10 rounded-b-hero bg-black/15 sm:grid-cols-3 sm:divide-x sm:divide-white/10">
          {chiffres}
        </div>
      )}
    </header>
  );
}
