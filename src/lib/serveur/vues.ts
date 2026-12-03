/** Mise en forme des données pour les écrans (côté serveur) : une « Ligne » par carte. */
import type { Reseau } from './lecture';
import type { Ligne } from '@/components/ui/ListeInteractive';
import { dateFr, formaterSiren, grouper } from '../regles';

const MODE: Record<string, string> = { succursale: 'Succursale', franchise: 'Franchise' };
type Statut = Ligne['statut'];
const COMPLETE: Statut = { texte: 'Complète', ton: 'ok' };
const A_COMPLETER: Statut = { texte: 'À compléter', ton: 'alerte' };

/** Index communs aux listes : évite de reparcourir les affectations et contrats pour chaque carte. */
function index(r: Reseau) {
  const enCours = r.affectations.filter(r.enCours);
  return {
    soc: new Map(r.societes.map((s) => [s.id, s])), cen: new Map(r.boutiques.map((b) => [b.id, b])), pers: new Map(r.personnes.map((p) => [p.id, p])),
    equipeDe: grouper(enCours, (a) => a.idBoutique), postesDe: grouper(enCours, (a) => a.idPersonne),
    contratDe: new Map(r.contrats.filter(r.enCours).map((c) => [c.idBoutique, c])),
  };
}

export function lignesCentres(r: Reseau): Ligne[] {
  const { soc, pers, equipeDe, contratDe } = index(r);
  return r.boutiques.map((b) => {
    const e = r.etatCentre(b);
    const ferme = b.statut === 'ferme';
    const gerant = equipeDe.get(b.id)?.find((a) => a.estPrincipal);
    const pg = gerant ? pers.get(gerant.idPersonne) : undefined;
    const contrat = contratDe.get(b.id);
    const s = b.idSociete ? soc.get(b.idSociete) : undefined;
    const statut: Statut = ferme ? { texte: 'Fermé', ton: 'neutre' } : e.complete ? COMPLETE : A_COMPLETER;
    const mode = b.modeExploitation ? MODE[b.modeExploitation] : '';
    const tags = [b.zone ?? '', b.region ? 'r:' + b.region : '', b.departement ? 'd:' + b.departement : '', e.complete ? '' : 'acompleter', b.modeExploitation ?? 'sans_mode', ferme ? 'ferme' : 'ouvert',
      b.modeExploitation === 'franchise' && !contrat ? 'sans_contrat' : '', !gerant && !ferme ? 'sans_gerant' : ''].filter(Boolean);
    return {
      id: 'c' + b.codeBoutique, nom: b.nomBoutique, sous: 'N° ' + b.codeBoutique + ' · ' + (b.ville ?? '') + ' · ' + (b.zone ?? ''),
      cle: mode || '—', cleLib: b.modeExploitation ? (s ? 'exploité par ' + s.raisonSociale : '') : 'mode à compléter',
      statut, champs: [
        { l: 'Adresse', v: b.adresse }, { l: 'Code postal · ville', v: [b.codePostal, b.ville].filter(Boolean).join(' ') },
        { l: 'Département · zone', v: [b.departement, b.zone].filter(Boolean).join(' · ') }, { l: 'Téléphone', v: b.telephone }, { l: 'E-mail', v: b.email },
        { l: 'Société exploitante', v: s?.raisonSociale }, { l: 'Gérant principal', v: pg ? pg.prenom + ' ' + pg.nom : null },
        ...(e.manquants.length ? [{ l: 'À compléter', v: e.manquants.join(', ') }] : []),
      ],
      lien: '/centres/' + b.codeBoutique, action: 'J’ouvre la fiche', tags,
      tri: { nom: b.nomBoutique, ville: b.ville ?? '', zone: b.zone ?? '', mode, statut: statut.texte },
    };
  });
}

export function lignesSocietes(r: Reseau): Ligne[] {
  const centresDe = grouper(r.ouverts, (b) => b.idSociete);
  const salariesDe = grouper(r.affectations.filter(r.enCours), (a) => a.idSocieteEmployeur);
  return r.societes.map((s) => {
    const centres = centresDe.get(s.id)?.length ?? 0;
    const salaries = new Set(salariesDe.get(s.id)?.map((a) => a.idPersonne)).size;
    const complete = !!s.raisonSociale && (s.typeSociete === 'siege' || !!s.siren);
    const inactive = s.statut !== 'actif';
    const statut: Statut = inactive ? { texte: 'Inactive', ton: 'neutre' } : complete ? COMPLETE : A_COMPLETER;
    const type = s.typeSociete === 'siege' ? 'Siège' : 'Société franchisée';
    return {
      id: 's' + s.code, nom: s.raisonSociale, sous: type + ' · code ' + s.code, cle: String(centres), cleLib: 'centre' + (centres > 1 ? 's' : '') + ' exploité' + (centres > 1 ? 's' : ''),
      statut, champs: [
        { l: 'SIREN', v: s.siren ? formaterSiren(s.siren) : null }, { l: 'Adresse du siège social', v: [s.adresse, s.codePostal, s.ville].filter(Boolean).join(' ') || null },
        { l: 'Téléphone', v: s.telephone }, { l: 'E-mail', v: s.email }, { l: 'Salariés (selon les affectations)', v: String(salaries) },
      ],
      lien: '/societes/' + s.code, action: 'J’ouvre la fiche', tags: [s.typeSociete, complete ? '' : 'acompleter', inactive ? 'inactive' : ''].filter(Boolean),
      tri: { nom: s.raisonSociale, type, centres, statut: statut.texte },
    };
  });
}

