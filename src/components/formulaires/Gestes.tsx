'use client';
import { useState } from 'react';
import { Formulaire, Champ, Case } from './Formulaire';
import * as A from '@/app/actions';

type Opt = { v: string | number; l: string };
export type DonneesGestes = {
  codeBoutique: number; mode: string | null; ferme: boolean; aujourdhui: string;
  franchisees: Opt[]; personnes: Opt[]; fonctions: Opt[]; roles: Opt[]; statuts: Opt[]; societes: Opt[];
  equipe: { id: number; libelle: string }[];
  centre: { nomBoutique: string; adresse: string | null; codePostal: string | null; ville: string | null; telephone: string | null; email: string | null; urlFiche: string | null; modeExploitation: string | null; idSociete: number | null; statut: string };
  contratEnCours: boolean;
};

const GESTES = [
  ['exploitant', 'Je change d’exploitant', 'Un autre franchisé reprend le centre'],
  ['equipe', 'J’ajoute quelqu’un à l’équipe', 'Une personne arrive dans le centre'],
  ['depart', 'Quelqu’un quitte l’équipe', 'Une personne part ou change de centre'],
  ['corriger', 'Je corrige une information', 'Une faute, un numéro, une adresse, le mode'],
  ['fermer', 'Je ferme le centre', 'Le centre cesse son activité'],
] as const;
type Geste = (typeof GESTES)[number][0];

function Auto({ points }: { points: string[] }) {
  return (
    <div className="flex flex-col gap-2 rounded-ia bg-statut-ok-fond p-4">
      <span className="text-[13px] font-bold tracking-widest text-statut-ok-texte uppercase">L’application s’en charge</span>
      {points.map((p) => <span key={p} className="flex gap-2.5 text-[15px] text-ia-titre"><b aria-hidden="true" className="text-statut-ok-texte">✓</b>{p}</span>)}
    </div>
  );
}

