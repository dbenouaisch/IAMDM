/** Lectures offertes aux outils externes : fonctions pures sur un petit réseau construit à la main. */
import { describe, it, expect } from 'vitest';
import * as L from '../src/lib/serveur/lecture-externe';
import { enCours, etatFiche } from '../src/lib/regles';

const JOUR = '2026-12-03';
const t = { creeLe: new Date(), modifieLe: new Date(), modifiePar: 'secret (x)', sourceSysteme: 'Saisie' };
const libs: Record<string, string> = { 'statut_centre~actif': 'Actif', 'statut_centre~ferme': 'Fermé', 'fonction~audio': 'Audioprothésiste', 'role~gerant': 'Gérant', 'statut_personne~actif': 'Active', 'statut_societe~actif': 'Active' };
const r = {
  societes: [
    { ...t, id: 1, code: 1, raisonSociale: 'Siège', typeSociete: 'siege', siren: null, statut: 'actif', adresse: null, codePostal: null, ville: 'Paris', telephone: null, email: null, dateDebut: null, dateFin: null },
    { ...t, id: 2, code: 2, raisonSociale: 'Audition Est SAS', typeSociete: 'franchisee', siren: '123456789', statut: 'actif', adresse: null, codePostal: null, ville: 'Chelles', telephone: null, email: null, dateDebut: null, dateFin: null },
    { ...t, id: 3, code: 3, raisonSociale: 'Ancienne SARL', typeSociete: 'franchisee', siren: null, statut: 'actif', adresse: null, codePostal: null, ville: null, telephone: null, email: null, dateDebut: null, dateFin: null },
  ],
  boutiques: [
    { ...t, id: 10, codeBoutique: 100, nomBoutique: 'Chelles', modeExploitation: 'franchise', idSociete: 2, statut: 'actif', adresse: '13 av. Foch', codePostal: '77500', departement: '77', ville: 'Chelles', zone: 'Île-de-France', region: null, telephone: null, email: 'chelles@x.fr', urlFiche: null, dateDebut: '2020-01-01', dateFin: null },
    { ...t, id: 11, codeBoutique: 101, nomBoutique: 'Lyon', modeExploitation: 'succursale', idSociete: 1, statut: 'ferme', adresse: null, codePostal: '69001', departement: '69', ville: 'Lyon', zone: 'Province', region: null, telephone: null, email: null, urlFiche: null, dateDebut: '2019-01-01', dateFin: '2024-01-01' },
  ],
  contrats: [
    { ...t, id: 1, idBoutique: 10, idSociete: 3, reference: null, typeContrat: 'franchise', dateDebut: '2020-01-01', dateFin: '2023-12-31' },
    { ...t, id: 2, idBoutique: 10, idSociete: 2, reference: 'C-2', typeContrat: 'franchise', dateDebut: '2024-01-01', dateFin: null },
  ],
  personnes: [
    { ...t, id: 20, matricule: 500, nom: 'Martin', prenom: 'Anne', fonction: 'audio', qualification: 'DE', numQualification: 'Q1', email: 'anne@x.fr', statut: 'actif', dateDebut: null, dateFin: null },
    { ...t, id: 21, matricule: 501, nom: 'Durand', prenom: 'Paul', fonction: 'audio', qualification: null, numQualification: null, email: null, statut: 'actif', dateDebut: null, dateFin: null },
  ],
  affectations: [
    { ...t, id: 30, idPersonne: 20, idBoutique: 10, idSocieteEmployeur: 2, role: 'gerant', estPrincipal: true, dateDebut: '2024-01-01', dateFin: null },
    { ...t, id: 31, idPersonne: 21, idBoutique: 10, idSocieteEmployeur: 3, role: 'gerant', estPrincipal: true, dateDebut: '2020-01-01', dateFin: '2023-12-31' },
  ],
  codes: [{ domaine: 'fonction', code: 'audio', libelle: 'Audioprothésiste', actif: true, ordre: 1 }, { domaine: 'role', code: 'gerant', libelle: 'Gérant', actif: true, ordre: 1 }],
  libelle: (d: string, c: string | null | undefined) => (c ? libs[d + '~' + c] ?? c : ''),
  etatCentre: (b: Record<string, unknown>) => etatFiche('boutique', b, 0),
  enCours: (x: { dateDebut: string | null; dateFin: string | null }) => enCours(x, JOUR),
} as unknown as L.Source;