export function lignesPersonnes(r: Reseau): Ligne[] {
  const { cen, soc, postesDe } = index(r);
  const nomCentre = (idBoutique: number | null) => (idBoutique == null ? 'Siège' : cen.get(idBoutique)?.nomBoutique ?? '');
  return r.personnes.map((p) => {
    const postes = postesDe.get(p.id) ?? [];
    const principal = postes.find((a) => a.estPrincipal) ?? postes[0];
    const centre = principal ? nomCentre(principal.idBoutique) : '';
    const complete = !!(p.nom && p.prenom && p.fonction);
    const inactive = p.statut !== 'actif';
    const statut: Statut = inactive ? { texte: 'Inactive', ton: 'neutre' } : complete ? COMPLETE : A_COMPLETER;
    const employeurs = [...new Set(postes.map((a) => soc.get(a.idSocieteEmployeur)?.raisonSociale).filter(Boolean))].join(' et ');
    const fonction = r.libelle('fonction', p.fonction);
    return {
      id: 'p' + p.matricule, nom: p.prenom + ' ' + p.nom, sous: fonction + ' · matricule ' + p.matricule,
      cle: centre || 'Sans poste', cleLib: principal ? r.libelle('role', principal.role) + (principal.estPrincipal ? ' · gérant principal' : '') : '',
      statut, champs: [
        { l: 'Fonction (métier)', v: fonction }, { l: 'Qualification ou diplôme', v: p.qualification },
        { l: 'Employeur (déduit des postes)', v: employeurs || null }, { l: 'E-mail', v: p.email },
        ...postes.map((a) => ({ l: 'Poste', v: (a.idBoutique == null ? 'Siège (services centraux)' : nomCentre(a.idBoutique)) + ' · ' + r.libelle('role', a.role) + ' · depuis le ' + dateFr(a.dateDebut) })),
      ],
      lien: '/personnes/' + p.matricule, action: 'J’ouvre la fiche',
      tags: [postes.some((a) => a.estPrincipal) ? 'gerant' : '', postes.length ? '' : 'sans_poste', postes.some((a) => a.idBoutique == null) ? 'siege' : '', p.qualification ? '' : 'sans_qualif', inactive ? 'inactive' : ''].filter(Boolean),
      tri: { nom: p.nom + ' ' + p.prenom, fonction, centre, statut: statut.texte },
      affiche: { nom: p.prenom + ' ' + p.nom },
    };
  });
}

export function lignesContrats(r: Reseau): Ligne[] {
  const { cen, soc, contratDe } = index(r);
  const lignes: Ligne[] = r.contrats.map((c) => {
    const b = cen.get(c.idBoutique)!; const s = soc.get(c.idSociete)!;
    const etat = r.enCours(c) ? 'En cours' : c.dateDebut > r.jour ? 'À venir' : 'Terminé';
    const enCours = etat === 'En cours';
    return {
      id: 'k' + c.id, nom: b.nomBoutique, sous: 'Franchisé : ' + s.raisonSociale, cle: dateFr(c.dateDebut), cleLib: 'début du contrat',
      statut: { texte: etat, ton: enCours ? 'ok' : 'neutre' }, champs: [
        { l: 'Société franchisée', v: s.raisonSociale }, { l: 'Début', v: dateFr(c.dateDebut) }, { l: 'Fin prévue', v: c.dateFin ? dateFr(c.dateFin) : 'Non connue' },
        { l: 'Référence', v: c.reference }, { l: 'Type de contrat', v: c.typeContrat ? r.libelle('type_contrat', c.typeContrat) : null },
      ],
      lien: '/centres/' + b.codeBoutique + (enCours ? '?geste=exploitant' : ''), action: enCours ? 'Je change d’exploitant' : 'Voir le centre',
      tags: [enCours ? 'en_cours' : etat === 'À venir' ? 'a_venir' : 'termine'],
      tri: { nom: b.nomBoutique, societe: s.raisonSociale, debut: c.dateDebut, statut: etat }, affiche: { debut: dateFr(c.dateDebut) },
    };
  });
  for (const b of r.ouverts) {
    if (b.modeExploitation !== 'franchise' || contratDe.has(b.id)) continue;
    lignes.push({
      id: 'f' + b.codeBoutique, nom: b.nomBoutique, sous: 'Aucun contrat enregistré', cle: '—', cleLib: 'date à compléter',
      statut: { texte: 'Sans contrat', ton: 'alerte' }, champs: [{ l: 'Société exploitante', v: b.idSociete ? soc.get(b.idSociete)?.raisonSociale : null }],
      lien: '/centres/' + b.codeBoutique + '?geste=exploitant', action: 'J’ajoute le contrat', tags: ['sans_contrat'],
      tri: { nom: b.nomBoutique, societe: '', debut: '', statut: 'Sans contrat' },
    });
  }
  return lignes;
}
