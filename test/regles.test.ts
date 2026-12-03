import { describe, it, expect } from 'vitest';
import {
  deduireLocalisation, formaterTelephone, formaterNom, sirenValide, emailValide, veille, enCours, seChevauchent,
  etatFiche, controleRattachement, pointsAFaire, trier, basculerCritere, correspond, dateFr, dateIso, enCode, grouper,
} from '../src/lib/regles';
import { peut, ROLES, INFO_ROLES } from '../src/lib/roles';

describe('localisation (règle 8)', () => {
  it('déduit département, zone et région', () => {
    expect(deduireLocalisation('75016')).toEqual({ departement: '75', zone: 'Paris', region: 'Île-de-France' });
    expect(deduireLocalisation('77500')).toMatchObject({ zone: 'Île-de-France' });
    expect(deduireLocalisation('02100')).toEqual({ departement: '02', zone: 'Province', region: 'Hauts-de-France' });
    expect(deduireLocalisation('20000')).toMatchObject({ departement: '2A', region: 'Corse' });
    expect(deduireLocalisation('20200')).toMatchObject({ departement: '2B' });
    expect(deduireLocalisation('97100').region).toBe('Information à compléter');
    expect(deduireLocalisation('7501').departement).toBeNull();
  });
});

describe('formats', () => {
  it('met en forme et contrôle', () => {
    expect(formaterTelephone('0153602913')).toBe('01 53 60 29 13');
    expect(formaterNom('PARIS')).toBe('Paris');
    expect(formaterNom('saint-quentin')).toBe('Saint-Quentin');
    expect(sirenValide('123 456 789')).toBe(true);
    expect(sirenValide('12345')).toBe(false);
    expect(emailValide('a@b.fr')).toBe(true);
    expect(emailValide('a@b')).toBe(false);
    expect(dateFr('2025-01-01')).toBe('1er janvier 2025');
  });
});

describe('dates', () => {
  it('veille, en cours, chevauchement', () => {
    expect(veille('2026-03-01')).toBe('2026-02-28');
    expect(enCours({ dateDebut: '2026-01-01', dateFin: null }, '2026-06-01')).toBe(true);
    expect(enCours({ dateDebut: '2026-01-01', dateFin: '2026-02-01' }, '2026-06-01')).toBe(false);
    expect(seChevauchent({ dateDebut: '2026-01-01', dateFin: '2026-06-30' }, { dateDebut: '2026-06-30' })).toBe(true);
    expect(seChevauchent({ dateDebut: '2026-01-01', dateFin: '2026-06-29' }, { dateDebut: '2026-06-30' })).toBe(false);
  });
});

describe('complétude (règle 10)', () => {
  it('complète seulement si tout est rempli et rien ne bloque', () => {
    const b = { nomBoutique: 'Meaux', modeExploitation: null, idSociete: null, statut: 'actif', codePostal: '77100', ville: 'Meaux' };
    expect(etatFiche('boutique', b)).toEqual({ complete: false, manquants: ['Mode d’exploitation', 'Société exploitante'] });
    expect(etatFiche('boutique', { ...b, modeExploitation: 'succursale', idSociete: 1 }).complete).toBe(true);
    expect(etatFiche('boutique', { ...b, modeExploitation: 'succursale', idSociete: 1 }, 1).complete).toBe(false);
  });
});

describe('rattachement (règle 1)', () => {
  it('succursale → Siège, franchise → franchisée', () => {
    expect(controleRattachement('succursale', 'siege')).toBeNull();
    expect(controleRattachement('succursale', 'franchisee')).toMatch(/Siège/);
    expect(controleRattachement('franchise', 'siege')).toMatch(/franchisée/);
  });
});

