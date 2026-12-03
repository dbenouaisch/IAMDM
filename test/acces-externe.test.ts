/**
 * Accès externes : clés (pur) puis, sur une vraie base (si TEST_DATABASE_URL), accès, historique des appels et purge.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { Pool } from 'pg';
import * as A from '../src/lib/serveur/acces-externe';
import { baseDeTest } from './base';

describe('clés d’accès externe', () => {
  it('clé : format, empreinte stable, Bearer', () => {
    const c = A.genererCle();
    expect(c).toMatch(/^mdm_[A-Za-z0-9_-]{43}$/);
    expect(A.empreinteDe(c)).toMatch(/^[0-9a-f]{64}$/);
    expect(A.empreinteDe(c)).toBe(A.empreinteDe(c));
    expect(A.lireBearer('Bearer ' + c)).toBe(c);
    for (const e of [null, '', 'Bearer', 'Bearer  ', 'Basic abc', c]) expect(A.lireBearer(e)).toBeNull();
  });
  it('nombre de jours de purge : entier de 1 à 3650', () => {
    expect(A.joursValides(60)).toBe(true); expect(A.joursValides(1)).toBe(true); expect(A.joursValides(3650)).toBe(true);
    for (const n of [0, -1, 1.5, 3651, NaN]) expect(A.joursValides(n)).toBe(false);
  });
});

const URL_TEST = process.env.TEST_DATABASE_URL;
const d = URL_TEST ? describe : describe.skip;
const req = (cle?: string | null) => new Request('http://x/api/v1/centres', { headers: cle ? { authorization: 'Bearer ' + cle } : {} });

d('accès externes sur une vraie base', () => {
  let pool: Pool;
  const q = async (s: string, p: unknown[] = []) => (await pool.query(s, p)).rows;
  beforeAll(async () => { process.env.DATABASE_URL = URL_TEST; pool = new Pool({ connectionString: URL_TEST }); await baseDeTest(pool); });

  it('crée un accès : clé rendue une fois, empreinte en base, journal sans la clé', async () => {
    const a = await A.creerAcces('test', '  Echo ');
    expect(a.nom).toBe('Echo'); expect(a.cle).toMatch(/^mdm_/);
    const [l] = await q('SELECT * FROM acces_externe WHERE id=$1', [a.id]);
    expect(l.empreinte).toBe(A.empreinteDe(a.cle)); expect(l.prefixe).toBe(a.cle.slice(0, 8)); expect(l.actif).toBe(true);
    const j = await q(`SELECT geste, apres::text AS t FROM journal WHERE table_nom='acces_externe'`);
    expect(j.map((x) => x.geste)).toEqual(['creer_acces']);
    expect(j[0].t).not.toContain(a.cle); expect(j[0].t).not.toContain(l.empreinte);
    await expect(A.creerAcces('test', 'echo')).rejects.toThrow(/déjà pris/);
    await expect(A.creerAcces('test', 'x')).rejects.toThrow();
  });

  it('clé juste → accès ; fausse, absente ou accès coupé → null ; réactivé → accepté', async () => {
    const a = await A.creerAcces('test', 'Claude');
    expect(await A.verifierCle(req(a.cle))).toEqual({ id: a.id, nom: 'Claude' });
    expect((await q('SELECT derniere_utilisation d FROM acces_externe WHERE id=$1', [a.id]))[0].d).not.toBeNull();
    expect(await A.verifierCle(req(A.genererCle()))).toBeNull();
    expect(await A.verifierCle(req(null))).toBeNull();
    await A.changerEtatAcces('test', a.id, false);
    expect(await A.verifierCle(req(a.cle))).toBeNull();
    await A.changerEtatAcces('test', a.id, true);
    expect(await A.verifierCle(req(a.cle))).not.toBeNull();
    const g = await q(`SELECT geste FROM journal WHERE table_nom='acces_externe' AND enregistrement_id='Claude' ORDER BY id`);
    expect(g.map((x) => x.geste)).toEqual(['creer_acces', 'couper_acces', 'reactiver_acces']);
  });

  it('noterAppel écrit une ligne, et ne lève pas si l’écriture échoue', async () => {
    await A.noterAppel({ idAcces: null, porte: 'api', cible: '/centres', statut: 401, ip: '1.2.3.4' });
    const [l] = await q(`SELECT * FROM appel_externe ORDER BY id DESC LIMIT 1`);
    expect(l.reussi).toBe(false); expect(l.statut).toBe(401); expect(l.id_acces).toBeNull();
    const muet = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(A.noterAppel({ idAcces: 999999, porte: 'api', cible: '/x', statut: 200, ip: null })).resolves.toBeUndefined();
    expect(muet).toHaveBeenCalled(); muet.mockRestore();
  });

  it('purge : efface au-delà de n jours, garde le reste, trace au journal, refuse un n invalide', async () => {
    await q('DELETE FROM appel_externe');
    await q(`INSERT INTO appel_externe (porte, cible, reussi, statut, le) VALUES ('api','/vieux',true,200, now() - interval '61 days'), ('api','/vieux2',true,200, now() - interval '90 days'), ('mcp','chercher',true,200, now() - interval '59 days')`);
    for (const n of [0, -1, 1.5, 3651]) await expect(A.purgerAppels('test', n)).rejects.toThrow(/entre 1 et 3650/);
    expect(await A.compterAppelsAvant(60)).toBe(2);
    expect(await A.purgerAppels('test', 60)).toBe(2);
    expect((await q('SELECT cible FROM appel_externe')).map((x) => x.cible)).toEqual(['chercher']);
    const [j] = await q(`SELECT apres FROM journal WHERE geste='purger_appels'`);
    expect(j.apres).toEqual({ jours: 60, effaces: 2 });
    expect((await A.derniersAppels(50)).length).toBe(1);
    expect((await A.listerAcces()).map((x) => x.nom)).toEqual(['Claude', 'Echo']);
  });

  it('frein : au-delà de 20 refus en 15 minutes depuis une même adresse, les refus suivants ne sont plus notés', async () => {
    await q('DELETE FROM appel_externe');
    for (let i = 0; i < A.FREIN_REFUS.max + 5; i++) await A.noterAppel({ idAcces: null, porte: 'api', cible: '/centres', statut: 401, ip: '9.9.9.9' });
    expect((await q(`SELECT count(*)::int n FROM appel_externe WHERE ip='9.9.9.9'`))[0].n).toBe(A.FREIN_REFUS.max);
    await A.noterAppel({ idAcces: null, porte: 'api', cible: '/centres', statut: 401, ip: '8.8.8.8' });
    await A.noterAppel({ idAcces: null, porte: 'api', cible: '/centres', statut: 200, ip: '9.9.9.9' });
    expect((await q(`SELECT count(*)::int n FROM appel_externe`))[0].n).toBe(A.FREIN_REFUS.max + 2);
  });

  it('renouveler la clé : nouvelle clé acceptée, ancienne refusée, état gardé, journal sans clé', async () => {
    const a = await A.creerAcces('test', 'Renouvelé');
    const n = await A.renouvelerCle('test', a.id);
    expect(n.nom).toBe('Renouvelé'); expect(n.cle).not.toBe(a.cle); expect(n.cle).toMatch(/^mdm_/);
    expect(await A.verifierCle(req(a.cle))).toBeNull();
    expect(await A.verifierCle(req(n.cle))).toEqual({ id: a.id, nom: 'Renouvelé' });
    const [j] = await q(`SELECT avant::text a, apres::text b FROM journal WHERE geste='renouveler_cle'`);
    for (const x of [a.cle, n.cle, A.empreinteDe(a.cle), A.empreinteDe(n.cle)]) { expect(j.a).not.toContain(x); expect(j.b).not.toContain(x); }
    expect(j.b).toContain(n.cle.slice(0, 8));
    await A.changerEtatAcces('test', a.id, false);
    const c = await A.renouvelerCle('test', a.id);
    expect(await A.verifierCle(req(c.cle))).toBeNull();
    await expect(A.renouvelerCle('test', 999999)).rejects.toThrow(/introuvable/);
  });
});
