'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { StatusBadge, type Ton } from './StatusBadge';
import { CollapsibleCard } from './CollapsibleCard';
import { Champs, type Champ } from './Champs';
import { trier, basculerCritere, correspond, type Critere } from '@/lib/regles';

export type Ligne = {
  id: string; nom: string; sous: string; cle: string; cleLib?: string;
  statut: { texte: string; ton: Ton }; badges?: { texte: string; ton: Ton }[];
  champs: Champ[]; lien: string; action: string; tags: string[]; tri: Record<string, string | number | null>; affiche?: Record<string, string>;
};
export type Filtre = { id: string; libelle: string; tag?: string };

/**
 * Liste aux normes UI v3 : recherche, filtres, tri multi-critère, cartes repliables,
 * bascule Cartes / Colonnes au-delà de 6 cartes (jamais sur mobile), barre d'outils collante.
 */
export function ListeInteractive({ cleStockage, titre, lignes, filtres, criteres, placeholder, filtreInitial = 'tous', rechercheInitiale = '' }: {
  cleStockage: string; titre: string; lignes: Ligne[]; filtres: Filtre[]; criteres: { cle: string; libelle: string }[]; placeholder: string; filtreInitial?: string; rechercheInitiale?: string;
}) {
  const [q, setQ] = useState(rechercheInitiale);
  const [filtre, setFiltre] = useState(filtreInitial);
  const [tri, setTri] = useState<Critere[]>([]);
  const [vue, setVue] = useState<'cartes' | 'colonnes'>('cartes');
  const [limite, setLimite] = useState(30);
  useEffect(() => { try { const v = localStorage.getItem('vue:' + cleStockage); if (v === 'colonnes') setVue('colonnes'); } catch {} }, [cleStockage]);
  const choisirVue = (v: 'cartes' | 'colonnes') => { setVue(v); try { localStorage.setItem('vue:' + cleStockage, v); } catch {} };

  // Le texte cherché dans chaque ligne est préparé une fois, pas à chaque lettre tapée.
  const textes = useMemo(() => new Map(lignes.map((l) => [l.id, [l.nom, l.sous, l.cle, l.cleLib, ...l.champs.map((c) => c.v)].join(' ')])), [lignes]);
  const trouvees = useMemo(() => lignes.filter((l) => correspond(textes.get(l.id) ?? '', q)), [lignes, textes, q]);
  const garde = (l: Ligne, f: string) => { const tag = filtres.find((x) => x.id === f)?.tag; return !tag || l.tags.includes(tag); };
  const nbParFiltre = useMemo(() => Object.fromEntries(filtres.map((f) => [f.id, trouvees.filter((l) => garde(l, f.id)).length])), [trouvees, filtres]); // eslint-disable-line react-hooks/exhaustive-deps
  const visibles = useMemo(() => trier(trouvees.filter((l) => garde(l, filtre)), tri, (l, k) => l.tri[k] ?? null), [trouvees, filtre, tri]); // eslint-disable-line react-hooks/exhaustive-deps
  const colonnes = visibles.length > 6 && vue === 'colonnes';
  const page = visibles.slice(0, limite);
  /** Colonnes partagées par l'en-tête collant et les lignes : la 1re (nom) plus large, l'action à droite. */
  const grilleCols = 'minmax(0,1.6fr)' + (criteres.length > 1 ? ' repeat(' + (criteres.length - 1) + ', minmax(0,1fr))' : '') + ' 12rem';
  const libelleCritere = (k: string) => criteres.find((c) => c.cle === k)?.libelle ?? k;
  const rang = (k: string) => tri.findIndex((t) => t.cle === k);
  const marque = (k: string) => { const i = rang(k); if (i < 0) return null; return (tri[i].sens === 1 ? '▲' : '▼') + (tri.length > 1 ? ' ' + (i + 1) : ''); };
  const sens = (k: string) => { const i = rang(k); return i < 0 ? 'none' : tri[i].sens === 1 ? 'ascending' : 'descending'; };
  const aide = (k: string) => { const i = rang(k); const l = libelleCritere(k); return i < 0 ? 'Trier par ' + l : tri[i].sens === 1 ? l + ', ordre croissant. Cliquer pour inverser.' : l + ', ordre décroissant. Cliquer pour retirer ce critère.'; };
  const resume = visibles.length + ' résultat' + (visibles.length > 1 ? 's' : '') + (tri.length ? ' · tri : ' + tri.map((t) => libelleCritere(t.cle) + (t.sens === 1 ? ' ▲' : ' ▼')).join(', puis ') : '');

  return (
    <section aria-label={titre} className="flex flex-col gap-5">
      <div className="outils-collants sticky z-20 -mx-4 flex flex-col gap-3 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8">
        <label className="flex min-h-12 max-w-[560px] items-center gap-2.5 rounded-ia border border-ia-bord bg-white px-4 text-ia-doux focus-within:border-ia-marine focus-within:ring-4 focus-within:ring-ia-marine/15">
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" /><path d="m13 13 5 5" /></svg>
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimite(30); }} placeholder={placeholder} aria-label={placeholder} className="min-w-0 flex-1 bg-transparent text-ia-titre outline-none" />
        </label>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrer la liste">
          {filtres.map((f) => (
            <button key={f.id} type="button" className="pastille" aria-pressed={filtre === f.id} onClick={() => { setFiltre(f.id); setLimite(30); }}>
              {f.libelle} · {nbParFiltre[f.id]}
            </button>
          ))}
          {visibles.length > 6 && (
            <div className="ml-auto hidden items-center gap-2 sm:flex" role="group" aria-label="Affichage">
              <span className="text-[15px] text-ia-doux">Affichage</span>
              <button type="button" className="pastille" aria-pressed={vue === 'cartes'} onClick={() => choisirVue('cartes')}>Cartes</button>
              <button type="button" className="pastille" aria-pressed={vue === 'colonnes'} onClick={() => choisirVue('colonnes')}>Colonnes</button>
            </div>
          )}
        </div>
        <div className={(colonnes ? 'flex sm:hidden' : 'flex') + ' flex-wrap items-center gap-2'} role="group" aria-label="Trier la liste">
          <span className="text-[15px] text-ia-doux">Trier par</span>
          {criteres.map((c) => (
            <button key={c.cle} type="button" className="pastille" aria-pressed={!!marque(c.cle)} aria-label={aide(c.cle)} onClick={() => setTri(basculerCritere(tri, c.cle))}>
              {c.libelle}{marque(c.cle) && <b className="ml-2 text-[13px]">{marque(c.cle)}</b>}
            </button>
          ))}
          {tri.length > 0 && <button type="button" className="btn-lien" onClick={() => setTri([])}>Effacer le tri</button>}
        </div>
        <p className="m-0 text-sm text-ia-doux" role="status">{resume}</p>
        {colonnes && (
          <div role="group" aria-label="Trier la liste : cliquez sur un titre de colonne" style={{ gridTemplateColumns: grilleCols }} className="-mb-3 hidden border-b-2 border-ia-bord sm:grid">
            {criteres.map((c) => {
              const m = marque(c.cle);
              return (
                <button key={c.cle} type="button" aria-label={aide(c.cle)} onClick={() => setTri(basculerCritere(tri, c.cle))}
                  className={'group flex min-h-11 items-center gap-1.5 rounded-t-ia px-3 text-left font-semibold whitespace-nowrap hover:bg-ia-gris ' + (m ? 'bg-ia-gris text-ia-titre' : 'text-ia-marine')}>
                  {c.libelle}
                  <span aria-hidden="true" className={'text-[13px] ' + (m ? 'font-bold text-ia-orange-texte' : 'text-ia-doux opacity-50 group-hover:opacity-100')}>{m ?? '↕'}</span>
                </button>
              );
            })}
            {tri.length > 0 ? <button type="button" className="btn-lien justify-end whitespace-nowrap px-3 text-[15px]" onClick={() => setTri([])}>Effacer le tri</button> : <span />}
          </div>
        )}
      </div>

      {colonnes && (
        <div role="table" aria-label={titre} className="-mt-5 hidden sm:block">
          <div role="rowgroup" className="sr-only">
            <div role="row">
              {criteres.map((c) => <span key={c.cle} role="columnheader" aria-sort={sens(c.cle)}>{c.libelle}</span>)}
              <span role="columnheader">Action</span>
            </div>
          </div>
          <div role="rowgroup">
            {page.map((l) => (
              <div key={l.id} role="row" style={{ gridTemplateColumns: grilleCols }} className="grid items-center border-b border-ia-gris hover:bg-ia-fond">
                {criteres.map((c, i) => (
                  <div key={c.cle} role="cell" className="min-w-0 px-3 py-3 text-ia-titre [overflow-wrap:anywhere]">
                    {c.cle === 'statut' ? <StatusBadge ton={l.statut.ton}>{l.statut.texte}</StatusBadge> : i === 0 ? <b>{l.nom}</b> : (l.affiche?.[c.cle] ?? String(l.tri[c.cle] ?? '—'))}
                  </div>
                ))}
                <div role="cell" className="px-3 text-right"><Link href={l.lien} className="btn-lien">{l.action}</Link></div>
              </div>
            ))}
          </div>
        </div>
      )}

      <ul className={'grille m-0 list-none p-0 ' + (colonnes ? 'sm:hidden' : '')}>
        {page.map((l) => (
          <CollapsibleCard key={l.id}
            entete={<>
              <div className="flex flex-wrap gap-1.5"><StatusBadge ton={l.statut.ton}>{l.statut.texte}</StatusBadge>{l.badges?.map((b) => <StatusBadge key={b.texte} ton={b.ton}>{b.texte}</StatusBadge>)}</div>
              <h2 className="m-0 text-[19px] leading-snug font-bold">{l.nom}</h2>
              <p className="m-0">{l.sous}</p>
              <p className="m-0 font-titre text-[20px] font-bold text-ia-marine">{l.cle}{l.cleLib && <small className="ml-1.5 font-texte text-sm font-normal text-ia-doux">{l.cleLib}</small>}</p>
            </>}
            detail={<Champs champs={l.champs} />}
            actions={<Link href={l.lien} className="btn-secondaire">{l.action}</Link>} />
        ))}
      </ul>
      {visibles.length > limite && <button type="button" className="btn-secondaire self-start" onClick={() => setLimite(limite + 30)}>Afficher les {Math.min(30, visibles.length - limite)} suivants</button>}
      {!visibles.length && <p className="m-0 py-5">{q ? <>Aucun résultat pour « {q} ». Essayez un autre mot, ou effacez la recherche.</> : 'Rien à afficher ici.'}</p>}
    </section>
  );
}
