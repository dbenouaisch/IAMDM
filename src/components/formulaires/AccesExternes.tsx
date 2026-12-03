'use client';
/**
 * Administration › Accès externes : les outils autorisés à lire le référentiel (API et MCP).
 * 1. les accès (créer, couper, réactiver) ; 2. comment se brancher ; 3. l'historique des appels et sa purge.
 * La clé n'est donnée qu'une fois par le serveur, à la création. L'écran la garde dans l'onglet du navigateur (sessionStorage),
 * dans un encart repliable, pour refaire le branchement plus tard ; elle disparaît à la fermeture de l'onglet ou sur demande.
 */
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Dialogue } from '../ui/Dialogue';
import { StatusBadge } from '../ui/StatusBadge';
import { CollapsibleCard } from '../ui/CollapsibleCard';
import * as A from '@/app/actions';

export type AccesVue = { id: number; nom: string; type: string; prefixe: string; actif: boolean; vu: string };
export type AppelVue = { id: number; quand: string; idAcces: number | null; acces: string | null; porte: string; cible: string; reussi: boolean; statut: number; ip: string | null };
type Doc = { base: string; routes: { chemin: string; renvoie: string }[]; outils: { nom: string; description: string }[] };
const CLE = '<votre clé>';
type Gardee = { nom: string; cle: string };
const GARDE = 'mdm-cles-creees';
const PURGE_DEFAUT = 60;

/** Une étape d'un pas-à-pas : où l'on est (logiciel, fenêtre), ce qu'on y fait, et au besoin le texte à copier. */
type Etape = { ou: string; quoi: string; code?: string; copie?: string };
type Guide = { titre: string; pour: string; etapes: Etape[]; ensuite?: string };
const TERMINAL = 'Sur Mac : appuyez sur Cmd + Espace, tapez « Terminal », puis Entrée. Sur Windows : appuyez sur la touche Windows, tapez « cmd », puis Entrée. Une fenêtre où l’on tape du texte s’ouvre.';

