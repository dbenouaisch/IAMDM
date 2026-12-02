import Image from 'next/image';
import { RechercheGlobale } from './RechercheGlobale';

/** En-tête de page (bandeau marine, liseré orange) : logo, sur-titre, titre, phrase d'usage, recherche générale. */
export function PageHeader({ surTitre = 'Espace direction · Référentiel du réseau', titre, phrase, action, recherche = true }: {
  surTitre?: string; titre: string; phrase: string; action?: React.ReactNode; recherche?: boolean;
}) {
  return (
    <header className="flex flex-col items-start gap-5 rounded-hero border-b-4 border-ia-orange bg-gradient-to-br from-ia-nuit via-ia-marine-fonce to-ia-marine p-6 text-white shadow-ia sm:flex-row sm:items-center sm:gap-9 sm:p-10">
      <Image src="/logo-blanc.png" alt="Idéal Audition" width={140} height={96} priority className="h-auto w-[88px] flex-none sm:w-[140px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="text-sm font-semibold tracking-wide text-ia-orange-clair">{surTitre}</span>
        <h1 className="m-0 text-[28px] leading-tight font-bold tracking-tight text-white sm:text-[42px]">{titre}</h1>
        <p className="m-0 max-w-[68ch] text-ia-hero-texte">{phrase}</p>
        {(recherche || action) && (
          <div className="mt-3 flex w-full flex-wrap items-center gap-4">
            {recherche && <RechercheGlobale />}
            {action}
          </div>
        )}
      </div>
    </header>
  );
}
