'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Formulaire, Champ, Case, ChampMotDePasse } from './Formulaire';
import { Dialogue } from '../ui/Dialogue';
import { StatusBadge } from '../ui/StatusBadge';
import * as A from '@/app/actions';
import type { TableExport } from '@/lib/serveur/tables-export';
import { ROLES, INFO_ROLES, type Role } from '@/lib/roles';

type Apercu = Extract<Awaited<ReturnType<typeof A.previsualiserImport>>, { ok: true }>;

/** Mise à jour par fichier Excel : 1. je dépose, 2. je vérifie les différences, 3. je confirme. */
export function ImportExcel() {
  const [apercu, setApercu] = useState<Apercu | null>(null);
  const [refus, setRefus] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [enCours, lancer] = useTransition();
  const routeur = useRouter();
  const valides = apercu?.changements.filter((c) => !c.erreurs.length) ?? [];
  return (
    <div className="flex flex-col gap-4">
      {message && <p role="status" className="m-0 rounded-ia bg-statut-ok-fond p-4 font-semibold text-statut-ok-texte">{message}</p>}
      {!apercu ? (
        <form className="flex flex-col gap-4" action={(fd) => lancer(async () => { setMessage(null); const r = await A.previsualiserImport(fd); if (r.ok) setApercu(r); else setRefus(r.refus); })}>
          <label className="champ">1. Je dépose le fichier<small>Même colonnes que la liste des centres (N°, Centre, Adresse, Code postal, Ville, Téléphone, E-mail…)</small>
            <input type="file" name="fichier" accept=".xlsx" className="saisie py-2.5" required /></label>
          <button className="btn-principal self-start" disabled={enCours}>{enCours ? 'Lecture…' : 'J’importe un fichier Excel'}</button>
        </form>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="m-0 font-semibold text-ia-titre">2. Je vérifie : {apercu.lus} lignes lues, {valides.length} centre{valides.length > 1 ? 's' : ''} à mettre à jour, {apercu.sansChangement} sans changement.</p>
          <ul className="m-0 flex max-h-[420px] list-none flex-col gap-2 overflow-auto p-0">
            {apercu.changements.map((c) => (
              <li key={c.codeBoutique} className="rounded-ia border border-ia-bord p-3">
                <b>N° {c.codeBoutique} · {c.nom}</b> {c.nouveau && <span className="text-statut-ok-texte">(nouveau centre)</span>}
                {c.erreurs.length > 0 && <p className="m-0 erreur">Ignoré : {c.erreurs.join(', ')}</p>}
                {c.champs.map((x) => <p key={x.champ} className="m-0 text-[15px]">{x.libelle} : <s className="text-ia-doux">{x.avant ?? 'vide'}</s> → {x.apres}</p>)}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-4">
            <button type="button" className="btn-principal" disabled={enCours || !valides.length} onClick={() => lancer(async () => { const r = await A.confirmerImport(apercu.changements); if (r.ok) { setMessage(r.message); setApercu(null); routeur.refresh(); } else setRefus(r.refus); })}>3. Je confirme la mise à jour</button>
            <button type="button" className="btn-lien" onClick={() => setApercu(null)}>Annuler</button>
          </div>
        </div>
      )}
      {refus && <Dialogue titre="Le fichier n’a pas pu être lu" raison={refus} onFermer={() => setRefus(null)} />}
    </div>
  );
}

export function ListeCodes({ domaine, libelle, codes }: { domaine: string; libelle: string; codes: { code: string; libelle: string; ordre: number; actif: boolean; systeme: boolean }[] }) {
  const [edition, setEdition] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <h3 className="m-0 text-[17px] font-bold">{libelle}</h3>
      <ul className="m-0 flex list-none flex-col p-0">
        {codes.map((c) => (
          <li key={c.code} className="border-b border-ia-gris py-1.5">
            {edition === c.code ? (
              <Formulaire action={A.enregistrerCode} bouton="J’enregistre" discret secondaire={<button type="button" className="btn-lien" onClick={() => setEdition(null)}>Annuler</button>} apres={() => setEdition(null)}>
                <input type="hidden" name="domaine" value={domaine} /><input type="hidden" name="code" value={c.code} />
                <Champ libelle="Libellé" nom="libelle" requis defaut={c.libelle} disabled={c.systeme} aide={c.systeme ? 'Valeur utilisée par les règles : elle ne se renomme pas.' : undefined} />
                {c.systeme && <input type="hidden" name="libelle" value={c.libelle} />}
                <Champ libelle="Ordre d’affichage" nom="ordre" type="number" defaut={c.ordre} />
                {!c.systeme && <Case libelle="Proposée dans les listes" nom="actif" defaut={c.actif} />}
                {c.systeme && <input type="hidden" name="actif" value="on" />}
              </Formulaire>
            ) : (
              <div className="flex min-h-11 items-center justify-between gap-3">
                <span className={c.actif ? 'text-ia-titre' : 'text-ia-doux line-through'}>{c.libelle}{!c.actif && <span className="sr-only"> (n’est plus proposée)</span>}</span>
                <button type="button" className="btn-lien" onClick={() => setEdition(c.code)} aria-label={'Modifier ' + c.libelle}>Modifier</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <details className="mt-1"><summary className="btn-lien cursor-pointer">J’ajoute une valeur</summary>
        <Formulaire action={A.enregistrerCode} bouton="J’ajoute" discret className="pt-2"><input type="hidden" name="domaine" value={domaine} /><Champ libelle="Libellé" nom="libelle" requis /></Formulaire>
      </details>
    </div>
  );
}

export type CompteVue = { id: number; identifiant: string; nom: string; role: Role; actif: boolean; moi: boolean };
type Remise = { titre: string; identifiant: string; motDePasse: string };

const OPTIONS_ROLES = ROLES.map((r) => ({ v: r, l: INFO_ROLES[r].libelle }));

/** Identifiant proposé à partir du nom : « Marie Dupont » → « marie.dupont ». */
const suggerer = (nom: string) => nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, '.').replace(/[^a-z0-9._@-]/g, '');

/**
 * Gestion des comptes, dans l'ordre de l'histoire de l'administrateur :
 * 1. je vois qui a accès ; 2. j'ajoute quelqu'un ; 3. je lui transmets ses identifiants ; 4. plus tard : mot de passe oublié, départ.
 */
export function Comptes({ comptes }: { comptes: CompteVue[] }) {
  const [ajout, setAjout] = useState(false);
  const [remise, setRemise] = useState<Remise | null>(null);
  const [recent, setRecent] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<Role | null>(null);
  const tries = [...comptes].sort((a, b) => Number(b.actif) - Number(a.actif) || a.nom.localeCompare(b.nom, 'fr'));
  const actifs = comptes.filter((c) => c.actif);
  const parRole = (r: Role) => actifs.filter((c) => c.role === r).length;
  const visibles = filtre ? tries.filter((c) => c.role === filtre) : tries;
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="t-roles" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h3 id="t-roles" className="m-0 text-[19px] font-bold">Les quatre rôles</h3>
          <p className="m-0 text-[15px] text-ia-doux">Chaque rôle fait tout ce que fait le précédent, plus ce qui est indiqué. Donnez à chacun le plus petit rôle qui lui suffit. Touchez un rôle pour ne voir que ses comptes.</p>
        </div>
        <ol className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 xl:grid-cols-4">
          {ROLES.map((r, i) => {
            const info = INFO_ROLES[r];
            const choisi = filtre === r;
            return (
              <li key={r}>
                <button type="button" aria-pressed={choisi} onClick={() => setFiltre(choisi ? null : r)}
                  className={'flex h-full w-full flex-col gap-2 rounded-ia border bg-white p-4 text-left transition-shadow hover:shadow-ia ' + (choisi ? 'border-ia-marine ring-2 ring-ia-marine/20' : 'border-ia-bord')}>
                  <span className="flex items-center justify-between gap-2">
                    <StatusBadge ton={info.ton}>{info.libelle}</StatusBadge>
                    <span className="text-sm text-ia-doux">{parRole(r)} compte{parRole(r) > 1 ? 's' : ''}</span>
                  </span>
                  <span className="text-[15px] font-semibold text-ia-titre">{info.pourQui}</span>
                  {i > 0 && <span className="text-sm font-bold uppercase tracking-wider text-ia-doux">Tout le rôle {INFO_ROLES[ROLES[i - 1]].libelle}, plus :</span>}
                  <ul className="m-0 flex flex-col gap-1 pl-5 text-[15px] text-ia-texte">{info.ajoute.map((a) => <li key={a}>{a}</li>)}</ul>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {remise && <RemiseIdentifiants r={remise} onFermer={() => setRemise(null)} />}

      <section aria-labelledby="t-comptes" className="carte flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h3 id="t-comptes" className="m-0 text-[19px] font-bold">{filtre ? 'Comptes ' + INFO_ROLES[filtre].libelle : 'Tous les comptes'}</h3>
            <p className="m-0 text-[15px] text-ia-doux">{actifs.length} compte{actifs.length > 1 ? 's' : ''} actif{actifs.length > 1 ? 's' : ''}{comptes.length > actifs.length ? ' · ' + (comptes.length - actifs.length) + ' désactivé' + (comptes.length - actifs.length > 1 ? 's' : '') : ''}
              {filtre && <> · <button type="button" className="btn-lien" onClick={() => setFiltre(null)}>Je vois tous les comptes</button></>}</p>
          </div>
          {!ajout && <button type="button" className="btn-secondaire" onClick={() => { setAjout(true); setRemise(null); }}>J’ajoute un utilisateur</button>}
        </div>

        {ajout && <NouvelUtilisateur onAnnuler={() => setAjout(false)} onCree={(r) => { setAjout(false); setRemise(r); setRecent(r.identifiant); setFiltre(null); }} />}

        {visibles.length === 0 ? <p className="m-0">Aucun compte avec ce rôle pour l’instant.</p> : (
          <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 lg:grid-cols-2">
            {visibles.map((c) => <LigneCompte key={c.id} c={c} recent={c.identifiant === recent} onRemise={setRemise} />)}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Étape 3 de l'histoire : transmettre les identifiants. Affichés une seule fois, à dicter de vive voix. */
function RemiseIdentifiants({ r, onFermer }: { r: Remise; onFermer: () => void }) {
  const [copie, setCopie] = useState(false);
  const texte = 'Adresse : ' + location.origin + '\nIdentifiant : ' + r.identifiant + '\nMot de passe : ' + r.motDePasse;
  const copier = async () => { try { await navigator.clipboard.writeText(texte); setCopie(true); } catch { setCopie(false); } };
  return (
    <section role="status" aria-label={r.titre} className="deplie flex flex-col gap-4 rounded-ia border border-statut-ok-texte/30 bg-statut-ok-fond p-5">
      <div className="flex flex-col gap-1">
        <h3 className="m-0 text-[19px] font-bold text-statut-ok-texte">{r.titre}</h3>
        <p className="m-0 text-ia-titre">Transmettez ces informations de vive voix ou en main propre. Le mot de passe ne sera plus affiché ensuite.</p>
      </div>
      <dl className="m-0 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1 rounded-ia bg-white p-4"><dt className="text-sm text-ia-doux">Identifiant</dt><dd className="m-0 break-all font-mono text-[19px] font-semibold text-ia-titre">{r.identifiant}</dd></div>
        <div className="flex flex-col gap-1 rounded-ia bg-white p-4"><dt className="text-sm text-ia-doux">Mot de passe</dt><dd className="m-0 break-all font-mono text-[19px] font-semibold tracking-wide text-ia-titre">{r.motDePasse}</dd></div>
      </dl>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" className="btn-secondaire" onClick={copier}>{copie ? 'Copié' : 'Je copie les identifiants'}</button>
        <button type="button" className="btn-lien" onClick={onFermer}>C’est transmis, je ferme</button>
      </div>
    </section>
  );
}

/** Étape 2 : ajouter quelqu'un. Qui (nom → identifiant proposé), ce qu'il peut faire (rôle), son mot de passe provisoire. */
function NouvelUtilisateur({ onAnnuler, onCree }: { onAnnuler: () => void; onCree: (r: Remise) => void }) {
  const [nom, setNom] = useState('');
  const [identifiant, setIdentifiant] = useState('');
  const [touche, setTouche] = useState(false);
  const [role, setRole] = useState<Role>('utilisateur');
  const [mdp, setMdp] = useState('');
  const id = touche ? identifiant : suggerer(nom);
  return (
    <div className="deplie flex flex-col gap-4 rounded-ia border border-ia-marine/30 bg-ia-fond p-5">
      <div className="flex flex-col gap-1">
        <h3 className="m-0 text-[19px] font-bold">Nouvel utilisateur</h3>
        <p className="m-0 text-[15px] text-ia-doux">Trois informations suffisent. Vous lui transmettrez ensuite son identifiant et son mot de passe.</p>
      </div>
      <Formulaire action={A.creerUtilisateur} bouton="Je crée le compte" discret secondaire={<button type="button" className="btn-lien" onClick={onAnnuler}>Annuler</button>}
        apres={() => onCree({ titre: 'Le compte de ' + nom.trim() + ' est prêt', identifiant: id, motDePasse: mdp })}>
        <fieldset className="m-0 flex flex-col gap-4 border-0 p-0">
          <legend className="mb-3 text-sm font-bold uppercase tracking-wider text-ia-doux">1 · Qui</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Champ libelle="Nom affiché" nom="nom" requis value={nom} onChange={(e) => setNom(e.target.value)} autoComplete="off" aide="Tel qu’il apparaîtra dans l’historique" />
            <Champ libelle="Identifiant" nom="identifiant" requis value={id} onChange={(e) => { setTouche(true); setIdentifiant(e.target.value); }} autoComplete="off" spellCheck={false}
              aide={touche ? 'Pour se connecter. Une adresse e-mail convient.' : 'Proposé à partir du nom. Vous pouvez le changer.'} />
          </div>
        </fieldset>
        <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
          <legend className="mb-3 text-sm font-bold uppercase tracking-wider text-ia-doux">2 · Ce qu’il peut faire</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {ROLES.map((r) => (
              <label key={r} className={'flex min-h-11 cursor-pointer gap-3 rounded-ia border bg-white p-4 ' + (role === r ? 'border-ia-marine ring-2 ring-ia-marine/20' : 'border-ia-bord hover:border-ia-marine/50')}>
                <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} className="mt-1 h-5 w-5 flex-none accent-ia-marine" />
                <span className="flex flex-col gap-1"><b className="text-ia-titre">{INFO_ROLES[r].libelle}</b><span className="text-[15px] text-ia-doux">{INFO_ROLES[r].pourQui}</span></span>
              </label>
            ))}
          </div>
          <p className="m-0 text-[15px] text-ia-doux">Dans le doute, choisissez Utilisateur : vous pourrez changer le rôle à tout moment.</p>
        </fieldset>
        <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
          <legend className="mb-3 text-sm font-bold uppercase tracking-wider text-ia-doux">3 · Son mot de passe provisoire</legend>
          <ChampMotDePasse libelle="Mot de passe provisoire" nom="motDePasse" valeur={mdp} onValeur={setMdp}
            aide="10 caractères minimum. Le mot de passe proposé est facile à dicter. La personne pourra le changer dans « Mon compte »." />
        </fieldset>
      </Formulaire>
    </div>
  );
}

/** Étape 4 : la vie du compte (mot de passe oublié, changement de rôle, départ). */
function LigneCompte({ c, recent, onRemise }: { c: CompteVue; recent: boolean; onRemise: (r: Remise) => void }) {
  const [mode, setMode] = useState<null | 'mdp' | 'modif'>(null);
  const [mdp, setMdp] = useState('');
  const fermer = <button type="button" className="btn-lien" onClick={() => { setMode(null); setMdp(''); }}>Annuler</button>;
  const cache = <input type="hidden" name="id" value={c.id} />;
  return (
    <li className={'flex flex-col gap-3 rounded-ia border p-4 transition-shadow ' + (recent ? 'border-statut-ok-texte/50 shadow-ia ' : 'border-ia-bord ') + (c.actif ? 'bg-white' : 'bg-ia-fond')}>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className={'grid h-11 w-11 flex-none place-items-center rounded-full font-titre font-bold ' + (c.actif ? 'bg-ia-marine text-white' : 'bg-ia-gris text-ia-doux')}>{c.nom.trim().slice(0, 1).toUpperCase()}</span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className={'font-semibold ' + (c.actif ? 'text-ia-titre' : 'text-ia-doux')}>{c.nom}{c.moi && <span className="font-normal text-ia-doux"> · vous</span>}</span>
          <span className="break-all text-[15px] text-ia-doux">{c.identifiant}</span>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          {recent && <StatusBadge ton="ok">Nouveau</StatusBadge>}
          <StatusBadge ton={INFO_ROLES[c.role].ton}>{INFO_ROLES[c.role].libelle}</StatusBadge>
          {!c.actif && <StatusBadge ton="ko">Désactivé</StatusBadge>}
        </div>
      </div>
      {!mode && (
        <div className="flex flex-wrap gap-x-5 border-t border-ia-gris pt-2">
          {c.actif && <button type="button" className="btn-lien" onClick={() => setMode('mdp')}>{c.moi ? 'Je change mon mot de passe' : 'Mot de passe oublié'}</button>}
          <button type="button" className="btn-lien" onClick={() => setMode('modif')}>{c.actif ? 'Rôle ou accès' : 'Je réactive ce compte'}</button>
        </div>
      )}
      {mode === 'mdp' && (
        <Formulaire action={A.definirMotDePasse} bouton="J’enregistre le mot de passe" discret secondaire={fermer} className="deplie border-t border-ia-gris pt-3"
          apres={() => { onRemise({ titre: 'Nouveau mot de passe pour ' + c.nom, identifiant: c.identifiant, motDePasse: mdp }); setMode(null); setMdp(''); }}>
          {cache}
          <ChampMotDePasse libelle={'Nouveau mot de passe de ' + c.nom} nom="motDePasse" valeur={mdp} onValeur={setMdp} aide="10 caractères minimum. L’ancien ne fonctionnera plus." />
        </Formulaire>
      )}
      {mode === 'modif' && (
        <Formulaire action={A.modifierCompte} bouton="J’enregistre" discret secondaire={fermer} className="deplie border-t border-ia-gris pt-3" apres={() => setMode(null)}>
          {cache}
          <Champ libelle="Nom affiché" nom="nom" requis defaut={c.nom} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Champ libelle="Rôle" nom="role" requis defaut={c.role} options={OPTIONS_ROLES} aide="Voir « Les quatre rôles » plus haut." />
            <Champ libelle="Accès" nom="actif" requis defaut={c.actif ? 'oui' : 'non'} options={[{ v: 'oui', l: 'Actif : peut se connecter' }, { v: 'non', l: 'Désactivé : ne peut plus se connecter' }]} />
          </div>
          <p className="m-0 text-[15px] text-ia-doux">Un compte n’est jamais supprimé : on le désactive, et son historique reste.</p>
        </Formulaire>
      )}
    </li>
  );
}

/** Chacun change son propre mot de passe (page « Mon compte »). */
export function MonMotDePasse() {
  return (
    <Formulaire action={A.changerMonMotDePasse} bouton="Je change mon mot de passe">
      <Champ libelle="Mot de passe actuel" nom="actuel" type="password" requis autoComplete="current-password" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Champ libelle="Nouveau mot de passe" nom="nouveau" type="password" requis autoComplete="new-password" aide="10 caractères minimum" />
        <Champ libelle="Nouveau mot de passe, encore une fois" nom="confirmation" type="password" requis autoComplete="new-password" />
      </div>
    </Formulaire>
  );
}

/**
 * Export Excel : des cases à cocher regroupées par famille, chacune avec sa définition et son nombre de lignes.
 * Bonnes pratiques : fieldset/legend, case de groupe à trois états (indeterminate), compteur annoncé (aria-live),
 * bouton qui dit ce qu'il va faire, formulaire GET natif (fonctionne sans JavaScript).
 */
export function ExportDonnees({ tables, groupes, lignes }: { tables: TableExport[]; groupes: { id: string; libelle: string; phrase: string }[]; lignes: Record<string, number> }) {
  const [coches, setCoches] = useState<Set<string>>(() => new Set(tables.filter((t) => t.groupe === 'reseau').map((t) => t.cle)));
  const basculer = (cles: string[], oui: boolean) => setCoches((c) => { const n = new Set(c); cles.forEach((k) => (oui ? n.add(k) : n.delete(k))); return n; });
  const nb = coches.size, toutes = nb === tables.length;
  return (
    <form action="/api/export/excel" method="get" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 font-semibold" aria-live="polite">{nb === 0 ? 'Aucune table cochée' : toutes ? 'Toutes les tables sont cochées' : nb + ' table' + (nb > 1 ? 's' : '') + ' sur ' + tables.length + ' cochée' + (nb > 1 ? 's' : '')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondaire" onClick={() => basculer(tables.map((t) => t.cle), true)} disabled={toutes}>Je coche tout</button>
          <button type="button" className="btn-secondaire" onClick={() => basculer(tables.map((t) => t.cle), false)} disabled={nb === 0}>Je décoche tout</button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {groupes.map((g) => {
          const du = tables.filter((t) => t.groupe === g.id), cles = du.map((t) => t.cle);
          const n = cles.filter((k) => coches.has(k)).length;
          return (
            <fieldset key={g.id} className="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0">
              <legend className="mb-2.5 w-full p-0">
                <CaseGroupe libelle={g.libelle} etat={n === 0 ? 'non' : n === cles.length ? 'oui' : 'partiel'} onChange={(oui) => basculer(cles, oui)} />
                <span className="mt-0.5 block pl-8 text-sm text-ia-doux">{g.phrase}</span>
              </legend>
              {du.map((t) => (
                <label key={t.cle} className="group flex cursor-pointer gap-3 rounded-ia border border-ia-bord bg-white p-4 transition-colors hover:border-ia-marine has-[:checked]:border-ia-marine has-[:checked]:bg-ia-gris">
                  <input type="checkbox" name="table" value={t.cle} checked={coches.has(t.cle)} onChange={(e) => basculer([t.cle], e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-ia-marine" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="font-semibold text-ia-titre">{t.libelle}</span>
                      <span className="text-sm tabular-nums text-ia-doux">{nbLignes(lignes[t.cle] ?? 0)}</span>
                    </span>
                    <span className="text-[15px] leading-snug text-ia-doux">{t.role}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 border-t border-ia-gris pt-4 max-sm:sticky max-sm:bottom-0 max-sm:-mx-5 max-sm:bg-white/95 max-sm:px-5 max-sm:pb-4 max-sm:backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <p className="m-0 text-sm text-ia-doux">Un fichier Excel, un onglet par table, et un onglet « Lisez-moi » qui reprend ces définitions.</p>
        <button className="btn-principal" disabled={nb === 0} aria-describedby={nb === 0 ? 'export-aide' : undefined}>
          {nb === 0 ? 'J’exporte en Excel' : toutes ? 'J’exporte tout en Excel' : 'J’exporte ' + nb + ' table' + (nb > 1 ? 's' : '') + ' en Excel'}
        </button>
      </div>
      {nb === 0 && <p id="export-aide" className="m-0 -mt-3 text-sm font-semibold text-ia-orange-texte sm:text-right">Cochez au moins une table.</p>}
    </form>
  );
}

/** Case d'un groupe : cochée, décochée ou partielle (indeterminate, annoncé « mixte » par les lecteurs d'écran). */
function CaseGroupe({ libelle, etat, onChange }: { libelle: string; etat: 'oui' | 'non' | 'partiel'; onChange: (oui: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = etat === 'partiel'; }, [etat]);
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input ref={ref} type="checkbox" checked={etat === 'oui'} onChange={() => onChange(etat !== 'oui')} className="h-5 w-5 accent-ia-marine" />
      <span className="font-titre text-[18px] font-bold text-ia-titre">{libelle}</span>
    </label>
  );
}

const nbLignes = (n: number) => (n === 0 ? 'Vide' : n.toLocaleString('fr-FR') + ' ligne' + (n > 1 ? 's' : ''));
