/**
 * Test d'intégration sur une vraie base PostgreSQL (ignoré si TEST_DATABASE_URL n'est pas défini).
 *   TEST_DATABASE_URL=postgres://mdm:mdm@localhost:5432/mdm_test npm test
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { Pool } from 'pg';

const URL_TEST = process.env.TEST_DATABASE_URL;
const d = URL_TEST ? describe : describe.skip;

d('gestes sur une vraie base', () => {
  let G: typeof import('../src/lib/serveur/gestes');
  let pool: Pool;
  const q = async (s: string, p: unknown[] = []) => (await pool.query(s, p)).rows;
  beforeAll(async () => {
    process.env.DATABASE_URL = URL_TEST;
    pool = new Pool({ connectionString: URL_TEST });
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS drizzle CASCADE;');
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { migrate } = await import('drizzle-orm/node-postgres/migrator');
    await migrate(drizzle(pool), { migrationsFolder: './drizzle' });
    await pool.query(`INSERT INTO referentiel_code (domaine, code, libelle, systeme) VALUES
      ('statut_centre','actif','Actif',true),('statut_centre','en_ouverture','En ouverture',true),('statut_centre','ferme','Fermé',true),
      ('statut_societe','actif','Active',true),('statut_personne','actif','Active',true),('fonction','audioprothesiste','Audioprothésiste',false),
      ('role','gerant','Gérant',true),('role','collaborateur','Collaborateur',true),('type_contrat','franchise','Contrat de franchise',true)`);
    await pool.query(`INSERT INTO societe (code, raison_sociale, type_societe) VALUES (1,'Siège','siege')`);
    await pool.query(`SELECT setval('societe_code_seq', 1)`);
    G = await import('../src/lib/serveur/gestes');
  });

  it('ouvre, cède, compose l’équipe et ferme un centre, avec journal', async () => {
    const a = await G.enregistrerSociete('test', null, { raisonSociale: 'Audition Est SAS', typeSociete: 'franchisee', siren: '123 456 789' });
    const b = await G.enregistrerSociete('test', null, { raisonSociale: 'Audition Ouest SAS', typeSociete: 'franchisee' });
    expect(a.code).toBe(2);
    await expect(G.enregistrerSociete('test', null, { raisonSociale: 'Autre', typeSociete: 'siege' })).rejects.toThrow();

    const { codeBoutique } = await G.ouvrirCentre('test', { nomBoutique: 'Chelles', modeExploitation: 'franchise', adresse: '13 Avenue du Marechal Foch', codePostal: '77500', ville: 'CHELLES', idSociete: a.id, dateOuverture: '2025-01-01' });
    const [bq] = await q('SELECT * FROM boutique WHERE code_boutique=$1', [codeBoutique]);
    expect(bq.zone).toBe('Île-de-France'); expect(bq.ville).toBe('Chelles'); expect(bq.departement).toBe('77');
    expect((await q('SELECT * FROM contrat WHERE id_boutique=$1', [bq.id])).length).toBe(1);

    // Succursale exploitée par une franchisée : refusé.
    await expect(G.ouvrirCentre('test', { nomBoutique: 'X', modeExploitation: 'franchise', adresse: 'a', codePostal: '75001', ville: 'Paris', idSociete: 1, dateOuverture: '2025-01-01' })).rejects.toThrow(/franchisée/);

    // Équipe : gérant principal puis remplacement.
    const g1 = await G.ajouterPersonne('test', { codeBoutique, nouvelle: { nom: 'martin', prenom: 'anne', fonction: 'audioprothesiste' }, role: 'collaborateur', estPrincipal: true, dateDebut: '2025-01-01' });
    const g2 = await G.ajouterPersonne('test', { codeBoutique, nouvelle: { nom: 'durand', prenom: 'paul', fonction: 'audioprothesiste' }, role: 'collaborateur', estPrincipal: true, dateDebut: '2025-06-01' });
    const [ancien] = await q('SELECT * FROM affectation WHERE id=$1', [g1.idAffectation]);
    expect(ancien.date_fin).toBeTruthy(); expect(ancien.role).toBe('gerant');
    // Même personne, même période : refusé par la base.
    const [p2] = await q('SELECT id_personne FROM affectation WHERE id=$1', [g2.idAffectation]);
    await expect(G.ajouterPersonne('test', { codeBoutique, idPersonne: p2.id_personne, role: 'collaborateur', estPrincipal: false, dateDebut: '2025-07-01' })).rejects.toMatchObject({ cause: { constraint: 'affectation_sans_chevauchement' } });

    // Cession : l'ancien contrat se termine la veille, l'employeur reste à mettre à jour.
    const r = await G.changerExploitant('test', { codeBoutique, idSociete: b.id, dateReprise: '2026-03-01' });
    expect(r.aMettreAJour).toBe(1);
    const cs = await q('SELECT date_debut::text, date_fin::text FROM contrat WHERE id_boutique=$1 ORDER BY date_debut', [bq.id]);
    expect(cs).toEqual([{ date_debut: '2025-01-01', date_fin: '2026-02-28' }, { date_debut: '2026-03-01', date_fin: null }]);
    await expect(G.changerExploitant('test', { codeBoutique, idSociete: b.id, dateReprise: '2026-04-01' })).rejects.toThrow(/exploitant actuel/);

    // Corriger : passer en succursale avec un contrat en cours est refusé.
    await expect(G.corrigerCentre('test', codeBoutique, { modeExploitation: 'succursale' })).rejects.toThrow(/contrat/);
    const n = await G.corrigerCentre('test', codeBoutique, { codePostal: '75014', telephone: '0143205091' });
    expect(n.zone).toBe('Paris'); expect(n.telephone).toBe('01 43 20 50 91');

    // Fermeture : postes et contrat terminés, rien supprimé.
    const f = await G.fermerCentre('test', { codeBoutique, dateFermeture: '2026-12-31' });
    expect(f).toEqual({ postes: 1, contrats: 1 });
    expect((await q('SELECT statut FROM boutique WHERE code_boutique=$1', [codeBoutique]))[0].statut).toBe('ferme');

    // Aucune suppression, codes figés, journal complet.
    await expect(pool.query('DELETE FROM boutique WHERE code_boutique=$1', [codeBoutique])).rejects.toThrow(/Suppression interdite/);
    await expect(pool.query('UPDATE boutique SET code_boutique=999 WHERE code_boutique=$1', [codeBoutique])).rejects.toThrow(/ne change jamais/);
    const j = await q('SELECT geste, count(*)::int n FROM journal GROUP BY geste ORDER BY geste');
    expect(j.map((x) => x.geste)).toEqual(['ajouter_personne', 'changer_exploitant', 'corriger', 'fermer_centre', 'ouvrir_centre', 'societe']);
  });

  it('ajoute et retire un poste au Siège, sans centre', async () => {
    const a = await G.ajouterPersonne('test', { codeBoutique: null, nouvelle: { nom: 'leroy', prenom: 'julie', fonction: 'audioprothesiste' }, role: 'collaborateur', estPrincipal: false, dateDebut: '2025-01-01' });
    const [aff] = await q('SELECT a.id_boutique, s.type_societe FROM affectation a JOIN societe s ON s.id = a.id_societe_employeur WHERE a.id=$1', [a.idAffectation]);
    expect(aff).toEqual({ id_boutique: null, type_societe: 'siege' });
    expect(a.matricule).toBeGreaterThan(0);
    const [p] = await q('SELECT id_personne FROM affectation WHERE id=$1', [a.idAffectation]);
    // Deux postes au Siège sur la même période : refusé.
    await expect(G.ajouterPersonne('test', { codeBoutique: null, idPersonne: p.id_personne, role: 'collaborateur', estPrincipal: false, dateDebut: '2025-06-01' })).rejects.toThrow(/déjà un poste au Siège/);
    // Gérant principal au Siège : refusé par le geste et par la base.
    await expect(G.ajouterPersonne('test', { codeBoutique: null, idPersonne: p.id_personne, role: 'gerant', estPrincipal: true, dateDebut: '2026-01-01' })).rejects.toThrow(/gérant principal/);
    await expect(pool.query("INSERT INTO affectation (id_personne, id_societe_employeur, role, est_principal, date_debut) VALUES ($1, 1, 'gerant', true, '2030-01-01')", [p.id_personne])).rejects.toMatchObject({ constraint: 'affectation_siege_sans_gerant' });
    // Employeur autre que le Siège sans centre : refusé par la base.
    const [f] = await q("SELECT id FROM societe WHERE type_societe = 'franchisee' LIMIT 1");
    await expect(pool.query("INSERT INTO affectation (id_personne, id_societe_employeur, role, date_debut) VALUES ($1, $2, 'collaborateur', '2030-01-01')", [p.id_personne, f.id])).rejects.toMatchObject({ constraint: 'affectation_siege_employeur' });
    // Départ du Siège.
    await G.retirerPersonne('test', { idAffectation: a.idAffectation, dateFin: '2025-12-31' });
    const [fin] = await q('SELECT date_fin::text FROM affectation WHERE id=$1', [a.idAffectation]);
    expect(fin.date_fin).toBe('2025-12-31');
  });

  it('gère les comptes : création, mots de passe, désactivation, dernier administrateur', async () => {
    const C = await import('../src/lib/serveur/comptes');
    const bcrypt = (await import('bcryptjs')).default;
    const ref = await C.creerCompte('test', { identifiant: 'Chef', nom: 'Chef', role: 'administrateur', motDePasse: 'motdepasse-1' });
    expect(ref.identifiant).toBe('chef');
    await expect(C.creerCompte('test', { identifiant: 'chef', nom: 'Autre', role: 'utilisateur', motDePasse: 'motdepasse-1' })).rejects.toThrow(/déjà pris/);
    await expect(C.creerCompte('test', { identifiant: 'court', nom: 'X', role: 'utilisateur', motDePasse: 'court' })).rejects.toThrow(/10 caractères/);
    const u = await C.creerCompte('test', { identifiant: 'marie', nom: 'Marie', role: 'utilisateur', motDePasse: 'motdepasse-1' });
    // L'administrateur redéfinit un mot de passe.
    await C.definirMotDePasse('test', u.id, 'nouveau-secret-2');
    const [h] = await q('SELECT mot_de_passe_hash FROM utilisateur WHERE id=$1', [u.id]);
    expect(await bcrypt.compare('nouveau-secret-2', h.mot_de_passe_hash)).toBe(true);
    // Chacun change le sien, avec l'actuel.
    await expect(C.changerMonMotDePasse('test', u.id, 'faux-mot-de-passe', 'encore-autre-3')).rejects.toThrow(/actuel/);
    await C.changerMonMotDePasse('test', u.id, 'nouveau-secret-2', 'encore-autre-3');
    // Jamais le mot de passe ni son empreinte dans le journal.
    const j = await q("SELECT avant::text, apres::text FROM journal WHERE table_nom='utilisateur'");
    expect(j.length).toBeGreaterThan(0);
    expect(j.some((l) => /\$2[aby]\$|nouveau-secret|encore-autre|motdepasse/.test((l.avant ?? '') + (l.apres ?? '')))).toBe(false);
    // Le dernier administrateur actif ne peut être ni désactivé ni rétrogradé ; on ne se désactive pas soi-même.
    await expect(C.modifierCompte('test', u.id, ref.id, { actif: false, role: 'administrateur', nom: 'Chef' })).rejects.toThrow(/dernier administrateur/);
    await expect(C.modifierCompte('test', u.id, ref.id, { actif: true, role: 'referent', nom: 'Chef' })).rejects.toThrow(/dernier administrateur/);
    await expect(C.modifierCompte('test', ref.id, ref.id, { actif: false, role: 'administrateur', nom: 'Chef' })).rejects.toThrow(/propre compte/);
    const n = await C.modifierCompte('test', ref.id, u.id, { actif: false, role: 'utilisateur', nom: 'Marie' });
    expect(n.actif).toBe(false);
    // Chaque changement de mot de passe, de rôle ou d'accès ferme les sessions ouvertes (version + 1) ; un simple renommage non.
    expect(n.versionSession).toBe(3);
    const r = await C.modifierCompte('test', ref.id, u.id, { actif: false, role: 'utilisateur', nom: 'Marie D.' });
    expect(r.versionSession).toBe(3);
  });

  it('freine les essais de connexion répétés et les note sans mot de passe', async () => {
    const K = await import('../src/lib/serveur/connexions');
    const t0 = new Date();
    expect(await K.attenteAvantEssai('paul', '10.0.0.1', t0)).toBe(0);
    for (let i = 0; i < K.FREIN.parCompte; i++) await K.noterConnexion({ identifiant: 'paul', reussie: false, motif: 'mot_de_passe', ip: '10.0.0.1' });
    const attente = await K.attenteAvantEssai('paul', '10.0.0.1');
    expect(attente).toBeGreaterThan(0);
    expect(attente).toBeLessThanOrEqual(K.FREIN.minutes);
    // Les essais mis en attente ne prolongent pas l'attente ; un autre compte depuis une autre adresse n'est pas gêné.
    await K.noterConnexion({ identifiant: 'paul', reussie: false, motif: 'attente', ip: '10.0.0.1' });
    expect(await K.attenteAvantEssai('jeanne', '10.0.0.2')).toBe(0);
    // Passé 15 minutes, on peut réessayer.
    expect(await K.attenteAvantEssai('paul', '10.0.0.3', new Date(Date.now() + 16 * 60_000))).toBe(0);
    // Par adresse : 20 échecs sur des comptes différents bloquent l'adresse, pas les autres.
    for (let i = 0; i < K.FREIN.parAdresse; i++) await K.noterConnexion({ identifiant: 'essai' + i, reussie: false, motif: 'inconnu', ip: '10.0.0.9' });
    expect(await K.attenteAvantEssai('nouveau', '10.0.0.9')).toBeGreaterThan(0);
    expect(await K.attenteAvantEssai('nouveau', '10.0.0.8')).toBe(0);
    // Une connexion réussie remet le compteur du compte à zéro.
    await K.noterConnexion({ identifiant: 'paul', reussie: true, ip: '10.0.0.4' });
    expect(await K.attenteAvantEssai('paul', '10.0.0.4')).toBe(0);
    const { liste, echecs24h } = await K.dernieresConnexions(50);
    expect(liste[0].reussie).toBe(true);
    expect(echecs24h).toBe(K.FREIN.parCompte + 1 + K.FREIN.parAdresse);
    expect(Object.keys(liste[0])).not.toContain('motDePasse');
  });

  it('interdit de supprimer un accès externe, autorise la purge des appels', async () => {
    const [a] = await q(`INSERT INTO acces_externe (nom, empreinte, prefixe) VALUES ('Essai', repeat('a', 64), 'mdm_abcd') RETURNING id`);
    await q(`INSERT INTO appel_externe (id_acces, porte, cible, reussi, statut) VALUES ($1, 'api', '/centres', true, 200)`, [a.id]);
    await expect(q('DELETE FROM acces_externe WHERE id=$1', [a.id])).rejects.toThrow();
    await q('DELETE FROM appel_externe');
    expect((await q('SELECT 1 FROM appel_externe')).length).toBe(0);
  });
});
