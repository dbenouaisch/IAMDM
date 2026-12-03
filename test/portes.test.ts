/** Les deux portes externes (API /api/v1 et MCP /api/mcp) sur une vraie base (ignoré sans TEST_DATABASE_URL). */
import { describe, it, expect, beforeAll } from 'vitest';
import { Pool } from 'pg';
import { baseDeTest } from './base';

const URL_TEST = process.env.TEST_DATABASE_URL;
const d = URL_TEST ? describe : describe.skip;

d('portes externes', () => {
  let pool: Pool; let cle = ''; let idAcces = 0; let code = 0; let matricule = 0;
  let API: typeof import('../src/lib/serveur/porte-api');
  const q = async (s: string, p: unknown[] = []) => (await pool.query(s, p)).rows;
  const api = async (chemin: string, c: string | null = cle, entete?: string) => {
    const [p, qs] = chemin.split('?');
    const rep = await API.repondreApi(new Request('http://x/api/v1/' + p + (qs ? '?' + qs : ''), { headers: entete ? { authorization: entete } : c ? { authorization: 'Bearer ' + c } : {} }), p.split('/').filter(Boolean));
    return { statut: rep.status, corps: await rep.json(), rep };
  };
  const dernier = async () => (await q('SELECT * FROM appel_externe ORDER BY id DESC LIMIT 1'))[0];

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_TEST;
    pool = new Pool({ connectionString: URL_TEST });
    await baseDeTest(pool);
    await pool.query(`INSERT INTO referentiel_code (domaine, code, libelle, systeme) VALUES
      ('statut_centre','actif','Actif',true),('statut_centre','en_ouverture','En ouverture',true),('statut_centre','ferme','Fermé',true),('statut_societe','actif','Active',true),('statut_personne','actif','Active',true),
      ('fonction','audioprothesiste','Audioprothésiste',false),('role','gerant','Gérant',true),('type_contrat','franchise','Contrat de franchise',true)`);
    await pool.query(`INSERT INTO societe (code, raison_sociale, type_societe) VALUES (1,'Siège','siege')`);
    await pool.query(`SELECT setval('societe_code_seq', 1)`);
    const G = await import('../src/lib/serveur/gestes');
    const s = await G.enregistrerSociete('test', null, { raisonSociale: 'Audition Est SAS', typeSociete: 'franchisee' });
    code = (await G.ouvrirCentre('test', { nomBoutique: 'Chelles', modeExploitation: 'franchise', adresse: '13 Avenue Foch', codePostal: '77500', ville: 'CHELLES', idSociete: s.id, dateOuverture: '2025-01-01' })).codeBoutique;
    const [p] = await q(`INSERT INTO personne (nom, prenom, fonction, email) VALUES ('Martin','Anne','audioprothesiste','anne@exemple.fr') RETURNING matricule`);
    matricule = p.matricule;
    const A = await import('../src/lib/serveur/acces-externe');
    const a = await A.creerAcces('test', 'Outil de test'); cle = a.cle; idAcces = a.id;
    API = await import('../src/lib/serveur/porte-api');
  });

  it('API : sans clé, clé fausse, en-tête mal formé ou accès coupé → 401, même réponse, appel noté refusé', async () => {
    const A = await import('../src/lib/serveur/acces-externe');
    for (const r of [await api('centres', null), await api('centres', A.genererCle()), await api('centres', null, 'Basic abc'), await api('centres', null, 'Bearer')]) {
      expect(r.statut).toBe(401); expect(r.corps).toEqual({ erreur: 'Clé absente ou refusée.' });
    }
    expect(await dernier()).toMatchObject({ reussi: false, statut: 401, id_acces: null, porte: 'api', cible: '/centres' });
    await A.changerEtatAcces('test', idAcces, false);
    expect((await api('centres')).statut).toBe(401);
    await A.changerEtatAcces('test', idAcces, true);
  });

  it('API : lectures', async () => {
    const l = await api('centres');
    expect(l.statut).toBe(200); expect(l.corps.donnees.map((c: { codeBoutique: number }) => c.codeBoutique)).toEqual([code]);
    expect(l.rep.headers.get('cache-control')).toBe('no-store');
    expect(await dernier()).toMatchObject({ reussi: true, statut: 200, id_acces: idAcces, cible: '/centres' });
    expect((await q('SELECT derniere_utilisation d FROM acces_externe WHERE id=$1', [idAcces]))[0].d).not.toBeNull();
    const c = await api('centres/' + code);
    expect(c.corps.donnees.societeExploitante.raisonSociale).toBe('Audition Est SAS'); expect(c.corps.donnees.equipe).toEqual([]);
    expect((await api('centres?statut=ferme')).corps.donnees).toEqual([]);
    expect((await api('societes')).corps.donnees.length).toBe(2);
    expect((await api('societes/2')).corps.donnees.centres.length).toBe(1);
    expect((await api('personnes')).corps.donnees.length).toBe(1);
    expect((await api('personnes/' + matricule)).corps.donnees.email).toBe('anne@exemple.fr');
    expect((await api('recherche?q=chelles')).corps.donnees[0].groupe).toBe('Centres');
    expect((await api('listes')).corps.donnees.role[0].code).toBe('gerant');
  });

  it('API : introuvable → 404, jamais 500', async () => {
    for (const p of ['centres/abc', 'centres/999999', 'centres/1/2', 'personnes/999999', 'personnes/1e3', 'societes/-1', 'inconnu', '', 'centres/99999999999999999999']) {
      const r = await api(p);
      expect(r.statut, p).toBe(404); expect(r.corps).toEqual({ erreur: 'Introuvable.' });
    }
    expect(await dernier()).toMatchObject({ reussi: false, statut: 404, id_acces: idAcces });
  });
});