/** Les pas-à-pas, avec la clé donnée (ou un texte à remplacer quand elle n'est plus affichée). */
const guides = (base: string, cle: string): Guide[] => {
  const aRemplacer = cle === CLE ? ' Remplacez ensuite « ' + CLE + ' » par la clé de l’accès.' : '';
  return [
    { titre: 'Vérifier que la clé fonctionne', pour: 'Un essai de 1 minute, sur n’importe quel ordinateur. À faire en premier.', etapes: [
      { ou: 'Sur votre ordinateur', quoi: 'Ouvrez le terminal. ' + TERMINAL },
      { ou: 'Sur cette page', quoi: 'Cliquez sur « Je copie » à droite de la ligne ci-dessous.' + aRemplacer, code: 'curl -H "Authorization: Bearer ' + cle + '" ' + base + '/api/v1/centres' },
      { ou: 'Dans le terminal', quoi: 'Collez la ligne (Cmd + V sur Mac, Ctrl + V sur Windows), puis appuyez sur Entrée.' },
      { ou: 'Dans le terminal', quoi: 'Lisez la réponse. Si un long texte commençant par {"donnees": s’affiche, la clé fonctionne. Si vous lisez « Clé absente ou refusée », la clé est mal copiée ou l’accès est coupé.' },
    ] },
    { titre: 'Brancher Claude Code', pour: 'L’assistant Claude installé sur un ordinateur (application Claude, onglet Code, ou commande « claude »).', etapes: [
      { ou: 'Sur l’ordinateur où Claude Code est installé', quoi: 'Ouvrez le terminal. ' + TERMINAL },
      { ou: 'Sur cette page', quoi: 'Cliquez sur « Je copie » à droite de la ligne ci-dessous.' + aRemplacer, code: 'claude mcp add --transport http referentiel ' + base + '/api/mcp --header "Authorization: Bearer ' + cle + '"' },
      { ou: 'Dans le terminal', quoi: 'Collez la ligne (Cmd + V sur Mac, Ctrl + V sur Windows), puis appuyez sur Entrée. Une ligne confirme que « referentiel » est ajouté.' },
      { ou: 'Dans Claude Code', quoi: 'Ouvrez une nouvelle conversation : le branchement n’est pris en compte que dans les conversations ouvertes après.' },
      { ou: 'Dans Claude Code', quoi: 'Écrivez par exemple : « Cherche le centre de Chelles dans le référentiel ». Claude doit répondre avec la fiche du centre.' },
    ], ensuite: 'À refaire sur chaque ordinateur où Claude Code doit lire le référentiel.' },
    { titre: 'Brancher un autre assistant ou agent (Echo…)', pour: 'Pour la personne qui règle cet outil : elle a besoin de trois informations.', etapes: [
      { ou: 'Dans l’outil, à l’écran des connexions « MCP »', quoi: 'Ajoutez un serveur MCP et choisissez le type « HTTP » (parfois écrit « Streamable HTTP »).' },
      { ou: 'Dans le champ « Adresse » ou « URL »', quoi: 'Collez cette adresse.', code: base + '/api/mcp' },
      { ou: 'Dans la partie « En-têtes » ou « Headers »', quoi: 'Ajoutez un en-tête. Son nom :', code: 'Authorization' },
      { ou: 'Dans la valeur de cet en-tête', quoi: 'Collez ce texte, le mot Bearer compris.' + aRemplacer, code: 'Bearer ' + cle },
      { ou: 'Dans l’outil', quoi: 'Enregistrez, puis demandez-lui la liste des centres pour vérifier.' },
    ] },
    { titre: 'Lire les centres dans Excel', pour: 'Excel pour Windows. Le tableau se remet à jour d’un clic.', etapes: [
      { ou: 'Dans Excel', quoi: 'Ouvrez un classeur vide. En haut, cliquez sur l’onglet « Données », puis sur le bouton « À partir du web ».' },
      { ou: 'Dans la fenêtre « À partir du web »', quoi: 'Cochez « Avancé ». Dans la première case « Parties de l’URL », collez cette adresse.', code: base + '/api/v1/centres' },
      { ou: 'Plus bas, sous « Paramètres d’en-tête de requête HTTP »', quoi: 'Dans la case de gauche, tapez ce nom.', code: 'Authorization' },
      { ou: 'Dans la case de droite, sur la même ligne', quoi: 'Collez ce texte, le mot Bearer compris.' + aRemplacer + ' Puis cliquez sur « OK ».', code: 'Bearer ' + cle },
      { ou: 'Si Excel demande comment se connecter', quoi: 'Choisissez « Anonyme », puis cliquez sur « Se connecter ».' },
      { ou: 'Dans la fenêtre « Éditeur Power Query » qui s’ouvre', quoi: 'Cliquez sur le mot « List » à côté de « donnees », puis sur « Vers la table » et « OK ». Cliquez ensuite sur les deux petites flèches en haut de la colonne, puis « OK », pour afficher les colonnes.' },
      { ou: 'En haut à gauche de cette fenêtre', quoi: 'Cliquez sur « Fermer et charger ». Les centres apparaissent dans la feuille.' },
    ], ensuite: 'Pour mettre à jour plus tard : onglet « Données », bouton « Actualiser tout ».' },
  ];
};

