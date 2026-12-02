/** Mise en forme des données pour les écrans (côté serveur) : une « Ligne » par carte. */
import type { Reseau } from './lecture';
import type { Ligne } from '@/components/ui/ListeInteractive';
import { dateFr, formaterSiren } from '../regles';

const MODE: Record<string, string> = { succursale: 'Succursale', franchise: 'Franchise' };

export function lignesCentres(r: Reseau): Ligne[] {
  const soc = new Map(r.societes.map((s) => [s.id, s]));
  return r.boutiques.map((b) => {
    const e = r.etatCentre(b);
    const ferme = b.statut === 'ferme';
    const gerant = r.affectations.find((a) => a.idBoutique === b.id && a.estPrincipal && r.enCours(a));
    const pg = gerant ? r.personnes.find((p) => p.id === gerant.idPersonne) : undefined;
    const contrat = r.contrats.find((c) => c.idBoutique === b.id && r.enCours(c));
    const s = b.idSociete ? soc.get(b.idSociete) : undefined;
    const statut = ferme ? { texte: 'Fermé', ton: 'neutre' as const } : e.complete ? { texte: 'Complète', ton: 'ok' as const } : { texte: 'À compléter', ton: 'alerte' as const };
    const tags = [b.zone ?? '', b.region ? 'r:' + b.region : '', b.departement ? 'd:' + b.departement : '', e.complete ? '' : 'acompleter', b.modeExploitation ?? 'sans_mode', ferme ? 'ferme' : 'ouvert',
      b.modeExploitation === 'franchise' && !contrat ? 'sans_contrat' : '', !gerant && !ferme ? 'sans_gerant' : ''].filter(Boolean);
    return {
      id: 'c' + b.codeBoutique, nom: b.nomBoutique, sous: 'N° ' + b.codeBoutique + ' · ' + (b.ville ?? '') + ' · ' + (b.zone ?? ''),
      cle: b.modeExploitation ? MODE[b.modeExploitation] : '—', cleLib: b.modeExploitation ? (s ? 'exploité par ' + s.raisonSociale : '') : 'mode à compléter',
      statut, champs: [
        { l: 'Adresse', v: b.adresse }, { l: 'Code postal · ville', v: [b.codePostal, b.ville].filter(Boolean).join(' ') },
        { l: 'Département · zone', v: [b.departement, b.zone].filter(Boolean).join(' · ') }, { l: 'Téléphone', v: b.telephone }, { l: 'E-mail', v: b.email },
        { l: 'Société exploitante', v: s?.raisonSociale }, { l: 'Gérant principal', v: pg ? pg.prenom + ' ' + pg.nom : null },
        ...(e.manquants.length ? [{ l: 'À compléter', v: e.manquants.join(', ') }] : []),
      ],
      lien: '/centres/' + b.codeBoutique, action: 'J’ouvre la fiche', tags,
      tri: { nom: b.nomBoutique, ville: b.ville ?? '', zone: b.zone ?? '', mode: b.modeExploitation ? MODE[b.modeExploitation] : '', statut: statut.texte },
    };
  });
}

export function lignesSocietes(r: Reseau): Ligne[] {
  return r.societes.map((s) => {
    const centres = r.boutiques.filter((b) => b.idSociete === s.id && b.statut !== 'ferme');
    const salaries = new Set(r.affectations.filter((a) => a.idSocieteEmployeur === s.id && r.enCours(a)).map((a) => a.idPersonne)).size;
    const complete = !!s.raisonSociale && (s.typeSociete === 'siege' || !!s.siren);
    const inactive = s.statut !== 'actif';
    const statut = inactive ? { texte: 'Inactive', ton: 'neutre' as const } : complete ? { texte: 'Complète', ton: 'ok' as const } : { texte: 'À compléter', ton: 'alerte' as const };
    const type = s.typeSociete === 'siege' ? 'Siège' : 'Société franchisée';
    return {
      id: 's' + s.code, nom: s.raisonSociale, sous: type + ' · code ' + s.code, cle: String(centres.length), cleLib: 'centre' + (centres.length > 1 ? 's' : '') + ' exploité' + (centres.length > 1 ? 's' : ''),
      statut, champs: [
        { l: 'SIREN', v: s.siren ? formaterSiren(s.siren) : null }, { l: 'Adresse du siège social', v: [s.adresse, s.codePostal, s.ville].filter(Boolean).join(' ') || null },
        { l: 'Téléphone', v: s.telephone }, { l: 'E-mail', v: s.email }, { l: 'Salariés (selon les affectations)', v: String(salaries) },
      ],
      lien: '/societes/' + s.code, action: 'J’ouvre la fiche', tags: [s.typeSociete, complete ? '' : 'acompleter', inactive ? 'inactive' : ''].filter(Boolean),
      tri: { nom: s.raisonSociale, type, centres: centres.length, statut: statut.texte },
    };
  });
}

