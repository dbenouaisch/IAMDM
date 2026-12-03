import Image from 'next/image';
import { RechercheGlobale } from './RechercheGlobale';

/**
 * En-tête de page compact (bandeau marine, liseré orange dégradé) : logo, sur-titre, titre, phrase d'usage.
 * À droite : la recherche générale et/ou l'action ; s'il n'y en a pas, les chiffres clés y prennent place.
 * Sinon les chiffres (`chiffres` : des KpiCard ou des Chiffre) forment une fine bande sous le titre.
 */
export function PageHeader({ surTitre = 'Espace direction · Référentiel du réseau', titre, phrase, action, recherche = true, chiffres }: {
  surTitre?: string; titre: string; phrase: string; action?: React.ReactNode; recherche?: boolean; chiffres?: React.ReactNode;
}) {
  const aDroite = recherche || action;
  return (
    <header className="hero relative isolate overflow-hidden rounded-hero bg-gradient-to-br from-ia-nuit via-ia-marine-fonce to-ia-marine text-white shadow-ia">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -right-20 -top-28 h-72 w-72 rounded-full bg-ia-orange/20 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgb(255_255_255/0.04)_1px,transparent_0)] [background-size:22px_22px]" />
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-ia-orange to-ia-orange-clair" />
      </div>
      <div className="flex flex-col gap-4 px-5 py-5 sm:px-7 lg:flex-row lg:items-center lg:gap-8">
        <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-5">
          <span className="grid h-14 w-14 flex-none place-items-center rounded-ia border border-white/15 bg-white/[0.07]">
            <Image src="/logo-blanc.png" alt="Idéal Audition" width={140} height={96} priority className="h-auto w-[40px]" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-ia-orange-clair">{surTitre}</span>
            <h1 className="m-0 text-[24px] font-extrabold leading-[1.15] tracking-tight text-white sm:text-[28px]">{titre}</h1>
            <p className="m-0 max-w-[75ch] text-[15px] text-ia-hero-texte">{phrase}</p>
          </div>
        </div>
        {aDroite ? (
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center lg:w-[420px] lg:flex-none lg:flex-col lg:items-stretch">
            {recherche && <RechercheGlobale />}
            {action}
          </div>
        ) : chiffres && <Bande>{chiffres}</Bande>}
      </div>
      {aDroite && chiffres && <div className="border-t border-white/10 bg-black/15 px-5 py-3 sm:px-7"><Bande>{chiffres}</Bande></div>}
    </header>
  );
}

const Bande = ({ children }: { children: React.ReactNode }) => (
  <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 sm:flex sm:flex-wrap [&>*]:border-white/15 sm:[&>*]:border-r sm:[&>*]:px-6 sm:[&>*:first-child]:pl-0 sm:[&>*:last-child]:border-r-0">{children}</dl>
);

/** Chiffre du bandeau : valeur, libellé, précision. */
export function Chiffre({ valeur, libelle, precision }: { valeur: React.ReactNode; libelle: string; precision?: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse lg:min-w-[140px]">
      <dt className="text-[13px] leading-snug text-ia-hero-texte">{libelle}{precision && <span className="block text-xs text-ia-hero-texte/70">{precision}</span>}</dt>
      <dd className="m-0 font-titre text-[24px] font-extrabold leading-tight tabular-nums text-white">{valeur}</dd>
    </div>
  );
}
