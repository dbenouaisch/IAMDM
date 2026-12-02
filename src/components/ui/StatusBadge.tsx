export type Ton = 'ok' | 'alerte' | 'ko' | 'neutre' | 'exemple';
const TONS: Record<Ton, string> = {
  ok: 'bg-statut-ok-fond text-statut-ok-texte',
  alerte: 'bg-statut-alerte-fond text-statut-alerte-texte',
  ko: 'bg-statut-ko-fond text-statut-ko-texte',
  neutre: 'bg-ia-gris text-ia-marine',
  exemple: 'border border-dashed border-ia-doux bg-white font-normal text-ia-texte',
};
/** Statut toujours écrit en toutes lettres : la couleur n'est jamais seule (norme UI §5). */
export function StatusBadge({ ton = 'neutre', children }: { ton?: Ton; children: React.ReactNode }) {
  return <span className={'inline-flex items-center whitespace-nowrap rounded-ia px-2.5 py-0.5 text-sm font-semibold ' + TONS[ton]}>{children}</span>;
}
