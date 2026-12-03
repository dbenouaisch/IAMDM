/**
 * Ce que les outils externes peuvent lire (API /api/v1 et MCP /api/mcp) : centres, sociétés, personnes, équipes, contrats, listes de choix.
 * Fonctions pures sur le réseau déjà chargé (`chargerReseau`) : les deux portes rendent exactement la même chose.
 * Chaque code est rendu avec son libellé. Jamais de comptes, de connexions, d'indicateurs ni de « modifié par ».
 */
import type { Reseau } from './lecture';
import { correspond } from '../regles';

export type Source = Pick<Reseau, 'boutiques' | 'societes' | 'personnes' | 'affectations' | 'contrats' | 'codes' | 'libelle' | 'etatCentre' | 'enCours'>;
type B = Source['boutiques'][number]; type So = Source['societes'][number]; type P = Source['personnes'][number];

/** Retire ce qui ne sort pas : identifiants internes de traçabilité. */
function sans<T extends Record<string, unknown>>(o: T) {
  const { modifiePar: _m, statutDomaine: _s, fonctionDomaine: _f, ...reste } = o as T & { modifiePar?: unknown; statutDomaine?: unknown; fonctionDomaine?: unknown };
  return reste as Omit<T, 'modifiePar' | 'statutDomaine' | 'fonctionDomaine'>;
}
const resumeSociete = (s: So) => ({ code: s.code, raisonSociale: s.raisonSociale, typeSociete: s.typeSociete, siren: s.siren });
const resumeCentre = (b: B) => ({ codeBoutique: b.codeBoutique, nomBoutique: b.nomBoutique, ville: b.ville, codePostal: b.codePostal });

/** Société exploitante aujourd'hui : celle du contrat en cours (franchise), sinon celle portée par la fiche (succursale : le Siège). */
function exploitation(r: Source, b: B) {
  const contrat = r.contrats.find((c) => c.idBoutique === b.id && r.enCours(c)) ?? null;
  const s = r.societes.find((x) => x.id === (contrat?.idSociete ?? b.idSociete)) ?? null;
  return { societe: s, contrat };
}
function ficheCentre(r: Source, b: B) {
  const { societe: s } = exploitation(r, b);
  return { ...sans(b), statutLibelle: r.libelle('statut_centre', b.statut), societeExploitante: s ? resumeSociete(s) : null };
}

export function centres(r: Source, f: { statut?: string; ville?: string; societe?: number } = {}) {
  return r.boutiques.map((b) => ficheCentre(r, b)).filter((c) =>
    (!f.statut || c.statut === f.statut) && (!f.ville || correspond(c.ville ?? '', f.ville)) && (!f.societe || c.societeExploitante?.code === f.societe));
}
export function centre(r: Source, code: number) {
  const b = r.boutiques.find((x) => x.codeBoutique === code);
  if (!b) return null;
  const { contrat } = exploitation(r, b);
  const equipe = r.affectations.filter((a) => a.idBoutique === b.id && r.enCours(a)).flatMap((a) => {
    const p = r.personnes.find((x) => x.id === a.idPersonne);
    return p ? [{ matricule: p.matricule, nom: p.nom, prenom: p.prenom, email: p.email, fonction: p.fonction, fonctionLibelle: r.libelle('fonction', p.fonction),
      role: a.role, roleLibelle: r.libelle('role', a.role), gerantPrincipal: a.estPrincipal, depuis: a.dateDebut }] : [];
  });
  return { ...ficheCentre(r, b),
    contratEnCours: contrat ? { reference: contrat.reference, typeContrat: contrat.typeContrat, typeLibelle: r.libelle('type_contrat', contrat.typeContrat), dateDebut: contrat.dateDebut, dateFin: contrat.dateFin } : null,
    equipe, etat: r.etatCentre(b) };
}

const ficheSociete = (r: Source, s: So) => ({ ...sans(s), statutLibelle: r.libelle('statut_societe', s.statut) });
export const societes = (r: Source) => r.societes.map((s) => ficheSociete(r, s));
export function societe(r: Source, code: number) {
  const s = r.societes.find((x) => x.code === code);
  if (!s) return null;
  return { ...ficheSociete(r, s), centres: r.boutiques.filter((b) => exploitation(r, b).societe?.id === s.id && b.statut !== 'ferme').map(resumeCentre) };
}

const fichePersonne = (r: Source, p: P) => ({ ...sans(p), fonctionLibelle: r.libelle('fonction', p.fonction), statutLibelle: r.libelle('statut_personne', p.statut) });
export function personnes(r: Source, f: { statut?: string; fonction?: string } = {}) {
  return r.personnes.filter((p) => (!f.statut || p.statut === f.statut) && (!f.fonction || p.fonction === f.fonction)).map((p) => fichePersonne(r, p));
}
export function personne(r: Source, matricule: number) {
  const p = r.personnes.find((x) => x.matricule === matricule);
  if (!p) return null;
  const affectations = r.affectations.filter((a) => a.idPersonne === p.id).sort((a, b) => (a.dateDebut < b.dateDebut ? 1 : -1)).map((a) => {
    const b = r.boutiques.find((x) => x.id === a.idBoutique), e = r.societes.find((x) => x.id === a.idSocieteEmployeur);
    return { centre: b ? resumeCentre(b) : null, employeur: e ? resumeSociete(e) : null, role: a.role, roleLibelle: r.libelle('role', a.role),
      gerantPrincipal: a.estPrincipal, depuis: a.dateDebut, jusquau: a.dateFin, enCours: r.enCours(a) };
  });
  return { ...fichePersonne(r, p), affectations };
}

/** Recherche rapide : 5 centres, 5 sociétés, 5 personnes au plus (comme la barre de recherche de l'application). */
export function recherche(r: Source, q: string) {
  if (q.trim().length < 2) return [];
  const c = r.boutiques.filter((b) => correspond([b.nomBoutique, b.ville, b.codePostal, b.email, b.adresse, 'n° ' + b.codeBoutique].join(' '), q)).slice(0, 5)
    .map((b) => ({ groupe: 'Centres' as const, libelle: b.nomBoutique, ...resumeCentre(b) }));
  const s = r.societes.filter((x) => correspond([x.raisonSociale, x.siren, x.ville].join(' '), q)).slice(0, 5)
    .map((x) => ({ groupe: 'Sociétés' as const, libelle: x.raisonSociale, ...resumeSociete(x) }));
  const p = r.personnes.filter((x) => correspond([x.prenom, x.nom, x.email, x.matricule].join(' '), q)).slice(0, 5)
    .map((x) => ({ groupe: 'Personnes' as const, libelle: x.prenom + ' ' + x.nom, matricule: x.matricule, fonction: x.fonction, fonctionLibelle: r.libelle('fonction', x.fonction) }));
  return [...c, ...s, ...p];
}

/** Les listes de choix, par domaine : pour traduire un code en libellé. */
export function listes(r: Source) {
  const o: Record<string, { code: string; libelle: string; actif: boolean }[]> = {};
  for (const c of r.codes) (o[c.domaine] ??= []).push({ code: c.code, libelle: c.libelle, actif: c.actif });
  return o;
}
