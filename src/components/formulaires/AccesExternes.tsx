'use client';
/**
 * Administration › Accès externes : les outils autorisés à lire le référentiel (API et MCP).
 * 1. les accès (créer, couper, réactiver) ; 2. comment se brancher ; 3. l'historique des appels et sa purge.
 * La clé n'est montrée qu'une fois, juste après la création, avec des exemples prêts à copier.
 */
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Dialogue } from '../ui/Dialogue';
import { StatusBadge } from '../ui/StatusBadge';
import { CollapsibleCard } from '../ui/CollapsibleCard';
import * as A from '@/app/actions';

export type AccesVue = { id: number; nom: string; prefixe: string; actif: boolean; vu: string };
export type AppelVue = { id: number; quand: string; idAcces: number | null; acces: string | null; porte: string; cible: string; reussi: boolean; statut: number; ip: string | null };
type Doc = { base: string; routes: { chemin: string; renvoie: string }[]; outils: { nom: string; description: string }[] };
const CLE = '<votre clé>';
const PURGE_DEFAUT = 60;

/** Les exemples à copier, avec la clé donnée (ou un texte à remplacer). */
const exemples = (base: string, cle: string) => [
  { titre: 'Essai rapide (terminal)', aide: 'Doit répondre la liste des centres.', code: 'curl -H "Authorization: Bearer ' + cle + '" ' + base + '/api/v1/centres' },
  { titre: 'Claude Code', aide: 'À lancer une fois dans un terminal.', code: 'claude mcp add --transport http referentiel ' + base + '/api/mcp --header "Authorization: Bearer ' + cle + '"' },
  { titre: 'Autre assistant ou agent (MCP)', aide: 'Dans sa configuration MCP : transport HTTP, cette adresse et cet en-tête.', code: 'Adresse : ' + base + '/api/mcp\nEn-tête : Authorization: Bearer ' + cle },
  { titre: 'Excel', aide: 'Données › À partir du web › Avancé : collez l’adresse, puis ajoutez l’en-tête.', code: 'Adresse : ' + base + '/api/v1/centres\nEn-tête : Authorization = Bearer ' + cle },
];

function Copier({ texte, libelle = 'Je copie' }: { texte: string; libelle?: string }) {
  const [fait, setFait] = useState(false);
  return <button type="button" className="btn-lien shrink-0" onClick={async () => { try { await navigator.clipboard.writeText(texte); setFait(true); setTimeout(() => setFait(false), 2500); } catch { setFait(false); } }}>{fait ? 'Copié' : libelle}</button>;
}
function Code({ children }: { children: string }) {
  return <code className="block whitespace-pre-wrap break-all rounded-ia bg-ia-fond p-3 font-mono text-[15px] text-ia-titre">{children}</code>;
}
function Exemples({ base, cle }: { base: string; cle: string }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-4 p-0">
      {exemples(base, cle).map((e) => (
        <li key={e.titre} className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4"><b>{e.titre}</b><Copier texte={e.code} /></div>
          <span className="text-sm text-ia-doux">{e.aide}</span>
          <Code>{e.code}</Code>
        </li>
      ))}
    </ul>
  );
}
function EnteteBloc({ titre, phrase }: { titre: string; phrase: string }) {
  return <div className="flex flex-col gap-1"><h3 className="m-0 text-[19px] font-bold">{titre}</h3><p className="m-0 text-ia-doux">{phrase}</p></div>;
}