describe('lectures pour les outils externes', () => {
  it('fiche centre : société du contrat en cours, équipe en cours, état', () => {
    const c = L.centre(r, 100)!;
    expect(c.codeBoutique).toBe(100); expect(c.statutLibelle).toBe('Actif');
    expect(c.societeExploitante).toMatchObject({ code: 2, raisonSociale: 'Audition Est SAS' });
    expect(c.contratEnCours).toMatchObject({ reference: 'C-2', dateDebut: '2024-01-01' });
    expect(c.equipe.map((e) => e.matricule)).toEqual([500]);
    expect(c.equipe[0]).toMatchObject({ nom: 'Martin', prenom: 'Anne', role: 'gerant', roleLibelle: 'Gérant', gerantPrincipal: true, fonctionLibelle: 'Audioprothésiste', depuis: '2024-01-01' });
    expect(typeof c.etat.complete).toBe('boolean');
    expect(L.centre(r, 999)).toBeNull();
  });
  it('succursale : exploitée par le Siège, sans contrat', () => {
    const c = L.centre(r, 101)!;
    expect(c.societeExploitante).toMatchObject({ code: 1 }); expect(c.contratEnCours).toBeNull();
  });
  it('listes filtrées', () => {
    expect(L.centres(r).length).toBe(2);
    expect(L.centres(r, { statut: 'actif' }).map((c) => c.codeBoutique)).toEqual([100]);
    expect(L.centres(r, { ville: 'lyon' }).map((c) => c.codeBoutique)).toEqual([101]);
    expect(L.centres(r, { societe: 2 }).map((c) => c.codeBoutique)).toEqual([100]);
    expect(L.personnes(r, { fonction: 'audio' }).length).toBe(2);
    expect(L.societes(r).length).toBe(3);
  });
  it('société : centres exploités aujourd’hui seulement', () => {
    expect(L.societe(r, 2)!.centres.map((c) => c.codeBoutique)).toEqual([100]);
    expect(L.societe(r, 3)!.centres).toEqual([]);
    expect(L.societe(r, 99)).toBeNull();
  });
  it('personne : tout, avec ses affectations en cours et passées', () => {
    const p = L.personne(r, 501)!;
    expect(p.affectations.length).toBe(1); expect(p.affectations[0]).toMatchObject({ enCours: false, centre: { codeBoutique: 100 }, jusquau: '2023-12-31' });
    expect(L.personne(r, 500)).toMatchObject({ email: 'anne@x.fr', numQualification: 'Q1', fonctionLibelle: 'Audioprothésiste' });
    expect(L.personne(r, 1)).toBeNull();
  });
  it('recherche et listes de choix', () => {
    expect(L.recherche(r, 'c')).toEqual([]);
    expect(L.recherche(r, 'chelles').map((x) => x.groupe)).toContain('Centres');
    expect(L.recherche(r, 'martin')[0]).toMatchObject({ groupe: 'Personnes', matricule: 500 });
    expect(L.listes(r).fonction).toEqual([{ code: 'audio', libelle: 'Audioprothésiste', actif: true }]);
  });
  it('ne laisse jamais sortir « modifié par »', () => {
    const tout = JSON.stringify([L.centres(r), L.centre(r, 100), L.societes(r), L.societe(r, 2), L.personnes(r), L.personne(r, 500), L.recherche(r, 'chelles'), L.listes(r)]);
    expect(tout).not.toContain('modifiePar'); expect(tout).not.toContain('secret');
  });
});