export function lignesPersonnes(r: Reseau): Ligne[] {
  const cen = new Map(r.boutiques.map((b) => [b.id, b]));
  const soc = new Map(r.societes.map((s) => [s.id, s]));
  return r.personnes.map((p) => {
    const postes = r.affectations.filter((a) => a.idPersonne === p.id && r.enCours(a));
    const principal = postes.find((a) => a.estPrincipal) ?? postes[0];
    const centre = principal ? (principal.idBoutique == null ? 'Siège' : cen.get(principal.idBoutique)?.nomBoutique ?? '') : '';
    const complete = !!(p.nom && p.prenom && p.fonction) ;
    const inactive = p.statut !== 'actif';
    const statut = inactive ? { texte: 'Inactive', ton: 'neutre' as const } : complete ? { texte: 'Complète', ton: 'ok' as const } : { texte: 'À compléter', ton: 'alerte' as const };
    const employeurs = [...new Set(postes.map((a) => soc.get(a.idSocieteEmployeur)?.raisonSociale).filter(Boolean))].join(' et ');
    return {
      id: 'p' + p.matricule, nom: p.prenom + ' ' + p.nom, sous: r.libelle('fonction', p.fonction) + ' · matricule ' + p.matricule,
      cle: centre || 'Sans poste', cleLib: principal ? r.libelle('role', principal.role) + (principal.estPrincipal ? ' · gérant principal' : '') : '',
      statut, champs: [
        { l: 'Fonction (métier)', v: r.libelle('fonction', p.fonction) }, { l: 'Qualification ou diplôme', v: p.qualification },
        { l: 'Employeur (déduit des postes)', v: employeurs || null }, { l: 'E-mail', v: p.email },
        ...postes.map((a) => ({ l: 'Poste', v: (a.idBoutique == null ? 'Siège (services centraux)' : cen.get(a.idBoutique)?.nomBoutique ?? '') + ' · ' + r.libelle('role', a.role) + ' · depuis le ' + dateFr(a.dateDebut) })),
      ],
      lien: '/personnes/' + p.matricule, action: 'J’ouvre la fiche',
      tags: [postes.some((a) => a.estPrincipal) ? 'gerant' : '', postes.length ? '' : 'sans_poste', postes.some((a) => a.idBoutique == null) ? 'siege' : '', p.qualification ? '' : 'sans_qualif', inactive ? 'inactive' : ''].filter(Boolean),
      tri: { nom: p.nom + ' ' + p.prenom, fonction: r.libelle('fonction', p.fonction), centre, statut: statut.texte },
      affiche: { nom: p.prenom + ' ' + p.nom },
    };
  });
}

export function lignesContrats(r: Reseau): Ligne[] {
  const cen = new Map(r.boutiques.map((b) => [b.id, b]));
  const soc = new Map(r.societes.map((s) => [s.id, s]));
  const lignes: Ligne[] = r.contrats.map((c) => {
    const b = cen.get(c.idBoutique)!; const s = soc.get(c.idSociete)!;
    const etat = r.enCours(c) ? 'En cours' : c.dateDebut > r.jour ? 'À venir' : 'Terminé';
    return {
      id: 'k' + c.id, nom: b.nomBoutique, sous: 'Franchisé : ' + s.raisonSociale, cle: dateFr(c.dateDebut), cleLib: 'début du contrat',
      statut: { texte: etat, ton: etat === 'En cours' ? 'ok' : 'neutre' }, champs: [
        { l: 'Société franchisée', v: s.raisonSociale }, { l: 'Début', v: dateFr(c.dateDebut) }, { l: 'Fin prévue', v: c.dateFin ? dateFr(c.dateFin) : 'Non connue' },
        { l: 'Référence', v: c.reference }, { l: 'Type de contrat', v: c.typeContrat ? r.libelle('type_contrat', c.typeContrat) : null },
      ],
      lien: '/centres/' + b.codeBoutique + (etat === 'En cours' ? '?geste=exploitant' : ''), action: etat === 'En cours' ? 'Je change d’exploitant' : 'Voir le centre',
      tags: [etat === 'En cours' ? 'en_cours' : etat === 'À venir' ? 'a_venir' : 'termine'],
      tri: { nom: b.nomBoutique, societe: s.raisonSociale, debut: c.dateDebut, statut: etat }, affiche: { debut: dateFr(c.dateDebut) },
    };
  });
  for (const b of r.boutiques) {
    if (b.modeExploitation !== 'franchise' || b.statut === 'ferme' || r.contrats.some((c) => c.idBoutique === b.id && r.enCours(c))) continue;
    lignes.push({
      id: 'f' + b.codeBoutique, nom: b.nomBoutique, sous: 'Aucun contrat enregistré', cle: '—', cleLib: 'date à compléter',
      statut: { texte: 'Sans contrat', ton: 'alerte' }, champs: [{ l: 'Société exploitante', v: b.idSociete ? soc.get(b.idSociete)?.raisonSociale : null }],
      lien: '/centres/' + b.codeBoutique + '?geste=exploitant', action: 'J’ajoute le contrat', tags: ['sans_contrat'],
      tri: { nom: b.nomBoutique, societe: '', debut: '', statut: 'Sans contrat' },
    });
  }
  return lignes;
}