export function AccesExternes({ acces, appels, doc }: { acces: AccesVue[]; appels: AppelVue[]; doc: Doc }) {
  const router = useRouter();
  const [enCours, lancer] = useTransition();
  const [ajout, setAjout] = useState(false);
  const [nom, setNom] = useState('');
  const [cree, setCree] = useState<{ nom: string; cle: string } | null>(null);
  const [refus, setRefus] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<number | 'tous' | 'inconnue'>('tous');
  const [jours, setJours] = useState(String(PURGE_DEFAUT));
  const [aPurger, setAPurger] = useState<{ jours: number; n: number } | null>(null);

  const suite = (r: A.Resultat) => { if (r.ok) { setMessage(r.message); router.refresh(); } else setRefus(r.refus); };
  const creer = () => lancer(async () => {
    const fd = new FormData(); fd.set('nom', nom);
    const r = await A.creerAccesExterne(null, fd);
    if (r.ok && r.cle) { setCree({ nom: r.nom ?? nom, cle: r.cle }); setAjout(false); setNom(''); setMessage(null); router.refresh(); } else if (!r.ok) setRefus(r.refus);
  });
  const basculer = (a: AccesVue) => lancer(async () => {
    const fd = new FormData(); fd.set('id', String(a.id)); fd.set('actif', a.actif ? 'non' : 'oui');
    suite(await A.changerEtatAccesExterne(null, fd));
  });
  const preparerPurge = () => lancer(async () => {
    const n = Number(jours.trim() || NaN);
    const r = await A.compterPurgeAppels(n);
    if (r.ok) setAPurger({ jours: n, n: r.n }); else setRefus(r.refus);
  });
  const purger = () => lancer(async () => {
    if (!aPurger) return;
    const fd = new FormData(); fd.set('jours', String(aPurger.jours));
    setAPurger(null);
    suite(await A.purgerAppelsExternes(null, fd));
  });

  const vus = appels.filter((p) => filtre === 'tous' || (filtre === 'inconnue' ? p.idAcces === null : p.idAcces === filtre)).slice(0, 50);
  const pastille = (id: typeof filtre, libelle: string) => (
    <button key={String(id)} type="button" aria-pressed={filtre === id} onClick={() => setFiltre(id)}
      className={'min-h-11 rounded-full border px-4 text-[15px] font-semibold ' + (filtre === id ? 'border-ia-marine bg-ia-marine text-white' : 'border-ia-bord bg-white text-ia-titre')}>{libelle}</button>
  );

  return (
    <>
      {message && <p role="status" className="m-0 rounded-ia border border-statut-ok-texte/30 bg-statut-ok-fond p-4 font-semibold text-statut-ok-texte">{message}</p>}

      {cree && (
        <section role="status" aria-label={'Clé de l’accès ' + cree.nom} className="deplie flex flex-col gap-4 rounded-ia border border-statut-ok-texte/30 bg-statut-ok-fond p-5">
          <div className="flex flex-col gap-1">
            <h3 className="m-0 text-[19px] font-bold text-statut-ok-texte">L’accès « {cree.nom} » est créé</h3>
            <p className="m-0 text-ia-titre">Copiez cette clé maintenant : elle ne sera plus jamais affichée. Si elle est perdue, coupez cet accès et créez-en un autre.</p>
          </div>
          <div className="flex flex-col gap-2 rounded-ia bg-white p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4"><span className="text-sm text-ia-doux">Clé</span><Copier texte={cree.cle} libelle="Je copie la clé" /></div>
            <span className="break-all font-mono text-[17px] font-semibold text-ia-titre">{cree.cle}</span>
          </div>
          <div className="flex flex-col gap-3 rounded-ia bg-white p-4">
            <b>Prêt à coller, avec la clé déjà dedans</b>
            <Exemples base={doc.base} cle={cree.cle} />
          </div>
          <button type="button" className="btn-secondaire self-start" onClick={() => setCree(null)}>J’ai copié la clé, je ferme</button>
        </section>
      )}

      <div className="carte gap-4">
        <EnteteBloc titre="Les outils branchés" phrase="Un accès par outil. Chaque accès lit tout le référentiel, sans jamais pouvoir le modifier. Un accès coupé est refusé tout de suite." />
        <div className="border-t border-ia-gris pt-4">
          {acces.length === 0 ? <p className="m-0">Aucun outil n’est branché pour l’instant.</p> : (
            <ul className="m-0 flex list-none flex-col divide-y divide-ia-bord p-0">
              {acces.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                  <span className="flex min-w-0 flex-col"><span className="font-semibold">{a.nom}</span><span className="text-sm text-ia-doux">Clé <span className="font-mono">{a.prefixe}…</span> · {a.vu}</span></span>
                  <span className="flex flex-wrap items-center gap-3">
                    <StatusBadge ton={a.actif ? 'ok' : 'ko'}>{a.actif ? 'Actif' : 'Coupé'}</StatusBadge>
                    <button type="button" className="btn-secondaire" disabled={enCours} onClick={() => basculer(a)}>{a.actif ? 'Je coupe cet accès' : 'Je réactive cet accès'}</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {ajout ? (
          <form className="deplie flex flex-col gap-4 rounded-ia border border-ia-marine/30 bg-ia-fond p-5" onSubmit={(e) => { e.preventDefault(); creer(); }} noValidate>
            <label className="champ" htmlFor="f-acces-nom">
              <span data-libelle>Nom de l’outil<span aria-hidden="true" className="text-ia-orange-texte"> *</span></span>
              <small>Par exemple « Echo », « Claude » ou « Tableau de bord Excel ». Il sert à le reconnaître dans l’historique.</small>
              <input id="f-acces-nom" className="saisie" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={60} autoFocus />
            </label>
            <div className="flex flex-wrap items-center gap-4">
              <button type="submit" className="btn-principal" disabled={enCours}>{enCours ? 'Un instant…' : 'Je crée cet accès'}</button>
              <button type="button" className="btn-lien" onClick={() => { setAjout(false); setNom(''); }}>J’annule</button>
            </div>
          </form>
        ) : <button type="button" className="btn-principal self-start" onClick={() => { setAjout(true); setMessage(null); }}>Je crée un accès</button>}
      </div>

      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        <CollapsibleCard entete={<EnteteBloc titre="Comment se brancher" phrase="Les adresses, la clé et des exemples à copier, pour un logiciel (API) ou un assistant IA (MCP)." />} detail={
          <div className="flex flex-col gap-5 pt-2">
            <dl className="m-0 grid grid-cols-1 gap-3 lg:grid-cols-2">
              {[['Adresse pour un logiciel (API)', doc.base + '/api/v1'], ['Adresse pour un assistant IA (MCP)', doc.base + '/api/mcp']].map(([l, v]) => (
                <div key={l} className="flex flex-col gap-1 rounded-ia bg-ia-fond p-4">
                  <dt className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm text-ia-doux">{l}<Copier texte={v} /></dt>
                  <dd className="m-0 break-all font-mono text-[16px] font-semibold text-ia-titre">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="m-0">L’outil envoie sa clé à chaque appel, dans l’en-tête <span className="break-all font-mono">Authorization: Bearer {CLE}</span>. La clé est donnée une seule fois, à la création de l’accès.</p>
            <div className="flex flex-col gap-2">
              <b>Ce qu’un logiciel peut lire (API)</b>
              <ul className="m-0 flex list-none flex-col divide-y divide-ia-bord p-0">
                {doc.routes.map((r) => <li key={r.chemin} className="flex flex-col gap-0.5 py-2.5"><span className="break-all font-mono font-semibold">{r.chemin}</span><span className="text-ia-doux">{r.renvoie}</span></li>)}
              </ul>
            </div>
            <div className="flex flex-col gap-2">
              <b>Ce qu’un assistant IA peut demander (MCP)</b>
              <ul className="m-0 flex list-none flex-col divide-y divide-ia-bord p-0">
                {doc.outils.map((o) => <li key={o.nom} className="flex flex-col gap-0.5 py-2.5"><span className="break-all font-mono font-semibold">{o.nom}</span><span className="text-ia-doux">{o.description}</span></li>)}
              </ul>
            </div>
            <div className="flex flex-col gap-3"><b>Exemples à copier</b><Exemples base={doc.base} cle={CLE} /></div>
            <div className="flex flex-col gap-2">
              <b>Les réponses</b>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                <li><span className="font-mono font-semibold">200</span> · la lecture a réussi.</li>
                <li><span className="font-mono font-semibold">401</span> · clé absente, fausse, ou accès coupé.</li>
                <li><span className="font-mono font-semibold">404</span> · ce centre, cette société ou cette personne n’existe pas.</li>
              </ul>
            </div>
          </div>} />
      </ul>

      <div className="carte gap-4">
        <EnteteBloc titre="Historique des appels" phrase="Les 50 derniers appels, réussis ou refusés. Un appel refusé avec une clé inconnue peut signaler une tentative d’accès." />
        <div className="flex flex-wrap gap-2 border-t border-ia-gris pt-4" role="group" aria-label="Filtrer par outil">
          {pastille('tous', 'Tous')}
          {acces.map((a) => pastille(a.id, a.nom))}
          {pastille('inconnue', 'Clé inconnue')}
        </div>
        {vus.length === 0 ? <p className="m-0">Aucun appel à afficher.</p> : (
          <ul className="m-0 flex list-none flex-col divide-y divide-ia-bord p-0">
            {vus.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 first:pt-0 last:pb-0">
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold">{p.acces ?? 'Clé inconnue'} · <span className="break-all font-mono font-normal">{p.cible}</span></span>
                  <span className="text-sm text-ia-doux">{p.quand} · {p.porte === 'mcp' ? 'assistant IA (MCP)' : 'logiciel (API)'}{p.ip ? ' · adresse ' + p.ip : ''}</span>
                </span>
                <StatusBadge ton={p.reussi ? 'ok' : 'ko'}>{(p.reussi ? 'Réussi' : 'Refusé') + ' · ' + p.statut}</StatusBadge>
              </li>
            ))}
          </ul>
        )}
        <form className="flex flex-wrap items-end gap-4 border-t border-ia-gris pt-4" onSubmit={(e) => { e.preventDefault(); preparerPurge(); }} noValidate>
          <label className="champ max-w-[260px]" htmlFor="f-purge-jours">
            <span data-libelle>Vider l’historique de plus de… (jours)</span>
            <input id="f-purge-jours" className="saisie" inputMode="numeric" value={jours} onChange={(e) => setJours(e.target.value)} />
          </label>
          <button type="submit" className="btn-secondaire" disabled={enCours}>Je vide l’ancien historique</button>
        </form>
      </div>

      {aPurger && <Confirmation n={aPurger.n} jours={aPurger.jours} onOui={purger} onNon={() => setAPurger(null)} />}
      {refus && <Dialogue titre="Ce n’est pas encore enregistré" raison={refus} onFermer={() => setRefus(null)} />}
    </>
  );
}

/** Avant d'effacer : on annonce combien de lignes partent, et que c'est définitif. */
function Confirmation({ n, jours, onOui, onNon }: { n: number; jours: number; onOui: () => void; onNon: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const j = jours > 1 ? jours + ' jours' : '1 jour';
  return (
    <dialog ref={ref} onClose={onNon} aria-labelledby="dlg-purge" className="m-auto w-[min(520px,calc(100%-32px))] rounded-hero border-0 p-0 shadow-ia backdrop:bg-ia-titre/40">
      <div className="flex flex-col gap-4 border-t-4 border-ia-orange p-6">
        <h2 id="dlg-purge" className="m-0 text-[22px] font-bold">Vider l’ancien historique ?</h2>
        {n === 0 ? <p className="m-0 text-ia-titre">Aucun appel de plus de {j}. Il n’y a rien à effacer.</p>
          : <p className="m-0 text-ia-titre">{n === 1 ? 'Un appel' : n + ' appels'} de plus de {j} {n === 1 ? 'sera effacé' : 'seront effacés'}. Cette action est définitive.</p>}
        <div className="flex flex-wrap items-center gap-4">
          {n > 0 && <button type="button" className="btn-principal" onClick={onOui}>J’efface {n === 1 ? 'cet appel' : 'ces ' + n + ' appels'}</button>}
          <button type="button" className="btn-lien" autoFocus onClick={() => ref.current?.close()}>{n > 0 ? 'J’annule' : 'Je ferme'}</button>
        </div>
      </div>
    </dialog>
  );
}