function Copier({ texte, libelle = 'Je copie' }: { texte: string; libelle?: string }) {
  const [fait, setFait] = useState(false);
  return <button type="button" aria-live="polite" className="btn-lien shrink-0" onClick={async () => { try { await navigator.clipboard.writeText(texte); setFait(true); setTimeout(() => setFait(false), 2500); } catch { setFait(false); } }}>{fait ? 'Copié' : libelle}</button>;
}
function Code({ children }: { children: string }) {
  return <code className="block whitespace-pre-wrap break-all rounded-ia bg-ia-fond p-3 font-mono text-[15px] text-ia-titre">{children}</code>;
}
/** Les pas-à-pas, un par outil, repliés : on n'ouvre que celui dont on a besoin. */
function Guides({ base, cle, liste }: { base: string; cle: string; liste?: Guide[] }) {
  return (
    <div className="flex flex-col gap-3">
      {(liste ?? guides(base, cle)).map((g) => (
        <details key={g.titre} className="rounded-ia border border-ia-bord bg-white">
          <summary className="flex min-h-11 cursor-pointer flex-col gap-0.5 p-4"><b className="text-[17px]">{g.titre}</b><span className="text-ia-doux">{g.pour}</span></summary>
          <ol className="m-0 flex list-none flex-col gap-4 border-t border-ia-bord p-4">
            {g.etapes.map((e, i) => (
              <li key={i} className="flex gap-3">
                <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ia-marine font-bold text-white">{i + 1}</span>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span><span className="sr-only">Étape {i + 1}. </span><b>{e.ou}.</b> {e.quoi}</span>
                  {e.code && <div className="flex flex-wrap items-start gap-x-4 gap-y-1"><div className="min-w-0 flex-1"><Code>{e.code}</Code></div><Copier texte={e.code} /></div>}
                </div>
              </li>
            ))}
          </ol>
          {g.ensuite && <p className="m-0 border-t border-ia-bord p-4 text-ia-doux">{g.ensuite}</p>}
        </details>
      ))}
    </div>
  );
}
/** Une partie de l'onglet : un numéro, un titre, une phrase qui dit à quoi elle sert. */
function Partie({ n, id, titre, phrase, action, children }: { n: number; id: string; titre: string; phrase: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={id + '-t'} className="carte scroll-mt-28 gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 gap-3">
          <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ia-orange font-bold text-white">{n}</span>
          <div className="flex min-w-0 flex-col gap-1"><h3 id={id + '-t'} className="m-0 text-[19px] font-bold"><span className="sr-only">Partie {n}. </span>{titre}</h3><p className="m-0 text-ia-doux">{phrase}</p></div>
        </div>
        {action}
      </div>
      <div className="flex flex-col gap-4 border-t border-ia-gris pt-4">{children}</div>
    </section>
  );
}

/** Pas-à-pas OAuth : ChatGPT et l'application Claude (Cowork compris). Seule l'adresse du MCP est à coller. */
function OauthGuides({ adresse }: { adresse: string }) {
  const autoriser: Etape = { ou: 'Sur la page du référentiel qui s’ouvre', quoi: 'Connectez-vous avec votre compte administrateur si on vous le demande, vérifiez le nom de l’outil, puis cliquez sur « J’autorise ». Vous revenez dans l’outil.' };
  const liste: Guide[] = [
    { titre: 'Brancher l’application Claude (et Cowork)', pour: 'Claude sur ordinateur ou sur claude.ai. Le connecteur sert ensuite aussi dans Cowork.', etapes: [
      { ou: 'Dans l’application Claude', quoi: 'Cliquez sur votre nom en bas à gauche, puis sur « Paramètres », puis sur « Connecteurs ».' },
      { ou: 'Dans « Connecteurs »', quoi: 'Cliquez sur « Ajouter un connecteur personnalisé ».' },
      { ou: 'Dans la fenêtre qui s’ouvre', quoi: 'Nom : « Référentiel Idéal Audition ». Adresse : collez celle-ci. Laissez vides les options avancées, puis cliquez sur « Ajouter ».', code: adresse },
      { ou: 'Dans la liste des connecteurs', quoi: 'Cliquez sur « Connecter » à côté du référentiel.' },
      autoriser,
      { ou: 'Dans une conversation Claude ou Cowork', quoi: 'Activez le référentiel dans le menu des outils (bouton « + » ou icône des connecteurs), puis demandez par exemple : « Qui est le gérant du centre de Chelles ? ».' },
    ], ensuite: 'Compte d’équipe ou d’entreprise : seul le propriétaire de l’organisation peut ajouter un connecteur personnalisé. Les noms des menus peuvent changer légèrement selon la version de Claude.' },
    { titre: 'Brancher ChatGPT', pour: 'ChatGPT sur ordinateur ou sur chatgpt.com.', etapes: [
      { ou: 'Dans ChatGPT', quoi: 'Cliquez sur votre nom en bas à gauche, puis sur « Paramètres », puis sur « Applications et connecteurs ».' },
      { ou: 'Dans « Paramètres avancés »', quoi: 'Activez le « Mode développeur » : il permet d’ajouter un connecteur personnalisé.' },
      { ou: 'De retour dans « Applications et connecteurs »', quoi: 'Cliquez sur « Créer ». Nom : « Référentiel Idéal Audition ». Adresse du serveur MCP : collez celle-ci. Authentification : « OAuth ». Cochez que vous faites confiance à cette application, puis cliquez sur « Créer ».', code: adresse },
      autoriser,
      { ou: 'Dans une conversation ChatGPT', quoi: 'Cliquez sur « + », choisissez le référentiel, puis posez votre question.' },
    ], ensuite: 'Selon l’abonnement, le mode développeur est réservé à certaines offres ou à l’administrateur de l’espace de travail. Les noms des menus peuvent changer selon la version de ChatGPT.' },
  ];
  return <Guides base="" cle="" liste={liste} />;
}

