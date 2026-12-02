'use client';
import { useId, useState } from 'react';

/** Carte repliable : résumé toujours visible, détail derrière « Voir le détail » (norme UI §2). */
export function CollapsibleCard({ entete, detail, actions, ouverte = false, as: Tag = 'li' }: {
  entete: React.ReactNode; detail: React.ReactNode; actions?: React.ReactNode; ouverte?: boolean; as?: 'li' | 'div' | 'section';
}) {
  const [o, setO] = useState(ouverte);
  const id = useId();
  return (
    <Tag className="carte">
      {entete}
      {o && <div id={id} className="deplie border-t border-ia-gris pt-1">{detail}</div>}
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2">
        {actions}
        <button type="button" className="btn-lien" aria-expanded={o} aria-controls={id} onClick={() => setO(!o)}>{o ? 'Réduire' : 'Voir le détail'}</button>
      </div>
    </Tag>
  );
}
