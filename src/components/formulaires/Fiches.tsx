'use client';
import { Formulaire, Champ } from './Formulaire';
import * as A from '@/app/actions';
import type { Societe, Personne } from '@/lib/db/schema';

type Opt = { v: string; l: string };
export function FormSociete({ societe: s, statuts, siegeExiste, lectureSeule }: { societe: Societe | null; statuts: Opt[]; siegeExiste: boolean; lectureSeule?: boolean }) {
  return (
    <Formulaire action={A.enregistrerSociete} bouton="J’enregistre" lectureSeule={lectureSeule}>
      {s && <input type="hidden" name="code" value={s.code} />}
      <Champ libelle="Raison sociale" nom="raisonSociale" requis defaut={s?.raisonSociale} />
      <Champ libelle="Type" nom="typeSociete" requis defaut={s?.typeSociete ?? 'franchisee'} options={[...(siegeExiste ? [] : [{ v: 'siege', l: 'Siège' }]), { v: 'franchisee', l: 'Société franchisée' }]} />
      <Champ libelle="SIREN" nom="siren" defaut={s?.siren} inputMode="numeric" aide="9 chiffres" />
      <Champ libelle="Statut" nom="statut" requis defaut={s?.statut ?? 'actif'} options={statuts} />
      <h3 className="m-0 mt-2 text-[17px] font-bold">Adresse du siège social <small className="font-texte text-sm font-normal text-ia-doux">(facultatif)</small></h3>
      <Champ libelle="Adresse" nom="adresse" defaut={s?.adresse} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[10em_1fr]"><Champ libelle="Code postal" nom="codePostal" defaut={s?.codePostal} inputMode="numeric" maxLength={5} /><Champ libelle="Ville" nom="ville" defaut={s?.ville} /></div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><Champ libelle="Téléphone" nom="telephone" type="tel" defaut={s?.telephone} /><Champ libelle="E-mail" nom="email" type="email" defaut={s?.email} /></div>
    </Formulaire>
  );
}
export function FormPersonne({ personne: p, fonctions, statuts, lectureSeule }: { personne: Personne; fonctions: Opt[]; statuts: Opt[]; lectureSeule?: boolean }) {
  return (
    <Formulaire action={A.corrigerPersonne} bouton="J’enregistre" lectureSeule={lectureSeule}>
      <input type="hidden" name="matricule" value={p.matricule} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><Champ libelle="Prénom" nom="prenom" requis defaut={p.prenom} /><Champ libelle="Nom" nom="nom" requis defaut={p.nom} /></div>
      <Champ libelle="Fonction (son métier)" nom="fonction" requis defaut={p.fonction} options={fonctions} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><Champ libelle="Qualification ou diplôme" nom="qualification" defaut={p.qualification} /><Champ libelle="Numéro d’enregistrement" nom="numQualification" defaut={p.numQualification} /></div>
      <Champ libelle="E-mail" nom="email" type="email" defaut={p.email} />
      <Champ libelle="Statut" nom="statut" requis defaut={p.statut} options={statuts} />
    </Formulaire>
  );
}