function EnteteBloc({ titre, phrase }: { titre: string; phrase: string }) {
  return <div className="flex flex-col gap-1"><h3 className="m-0 text-[19px] font-bold">{titre}</h3><p className="m-0 text-ia-doux">{phrase}</p></div>;
}

export function AccesExternes({ acces, appels, doc }: { acces: AccesVue[]; appels: AppelVue[]; doc: Doc }) {
  const router = useRouter();
  const [enCours, lancer] = useTransition();
  const [ajout, setAjout] = useState(false);
  const [nom, setNom] = useState('');
  /** Clés créées pendant cette visite : gardées dans l'onglet du navigateur (jamais en base), jusqu'à sa fermeture ou jusqu'à « J'efface ». */
  const [gardees, setGardees] = useState<Gardee[]>([]);
  const [ouverte, setOuverte] = useState<string | null>(null);
  const encart = useRef<HTMLElement>(null);
  useEffect(() => { try { setGardees(JSON.parse(sessionStorage.getItem(GARDE) ?? '[]')); } catch { /* rien de gardé */ } }, []);
  const garder = (l: Gardee[]) => { setGardees(l); try { l.length ? sessionStorage.setItem(GARDE, JSON.stringify(l)) : sessionStorage.removeItem(GARDE); } catch { /* navigation privée : gardé le temps de la page */ } };
  useEffect(() => { if (ouverte) encart.current?.focus(); }, [ouverte]);
  const [refus, setRefus] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<number | 'tous' | 'inconnue'>('tous');
  const [jours, setJours] = useState(String(PURGE_DEFAUT));
  const [aPurger, setAPurger] = useState<{ jours: number; n: number } | null>(null);
  const [aRenouveler, setARenouveler] = useState<AccesVue | null>(null);

  const suite = (r: A.Resultat) => { if (r.ok) { setMessage(r.message); router.refresh(); } else setRefus(r.refus); };
  const creer = () => lancer(async () => {
    const fd = new FormData(); fd.set('nom', nom);
    const r = await A.creerAccesExterne(null, fd);
    if (r.ok && r.cle) { const n = r.nom ?? nom; garder([...gardees.filter((g) => g.nom !== n), { nom: n, cle: r.cle }]); setOuverte(n); setAjout(false); setNom(''); setMessage(null); router.refresh(); } else if (!r.ok) setRefus(r.refus);
  });
  const basculer = (a: AccesVue) => lancer(async () => {
    const fd = new FormData(); fd.set('id', String(a.id)); fd.set('actif', a.actif ? 'non' : 'oui');
    suite(await A.changerEtatAccesExterne(null, fd));
  });
  const renouveler = () => lancer(async () => {
    const a = aRenouveler; if (!a) return;
    setARenouveler(null);
    const fd = new FormData(); fd.set('id', String(a.id));
    const r = await A.renouvelerCleAccesExterne(null, fd);
    if (r.ok && r.cle) { const n = r.nom ?? a.nom; garder([...gardees.filter((g) => g.nom !== n), { nom: n, cle: r.cle }]); setOuverte(n); setMessage(r.message); router.refresh(); } else if (!r.ok) setRefus(r.refus);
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

  const enLigne = /^https:\/\//.test(doc.base) && !/^https:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(doc.base);
  return (
    <>
      {message && <p role="status" className="m-0 rounded-ia border border-statut-ok-texte/30 bg-statut-ok-fond p-4 font-semibold text-statut-ok-texte">{message}</p>}

      {gardees.map((g) => {
        const ouvert = ouverte === g.nom, id = 'cle-' + g.nom.replace(/[^a-zA-Z0-9]/g, '-');
        return (
          <section key={g.nom} ref={ouvert ? encart : undefined} tabIndex={-1} aria-label={'Clé de l’accès ' + g.nom} className="flex flex-col gap-4 rounded-ia border border-statut-ok-texte/30 bg-statut-ok-fond p-5 outline-none">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex min-w-0 flex-col gap-1">
                <h3 className="m-0 text-[19px] font-bold text-statut-ok-texte">Clé de l’accès « {g.nom} »</h3>
                <p className="m-0 text-ia-titre">{ouvert ? 'Copiez-la et suivez le pas-à-pas de votre outil. Vous pouvez réduire cet encart et y revenir plus tard.' : 'Gardée sur cet écran pour brancher un autre ordinateur ou refaire l’opération.'}</p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                {!ouvert && <Copier texte={g.cle} libelle="Je copie la clé" />}
                <button type="button" className="btn-secondaire" aria-expanded={ouvert} aria-controls={id} onClick={() => setOuverte(ouvert ? null : g.nom)}>{ouvert ? 'Réduire' : 'Voir le détail'}</button>
              </div>
            </div>
            {ouvert && (
              <div id={id} className="deplie flex flex-col gap-4">
                <div className="flex flex-col gap-2 rounded-ia bg-white p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4"><span className="text-sm text-ia-doux">Clé</span><Copier texte={g.cle} libelle="Je copie la clé" /></div>
                  <span className="break-all font-mono text-[17px] font-semibold text-ia-titre">{g.cle}</span>
                </div>
                <div className="flex flex-col gap-3 rounded-ia bg-white p-4">
                  <div className="flex flex-col gap-1"><b>Et maintenant ? Choisissez votre outil</b><span className="text-ia-doux">Chaque pas-à-pas dit où cliquer et quoi coller. La clé y est déjà inscrite : il n’y a rien à retaper.</span></div>
                  <Guides base={doc.base} cle={g.cle} />
                </div>
                <div className="flex flex-col gap-2 rounded-ia bg-white p-4">
                  <b>Où est gardée cette clé ?</b>
                  <span className="text-ia-doux">Seulement dans cet onglet de votre navigateur, jusqu’à ce que vous le fermiez. Le référentiel, lui, ne la garde pas : une fois effacée d’ici, elle ne pourra plus être affichée. Plus tard, « Je renouvelle la clé » en donne une nouvelle.</span>
                  <button type="button" className="btn-lien self-start" onClick={() => { garder(gardees.filter((x) => x.nom !== g.nom)); setOuverte(null); }}>J’ai fini, j’efface la clé de cet écran</button>
                </div>
              </div>
            )}
          </section>
        );
      })}

      <section aria-labelledby="t-deux-facons" className="flex flex-col gap-3">
        <h3 id="t-deux-facons" className="m-0 text-[19px] font-bold">Deux façons de brancher un outil</h3>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <a href="#p-cle" className="carte gap-2 no-underline hover:border-ia-marine">
            <StatusBadge>Avec une clé</StatusBadge>
            <b className="text-[17px] text-ia-titre">Claude Code, Echo, Excel, un logiciel</b>
            <span className="text-ia-doux">Vous créez une clé ici, puis vous la collez dans l’outil. Marche aussi sur le réseau du bureau.</span>
            <span className="font-semibold text-ia-marine">Voir la partie 2 →</span>
          </a>
          <a href="#p-oauth" className="carte gap-2 no-underline hover:border-ia-marine">
            <StatusBadge>Par connexion (OAuth)</StatusBadge>
            <b className="text-[17px] text-ia-titre">ChatGPT, Claude (application, Cowork)</b>
            <span className="text-ia-doux">Vous donnez l’adresse à l’outil, puis vous cliquez « J’autorise » sur une page du référentiel. Aucune clé à copier.</span>
            <span className="font-semibold text-ia-marine">Voir la partie 3 →</span>
          </a>
        </div>
      </section>

      <Partie n={1} id="p-outils" titre="Les outils branchés" phrase="Chaque outil a son propre accès. Il lit tout le référentiel, sans jamais pouvoir le modifier. Couper un accès le bloque tout de suite."
        action={<button type="button" className="btn-principal" onClick={() => { setAjout(true); setMessage(null); }}>Je crée une clé</button>}>
        {acces.length === 0 ? <p className="m-0">Aucun outil n’est branché pour l’instant. Commencez par choisir votre outil dans la partie 2 ou 3.</p> : (
          <ul className="m-0 flex list-none flex-col divide-y divide-ia-bord p-0">
            {acces.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-semibold">{a.nom}</span>
                  <span className="text-sm text-ia-doux">{a.type === 'oauth' ? 'Branché par connexion (OAuth)' : <>Branché avec une clé <span className="font-mono">{a.prefixe}…</span></>} · {a.vu}</span>
                </span>
                <span className="flex flex-wrap items-center gap-3">
                  <StatusBadge ton={a.actif ? 'ok' : 'ko'}>{a.actif ? 'Actif' : 'Coupé'}</StatusBadge>
                  {a.type !== 'oauth' && <button type="button" className="btn-secondaire" disabled={enCours} onClick={() => { setMessage(null); setARenouveler(a); }}>Je renouvelle la clé</button>}
                  <button type="button" className="btn-secondaire" disabled={enCours} onClick={() => basculer(a)}>{a.actif ? 'Je coupe cet accès' : 'Je réactive cet accès'}</button>
                </span>
              </li>
            ))}
          </ul>
        )}
        {ajout && (
          <form className="deplie flex flex-col gap-4 rounded-ia border border-ia-marine/30 bg-ia-fond p-5" onSubmit={(e) => { e.preventDefault(); creer(); }} noValidate>
            <label className="champ" htmlFor="f-acces-nom">
              <span data-libelle>Nom de l’outil<span aria-hidden="true" className="text-ia-orange-texte"> *</span></span>
              <small>Par exemple « Echo », « Claude Code de Dan » ou « Tableau de bord Excel ». Il sert à le reconnaître dans la liste et dans l’historique.</small>
              <input id="f-acces-nom" className="saisie" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={60} autoFocus />
            </label>
            <div className="flex flex-wrap items-center gap-4">
              <button type="submit" className="btn-principal" disabled={enCours}>{enCours ? 'Un instant…' : 'Je crée cette clé'}</button>
              <button type="button" className="btn-lien" onClick={() => { setAjout(false); setNom(''); }}>J’annule</button>
            </div>
          </form>
        )}
      </Partie>

      <Partie n={2} id="p-cle" titre="Brancher un outil avec une clé" phrase="Pour Claude Code, Echo, Excel ou un logiciel. Créez d’abord une clé (partie 1), puis suivez le pas-à-pas de votre outil.">
        <p className="m-0 rounded-ia bg-ia-fond p-4">La clé n’est montrée qu’une fois, juste après sa création, avec ces mêmes pas-à-pas déjà remplis. Ici, remplacez « {CLE} » par votre clé. Clé perdue : « Je renouvelle la clé » dans la partie 1.</p>
        <Guides base={doc.base} cle={CLE} />
      </Partie>

      <Partie n={3} id="p-oauth" titre="Brancher ChatGPT ou Claude (connexion OAuth)" phrase="Pour les assistants qui travaillent depuis internet : ChatGPT, l’application Claude et Cowork. Rien à copier sauf une adresse.">
        {enLigne ? (
          <p className="m-0 rounded-ia border border-statut-ok-texte/30 bg-statut-ok-fond p-4"><b>Prêt.</b> Le référentiel est publié à l’adresse <span className="break-all font-mono">{doc.base}</span>. Les assistants pourront le joindre si cette adresse est ouverte sur internet.</p>
        ) : (
          <p className="m-0 rounded-ia border border-statut-alerte-texte/30 bg-statut-alerte-fond p-4"><b>Pas encore possible depuis cette adresse.</b> Vous êtes sur <span className="break-all font-mono">{doc.base}</span>, une adresse du réseau du bureau : ChatGPT et Claude travaillent depuis internet et ne peuvent pas la joindre. Il faut d’abord publier le référentiel sous un nom de domaine (tunnel ou serveur OVH). Les pas-à-pas ci-dessous serviront à ce moment-là.</p>
        )}
        <OauthGuides adresse={doc.base + '/api/mcp'} />
      </Partie>

      <Partie n={4} id="p-historique" titre="Surveiller : qui a lu quoi" phrase="Chaque lecture faite par un outil est notée ici, réussie ou refusée. Un refus avec une « clé inconnue » peut signaler quelqu’un qui essaie d’entrer.">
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
      </Partie>

      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        <CollapsibleCard entete={<EnteteBloc titre="Fiche technique" phrase="Pour la personne qui programme un outil : les adresses, ce que chacune rend, les codes de réponse." />} detail={
          <div className="flex flex-col gap-5 pt-2">
            <dl className="m-0 grid grid-cols-1 gap-3 lg:grid-cols-2">
              {[['Adresse pour un logiciel (API)', doc.base + '/api/v1'], ['Adresse pour un assistant IA (MCP)', doc.base + '/api/mcp']].map(([l, v]) => (
                <div key={l} className="flex flex-col gap-1 rounded-ia bg-ia-fond p-4">
                  <dt className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm text-ia-doux">{l}<Copier texte={v} /></dt>
                  <dd className="m-0 break-all font-mono text-[16px] font-semibold text-ia-titre">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="m-0">Avec une clé : en-tête <span className="break-all font-mono">Authorization: Bearer {CLE}</span>. Par OAuth : découverte à <span className="break-all font-mono">{doc.base}/.well-known/oauth-authorization-server</span>, enregistrement automatique, code + PKCE S256.</p>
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
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              <li><span className="font-mono font-semibold">200</span> · la lecture a réussi.</li>
              <li><span className="font-mono font-semibold">401</span> · clé ou jeton absent, faux, ou accès coupé.</li>
              <li><span className="font-mono font-semibold">404</span> · ce centre, cette société ou cette personne n’existe pas.</li>
            </ul>
          </div>} />
      </ul>

      {aRenouveler && <Question titre={'Renouveler la clé de « ' + aRenouveler.nom + ' » ?'} oui="Je renouvelle la clé" onOui={renouveler} onNon={() => setARenouveler(null)}
        texte={'Une nouvelle clé va s’afficher, avec les pas-à-pas déjà remplis. L’ancienne clé (' + aRenouveler.prefixe + '…) cessera de fonctionner tout de suite : l’outil qui l’utilise devra être rebranché avec la nouvelle.' + (aRenouveler.actif ? '' : ' Cet accès est coupé : la nouvelle clé ne marchera qu’après « Je réactive cet accès ».')} />}
      {aPurger && <Confirmation n={aPurger.n} jours={aPurger.jours} onOui={purger} onNon={() => setAPurger(null)} />}
      {refus && <Dialogue titre="Ce n’est pas encore enregistré" raison={refus} onFermer={() => setRefus(null)} />}
    </>
  );
}

/** Une question à confirmer avant une action qui ne se défait pas (renouveler une clé). */
function Question({ titre, texte, oui, onOui, onNon }: { titre: string; texte: string; oui: string; onOui: () => void; onNon: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onNon} aria-labelledby="dlg-question" className="m-auto w-[min(520px,calc(100%-32px))] rounded-hero border-0 p-0 shadow-ia backdrop:bg-ia-titre/40">
      <div className="flex flex-col gap-4 border-t-4 border-ia-orange p-6">
        <h2 id="dlg-question" className="m-0 text-[22px] font-bold">{titre}</h2>
        <p className="m-0 text-ia-titre">{texte}</p>
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" className="btn-principal" onClick={onOui}>{oui}</button>
          <button type="button" className="btn-lien" autoFocus onClick={() => ref.current?.close()}>J’annule</button>
        </div>
      </div>
    </dialog>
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
