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

  const mcp = async (corps: unknown, c: string | null = cle) => {
    const M = await import('../src/lib/serveur/porte-mcp');
    const rep = await M.repondreMcp(new Request('http://x/api/mcp', { method: 'POST', body: JSON.stringify(corps),
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(c ? { authorization: 'Bearer ' + c } : {}) } }));
    return { statut: rep.status, corps: await rep.json() };
  };
  const appel = (name: string, args: unknown = {}) => mcp({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });

  it('MCP : sans clé → 401 ; initialize et liste des 8 outils', async () => {
    const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } } };
    const refus = await mcp(init, null);
    expect(refus.statut).toBe(401); expect(refus.corps).toEqual({ erreur: 'Clé absente ou refusée.' });
    expect(await dernier()).toMatchObject({ porte: 'mcp', reussi: false, statut: 401, id_acces: null });
    const ok = await mcp(init);
    expect(ok.statut).toBe(200); expect(ok.corps.result.serverInfo.name).toBe('referentiel-ideal-audition');
    const liste = await mcp({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    expect(liste.corps.result.tools.map((t: { name: string }) => t.name).sort()).toEqual(
      ['chercher', 'lire_centre', 'lire_personne', 'lire_societe', 'lister_centres', 'lister_personnes', 'lister_societes', 'listes_de_choix']);
    const M = await import('../src/lib/serveur/porte-mcp');
    expect(M.OUTILS_MCP.length).toBe(8);
  });

  it('MCP : lectures par outil, notées dans l’historique', async () => {
    const c = await appel('lire_centre', { code });
    expect(c.statut).toBe(200); expect(c.corps.result.isError).toBeFalsy();
    expect(JSON.parse(c.corps.result.content[0].text).societeExploitante.raisonSociale).toBe('Audition Est SAS');
    expect(await dernier()).toMatchObject({ porte: 'mcp', cible: 'lire_centre', reussi: true, statut: 200, id_acces: idAcces });
    expect(JSON.parse((await appel('lister_centres', { statut: 'ferme' })).corps.result.content[0].text)).toEqual([]);
    expect(JSON.parse((await appel('lire_personne', { matricule })).corps.result.content[0].text).email).toBe('anne@exemple.fr');
    expect(JSON.parse((await appel('chercher', { q: 'chelles' })).corps.result.content[0].text)[0].groupe).toBe('Centres');
    expect(JSON.parse((await appel('listes_de_choix')).corps.result.content[0].text).role[0].code).toBe('gerant');
    expect(JSON.parse((await appel('lister_societes')).corps.result.content[0].text).length).toBe(2);
  });

  it('MCP : fiche introuvable, argument manquant, outil inconnu → erreur propre, notée refusée', async () => {
    const abs = await appel('lire_centre', { code: 999999 });
    expect(abs.corps.result.isError).toBe(true); expect(abs.corps.result.content[0].text).toBe('Introuvable.');
    expect(await dernier()).toMatchObject({ cible: 'lire_centre', reussi: false });
    for (const r of [await appel('lire_centre', {}), await appel('lire_centre', { code: 'abc' }), await appel('inconnu')]) {
      expect(r.statut).toBe(200); expect(r.corps.error ?? (r.corps.result.isError ? r.corps.result : null)).toBeTruthy();
    }
    expect(await dernier()).toMatchObject({ cible: 'inconnu', reussi: false, id_acces: idAcces });
    const M = await import('../src/lib/serveur/porte-mcp');
    const mauvais = await M.repondreMcp(new Request('http://x/api/mcp', { method: 'POST', body: 'pas du json', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: 'Bearer ' + cle } }));
    expect(mauvais.status).toBeGreaterThanOrEqual(400); expect(mauvais.status).toBeLessThan(500);
  });
});