/** Panneau « Que se passe-t-il ? » de la fiche centre : un événement = un geste. */
export function Gestes({ d, initial }: { d: DonneesGestes; initial?: string }) {
  // Le geste « exploitant » n'existe que pour une franchise : un lien `?geste=exploitant` sur une succursale ouvre le menu.
  const possibles = GESTES.filter(([k]) => k !== 'exploitant' || d.mode === 'franchise');
  const [g, setG] = useState<Geste | null>(possibles.find((x) => x[0] === initial)?.[0] ?? null);
  const retour = <button type="button" className="btn-lien" onClick={() => setG(null)}>Annuler</button>;
  const cache = <input type="hidden" name="codeBoutique" value={d.codeBoutique} />;
  const titre = possibles.find((x) => x[0] === g);
  const nomDe = (k: Geste, nom: string) => (k === 'exploitant' && !d.contratEnCours ? 'J’ajoute le contrat de franchise' : nom);
  if (d.ferme) return <p className="m-0">Ce centre est fermé. Son historique reste consultable ; aucun geste n’est possible.</p>;
  if (!g || !titre) return (
    <div className="flex flex-col gap-3">
      <div><h2 className="m-0 text-2xl font-bold">Que se passe-t-il ?</h2><p className="m-0 text-ia-doux">Choisissez l’événement. L’application s’occupe du reste.</p></div>
      {possibles.map(([k, nom, quand]) => (
        <button key={k} type="button" onClick={() => setG(k)} className="flex min-h-16 w-full items-center justify-between gap-3 rounded-ia border border-ia-bord bg-white px-4 py-3 text-left hover:border-ia-orange hover:bg-statut-alerte-fond/40">
          <span><b className="block text-ia-titre">{nomDe(k, nom)}</b><span className="text-[15px] text-ia-doux">{quand}</span></span>
          <span aria-hidden="true" className="text-xl text-ia-orange">→</span>
        </button>
      ))}
    </div>
  );
  return (
    <div className="flex flex-col gap-4">
      <button type="button" className="btn-lien self-start" onClick={() => setG(null)}>← Autre événement</button>
      <h2 className="m-0 text-2xl font-bold">{nomDe(g, titre[1])}</h2>

      {g === 'exploitant' && (
        <Formulaire action={A.changerExploitant} bouton={d.contratEnCours ? 'Je confirme le changement' : 'J’enregistre le contrat'} secondaire={retour}>
          {cache}
          <Champ libelle={d.contratEnCours ? 'Nouvelle société franchisée' : 'Société franchisée'} nom="idSociete" requis options={d.franchisees} aide="Si elle n’existe pas, créez-la d’abord dans Sociétés." />
          <Champ libelle={d.contratEnCours ? 'Date de reprise' : 'Début du contrat'} nom="dateReprise" type="date" requis defaut={d.aujourdhui} />
          <Champ libelle="Référence du contrat" nom="reference" aide="Facultatif" />
          <Auto points={d.contratEnCours ? ['L’ancien contrat se termine la veille de la reprise', 'Le nouveau contrat est créé', 'La société exploitante du centre est mise à jour', 'L’historique garde l’ancien exploitant'] : ['Le contrat est créé', 'La société exploitante du centre est mise à jour']} />
        </Formulaire>
      )}

      {g === 'equipe' && <AjoutEquipe d={d} retour={retour} cache={cache} />}

      {g === 'depart' && (d.equipe.length ? (
        <Formulaire action={A.retirerPersonne} bouton="J’enregistre le départ" secondaire={retour}>
          <Champ libelle="Personne" nom="idAffectation" requis options={d.equipe.map((e) => ({ v: e.id, l: e.libelle }))} />
          <Champ libelle="Dernier jour dans le centre" nom="dateFin" type="date" requis defaut={d.aujourdhui} />
          <Auto points={['Son poste se termine à cette date', 'S’il s’agit du gérant principal, un point « À faire » est créé', 'Rien n’est supprimé']} />
        </Formulaire>) : <p className="m-0">Personne n’est en poste dans ce centre.</p>)}

      {g === 'corriger' && (
        <Formulaire action={A.corrigerCentre} bouton="J’enregistre" secondaire={retour}>
          {cache}
          <Champ libelle="Nom du centre" nom="nomBoutique" requis defaut={d.centre.nomBoutique} />
          <Champ libelle="Mode d’exploitation" nom="modeExploitation" defaut={d.centre.modeExploitation} options={[{ v: 'succursale', l: 'Succursale (exploitée par le Siège)' }, { v: 'franchise', l: 'Franchise' }]} />
          <Champ libelle="Société exploitante" nom="idSociete" defaut={d.centre.idSociete} options={d.societes} aide={d.contratEnCours ? 'Fixée par le contrat en cours : utilisez « Je change d’exploitant ».' : 'Pour une succursale, le Siège est choisi automatiquement.'} disabled={d.contratEnCours} />
          {d.contratEnCours && <input type="hidden" name="idSociete" value={d.centre.idSociete ?? ''} />}
          <Champ libelle="Adresse" nom="adresse" defaut={d.centre.adresse} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[10em_1fr]">
            <Champ libelle="Code postal" nom="codePostal" defaut={d.centre.codePostal} inputMode="numeric" maxLength={5} />
            <Champ libelle="Ville" nom="ville" defaut={d.centre.ville} />
          </div>
          <Champ libelle="Téléphone" nom="telephone" type="tel" defaut={d.centre.telephone} />
          <Champ libelle="E-mail" nom="email" type="email" defaut={d.centre.email} />
          <Champ libelle="Fiche sur le site" nom="urlFiche" type="url" defaut={d.centre.urlFiche} />
          <Champ libelle="Statut" nom="statut" requis defaut={d.centre.statut} options={d.statuts.filter((s) => s.v !== 'ferme')} aide="Pour fermer le centre, utilisez « Je ferme le centre »." />
          <Auto points={['L’ancienne valeur est gardée dans l’historique', 'Département, zone et région sont recalculés si le code postal change']} />
        </Formulaire>
      )}

      {g === 'fermer' && (
        <Formulaire action={A.fermerCentre} bouton="Je ferme le centre" secondaire={retour}>
          {cache}
          <Champ libelle="Date de fermeture" nom="dateFermeture" type="date" requis defaut={d.aujourdhui} />
          <Case libelle="Je confirme la fermeture de ce centre" nom="confirmation" />
          <Auto points={['Le centre passe au statut Fermé', 'Les postes de l’équipe se terminent à cette date', 'Le contrat de franchise se termine', 'Rien n’est supprimé ; le numéro du centre n’est jamais réutilisé']} />
        </Formulaire>
      )}
    </div>
  );
}