describe('À faire', () => {
  const base = {
    societes: [{ id: 1, code: 1, raisonSociale: 'Siège', typeSociete: 'siege' as const, siren: null, statut: 'actif' }, { id: 2, code: 2, raisonSociale: 'Franchise SAS', typeSociete: 'franchisee' as const, siren: null, statut: 'actif' }],
    personnes: [],
    boutiques: [
      { id: 1, codeBoutique: 1, nomBoutique: 'Monge', modeExploitation: 'succursale' as const, idSociete: 1, statut: 'actif', codePostal: '75005', ville: 'Paris', dateFin: null },
      { id: 2, codeBoutique: 2, nomBoutique: 'Meaux', modeExploitation: null, idSociete: null, statut: 'actif', codePostal: '77100', ville: 'Meaux', dateFin: null },
      { id: 3, codeBoutique: 3, nomBoutique: 'Chelles', modeExploitation: 'franchise' as const, idSociete: 2, statut: 'actif', codePostal: '77500', ville: 'Chelles', dateFin: null },
    ],
    affectations: [{ id: 1, idPersonne: 1, idBoutique: 1, idSocieteEmployeur: 1, role: 'gerant', estPrincipal: true, dateDebut: '2020-01-01', dateFin: null }],
    contrats: [],
  };
  it('liste les manques, les plus importants en premier', () => {
    const p = pointsAFaire(base, '2026-12-02');
    expect(p.map((x) => x.type)).toEqual(['sans_gerant', 'sans_contrat', 'sans_gerant', 'mode', 'siren']);
    expect(p[0].niveau).toBe('al');
    expect(p.find((x) => x.type === 'siren')!.detail).toBe('Franchise SAS');
  });
  it('signale un employeur incohérent', () => {
    const d = { ...base, affectations: [...base.affectations, { id: 2, idPersonne: 2, idBoutique: 3, idSocieteEmployeur: 1, role: 'collaborateur', estPrincipal: false, dateDebut: '2024-01-01', dateFin: null }] };
    expect(pointsAFaire(d, '2026-12-02').some((x) => x.type === 'employeur')).toBe(true);
  });
});

describe('tri multi-critère et recherche', () => {
  const L = [{ n: 'Meaux', s: 'B' }, { n: 'Chelles', s: 'A' }, { n: 'Monge', s: '' }, { n: 'Auteuil', s: 'A' }];
  it('trie par plusieurs critères, vides en dernier', () => {
    const r = trier(L, [{ cle: 's', sens: 1 }, { cle: 'n', sens: -1 }], (l, k) => (l as any)[k]);
    expect(r.map((x) => x.n)).toEqual(['Chelles', 'Auteuil', 'Meaux', 'Monge']);
    const r2 = trier(L, [{ cle: 's', sens: -1 }], (l, k) => (l as any)[k]);
    expect(r2[r2.length - 1].n).toBe('Monge');
  });
  it('bascule croissant → décroissant → retrait', () => {
    let c = basculerCritere([], 'n');
    expect(c).toEqual([{ cle: 'n', sens: 1 }]);
    c = basculerCritere(c, 's'); c = basculerCritere(c, 'n');
    expect(c).toEqual([{ cle: 'n', sens: -1 }, { cle: 's', sens: 1 }]);
    expect(basculerCritere(c, 'n')).toEqual([{ cle: 's', sens: 1 }]);
  });
  it('recherche sans accents, tous les mots', () => {
    expect(correspond('Île-de-France Chelles', 'ile chelles')).toBe(true);
    expect(correspond('Île-de-France Chelles', 'ile meaux')).toBe(false);
  });
});

describe('utilitaires', () => {
  it('la date du jour suit l’heure de Paris, pas UTC', () => {
    expect(dateIso(new Date('2026-07-01T22:30:00Z'))).toBe('2026-07-02'); // 00 h 30 à Paris en été
    expect(dateIso(new Date('2026-01-15T23:30:00Z'))).toBe('2026-01-16'); // 00 h 30 à Paris en hiver
    expect(dateIso(new Date('2026-03-10T12:00:00Z'))).toBe('2026-03-10');
  });
  it('fabrique un code technique à partir d’un libellé', () => {
    expect(enCode('Gérant principal')).toBe('gerant_principal');
    expect(enCode('  Sociétés & co. ')).toBe('societes_co');
    expect(enCode('Listes de choix')).toBe('listes_de_choix');
  });
  it('regroupe par clé en gardant l’ordre', () => {
    const g = grouper([{ b: 1, n: 'a' }, { b: 2, n: 'b' }, { b: 1, n: 'c' }], (x) => x.b);
    expect(g.get(1)?.map((x) => x.n)).toEqual(['a', 'c']);
    expect(g.get(2)?.length).toBe(1);
    expect(g.has(3)).toBe(false);
  });
});

describe('rôles', () => {
  it('chaque rôle inclut les droits des précédents', () => {
    expect(peut('lecteur', 'utilisateur')).toBe(false);
    expect(peut('utilisateur', 'utilisateur')).toBe(true);
    expect(peut('referent', 'administrateur')).toBe(false);
    expect(peut('administrateur', 'lecteur')).toBe(true);
    expect(ROLES.every((r) => INFO_ROLES[r].ajoute.length > 0)).toBe(true);
  });
});
