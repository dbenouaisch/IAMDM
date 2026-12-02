'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Formulaire, Champ, Case } from './Formulaire';
import { Dialogue } from '../ui/Dialogue';
import { StatusBadge } from '../ui/StatusBadge';
import * as A from '@/app/actions';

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

export function NouvelUtilisateur({ retour, apres }: { retour?: React.ReactNode; apres?: () => void }) {
  return (
    <Formulaire action={A.creerUtilisateur} bouton="Je crée le compte" discret secondaire={retour} apres={apres}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><Champ libelle="Nom affiché" nom="nom" requis /><Champ libelle="Identifiant" nom="identifiant" requis autoComplete="off" aide="Pour se connecter. Ex. : marie.dupont" /></div>
      <Champ libelle="Rôle" nom="role" requis defaut="utilisateur" options={[{ v: 'utilisateur', l: 'Utilisateur (les gestes du quotidien)' }, { v: 'referent', l: 'Référent (et l’administration)' }]} />
      <Champ libelle="Mot de passe provisoire" nom="motDePasse" type="password" requis autoComplete="new-password" aide="10 caractères minimum. La personne pourra le changer dans « Mon compte »." />
    </Formulaire>
  );
}

export type CompteVue = { id: number; identifiant: string; nom: string; role: 'referent' | 'utilisateur'; actif: boolean; moi: boolean };

/** Gestion des comptes : ajouter, changer un mot de passe, modifier le rôle, désactiver (jamais supprimer). */
export function Comptes({ comptes }: { comptes: CompteVue[] }) {
  const [ajout, setAjout] = useState(false);
  return (
    <div className="flex flex-col gap-4 pt-2">
      <ul className="m-0 flex list-none flex-col gap-3 p-0">{comptes.map((c) => <LigneCompte key={c.id} c={c} />)}</ul>
      {ajout ? (
        <div className="flex flex-col gap-3 rounded-ia border border-ia-bord p-4">
          <h3 className="m-0 text-[17px] font-bold">Nouvel utilisateur</h3>
          <NouvelUtilisateur retour={<button type="button" className="btn-lien" onClick={() => setAjout(false)}>Annuler</button>} />
        </div>
      ) : <button type="button" className="btn-secondaire self-start" onClick={() => setAjout(true)}>J’ajoute un utilisateur</button>}
    </div>
  );
}

function LigneCompte({ c }: { c: CompteVue }) {
  const [mode, setMode] = useState<null | 'mdp' | 'modif'>(null);
  const fermer = <button type="button" className="btn-lien" onClick={() => setMode(null)}>Annuler</button>;
  const cache = <input type="hidden" name="id" value={c.id} />;
  return (
    <li className={'flex flex-col gap-3 rounded-ia border border-ia-bord p-4 ' + (c.actif ? '' : 'bg-ia-fond')}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold text-ia-titre">{c.nom}{c.moi && <span className="font-normal text-ia-doux"> · vous</span>}</span>
          <span className="text-[15px] text-ia-doux">Identifiant : {c.identifiant}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusBadge ton={c.role === 'referent' ? 'alerte' : 'neutre'}>{c.role === 'referent' ? 'Référent' : 'Utilisateur'}</StatusBadge>
          <StatusBadge ton={c.actif ? 'ok' : 'ko'}>{c.actif ? 'Actif' : 'Désactivé'}</StatusBadge>
        </div>
        {!mode && (
          <div className="flex flex-wrap gap-x-4">
            <button type="button" className="btn-lien" onClick={() => setMode('mdp')}>Je change le mot de passe</button>
            <button type="button" className="btn-lien" onClick={() => setMode('modif')}>Je modifie le compte</button>
          </div>
        )}
      </div>
      {mode === 'mdp' && (
        <Formulaire action={A.definirMotDePasse} bouton="J’enregistre le mot de passe" discret secondaire={fermer} className="deplie border-t border-ia-gris pt-3" apres={() => setMode(null)}>
          {cache}
          <Champ libelle={'Nouveau mot de passe de ' + c.nom} nom="motDePasse" type="password" requis autoComplete="new-password" aide="10 caractères minimum. Transmettez-le de vive voix, jamais par e-mail." />
        </Formulaire>
      )}
      {mode === 'modif' && (
        <Formulaire action={A.modifierCompte} bouton="J’enregistre" discret secondaire={fermer} className="deplie border-t border-ia-gris pt-3" apres={() => setMode(null)}>
          {cache}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Champ libelle="Nom affiché" nom="nom" requis defaut={c.nom} />
            <Champ libelle="Rôle" nom="role" requis defaut={c.role} options={[{ v: 'utilisateur', l: 'Utilisateur' }, { v: 'referent', l: 'Référent' }]} />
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