type DonneesAjout = Pick<DonneesGestes, 'aujourdhui' | 'personnes' | 'fonctions' | 'roles'>;

/** Arrivée d'une personne dans une équipe. Avec `centres` (page Personnes), on choisit d'abord le centre : l'employeur s'en déduit. */
export function AjoutEquipe({ d, retour, cache, centres }: { d: DonneesAjout; retour?: React.ReactNode; cache?: React.ReactNode; centres?: Opt[] }) {
  const [nouvelle, setNouvelle] = useState(!!centres);
  const [auSiege, setAuSiege] = useState(false);
  return (
    <Formulaire action={A.ajouterPersonne} bouton="J’enregistre" secondaire={retour}>
      {cache}
      {centres && <><input type="hidden" name="depuis" value="personnes" /><Champ libelle="Où elle travaille" nom="codeBoutique" requis options={[{ v: 'siege', l: 'Siège · services centraux' }, ...centres]} aide="Son employeur se déduit : le Siège, ou l’exploitant du centre." onChange={(e) => setAuSiege(e.currentTarget.value === 'siege')} /></>}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Personne">
        <button type="button" className="pastille" aria-pressed={!nouvelle} onClick={() => setNouvelle(false)}>Elle est déjà dans le référentiel</button>
        <button type="button" className="pastille" aria-pressed={nouvelle} onClick={() => setNouvelle(true)}>C’est une nouvelle personne</button>
      </div>
      {!nouvelle ? <Champ libelle="Personne" nom="idPersonne" requis options={d.personnes} /> : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><Champ libelle="Prénom" nom="prenom" requis /><Champ libelle="Nom" nom="nom" requis /></div>
          <Champ libelle="Fonction (son métier)" nom="fonction" requis options={d.fonctions} />
          <Champ libelle="Qualification ou diplôme" nom="qualification" aide="Si le métier en demande une" />
          <Champ libelle="E-mail" nom="email" type="email" />
        </>
      )}
      <Champ libelle={auSiege ? 'Rôle au Siège' : centres ? 'Rôle dans le centre' : 'Rôle dans ce centre'} nom="role" requis options={d.roles} defaut="collaborateur" aide="Ce qu’elle fait ici (différent de son métier)." />
      {!auSiege && <Case libelle="C’est le gérant principal du centre" nom="estPrincipal" />}
      <Champ libelle="Date d’arrivée" nom="dateDebut" type="date" requis defaut={d.aujourdhui} />
      <Auto points={auSiege ? ['Employeur : le Siège', 'Un poste au Siège n’a pas de gérant principal', 'Une même personne ne peut pas avoir deux postes au Siège sur la même période'] : ['Employeur déduit : le Siège pour une succursale, la société exploitante pour une franchise', 'Gérant principal coché : rôle Gérant, l’ancien gérant principal est remplacé la veille', 'Une même personne ne peut pas être deux fois dans l’équipe sur la même période']} />
    </Formulaire>
  );
}

/** Départ d'un poste au Siège (sans centre) : depuis la fiche de la personne. Bouton discret : la fiche a déjà son bouton principal. */
export function DepartSiege({ idAffectation, aujourdhui }: { idAffectation: number; aujourdhui: string }) {
  return (
    <Formulaire action={A.retirerPersonne} bouton="Elle quitte le Siège" discret className="border-t border-ia-gris pt-4">
      <input type="hidden" name="idAffectation" value={idAffectation} />
      <Champ libelle="Date de départ du Siège" nom="dateFin" type="date" requis defaut={aujourdhui} />
    </Formulaire>
  );
}
