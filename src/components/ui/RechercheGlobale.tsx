'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

type Resultat = { groupe: string; libelle: string; detail: string; lien: string };

/** Recherche générale : centres, sociétés, personnes. La touche « / » place le curseur dedans. */
export function RechercheGlobale() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Resultat[]>([]);
  const [ouvert, setOuvert] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) { e.preventDefault(); ref.current?.focus(); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  useEffect(() => {
    if (q.trim().length < 2) { setRes([]); return; }
    const c = new AbortController();
    const t = setTimeout(() => fetch('/api/recherche?q=' + encodeURIComponent(q), { signal: c.signal }).then((r) => r.json()).then((d) => setRes(d.resultats ?? [])).catch(() => {}), 150);
    return () => { clearTimeout(t); c.abort(); };
  }, [q]);
  const groupes = [...new Set(res.map((r) => r.groupe))];
  return (
    <div className="relative w-full max-w-[560px]" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOuvert(false); }}>
      <label className="flex min-h-14 items-center gap-3 rounded-ia bg-white px-4 text-ia-titre">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" /><path d="m13 13 5 5" /></svg>
        <input ref={ref} type="search" value={q} onChange={(e) => { setQ(e.target.value); setOuvert(true); }} onFocus={() => setOuvert(true)}
          onKeyDown={(e) => { if (e.key === 'Escape') { setOuvert(false); (e.target as HTMLInputElement).blur(); } }}
          placeholder="Rechercher un centre, une société, une personne…" aria-label="Rechercher un centre, une société, une personne"
          className="min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-ia-doux" />
        <kbd className="hidden rounded-md border border-ia-bord px-2 text-sm text-ia-doux sm:inline" aria-hidden="true">/</kbd>
      </label>
      {ouvert && q.trim().length >= 2 && (
        <div className="absolute inset-x-0 top-full z-40 mt-2 max-h-[60vh] overflow-auto rounded-ia border border-ia-bord bg-white p-2 text-ia-titre shadow-ia" role="listbox" aria-label="Résultats">
          {!res.length && <p className="m-0 p-3 text-ia-doux">Aucun résultat pour « {q} ».</p>}
          {groupes.map((g) => (
            <div key={g} className="py-1">
              <p className="m-0 px-3 py-1 text-xs font-semibold tracking-widest text-ia-doux uppercase">{g}</p>
              {res.filter((r) => r.groupe === g).map((r) => (
                <Link key={r.lien} href={r.lien} role="option" aria-selected="false" className="flex min-h-11 flex-col justify-center rounded-ia px-3 py-1.5 hover:bg-ia-gris focus:bg-ia-gris" onClick={() => setOuvert(false)}>
                  <span className="font-semibold">{r.libelle}</span><span className="text-sm text-ia-doux">{r.detail}</span>
                </Link>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
