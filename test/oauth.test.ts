/** Serveur OAuth du MCP : règles pures, puis parcours complet sur une vraie base (si TEST_DATABASE_URL). */
import { describe, it, expect, beforeAll } from 'vitest';
import { createHash, randomBytes } from 'node:crypto';
import { Pool } from 'pg';
import * as O from '../src/lib/serveur/oauth';
import { baseDeTest } from './base';

const defiDe = (v: string) => createHash('sha256').update(v).digest('base64url');

describe('OAuth : règles', () => {
  it('PKCE S256', () => {
    const v = randomBytes(32).toString('base64url');
    expect(O.pkceValide(v, defiDe(v))).toBe(true);
    expect(O.pkceValide(v, defiDe(v + 'x'))).toBe(false);
    expect(O.pkceValide('court', defiDe('court'))).toBe(false);
  });
  it('adresses de retour : https, ou http seulement en local, sans fragment', () => {
    for (const u of ['https://chatgpt.com/connector_platform_oauth_redirect', 'https://claude.ai/api/mcp/auth_callback', 'http://localhost:6274/cb', 'http://127.0.0.1:33418/cb']) expect(O.adresseRetourValide(u), u).toBe(true);
    for (const u of ['http://exemple.fr/cb', 'javascript:alert(1)', 'https://x.fr/cb#f', 'pas une adresse', 'ftp://x.fr']) expect(O.adresseRetourValide(u), u).toBe(false);
  });
  it('adresse publique déduite de la requête', () => {
    expect(O.baseDe(new Headers({ host: 'localhost:3000' }))).toBe('http://localhost:3000');
    expect(O.baseDe(new Headers({ host: 'app:3000', 'x-forwarded-host': 'referentiel.exemple.fr', 'x-forwarded-proto': 'https' }))).toBe('https://referentiel.exemple.fr');
    expect(O.baseDe(new Headers({ host: '192.168.1.27' }))).toBe('https://192.168.1.27');
  });
  it('métadonnées de découverte', () => {
    const m = O.metadonneesServeur('https://r.fr');
    expect(m).toMatchObject({ issuer: 'https://r.fr', authorization_endpoint: 'https://r.fr/oauth/autoriser', token_endpoint: 'https://r.fr/api/oauth/jeton', registration_endpoint: 'https://r.fr/api/oauth/enregistrer', code_challenge_methods_supported: ['S256'] });
    expect(O.metadonneesRessource('https://r.fr')).toEqual({ resource: 'https://r.fr/api/mcp', authorization_servers: ['https://r.fr'], bearer_methods_supported: ['header'] });
  });
});

const URL_TEST = process.env.TEST_DATABASE_URL;
const d = URL_TEST ? describe : describe.skip;
const RETOUR = 'https://chatgpt.com/connector_platform_oauth_redirect';

d('OAuth sur une vraie base', () => {
  let pool: Pool; let A: typeof import('../src/lib/serveur/acces-externe');
  const q = async (s: string, p: unknown[] = []) => (await pool.query(s, p)).rows;
  const admin = { id: 1, identifiant: 'dan', nom: 'Dan', role: 'administrateur' as const };
  const req = (j: string) => new Request('http://x/api/mcp', { headers: { authorization: 'Bearer ' + j } });
  beforeAll(async () => {
    process.env.DATABASE_URL = URL_TEST; pool = new Pool({ connectionString: URL_TEST }); await baseDeTest(pool);
    await q(`INSERT INTO utilisateur (identifiant, nom, mot_de_passe_hash, role) VALUES ('dan','Dan','x','administrateur')`);
    A = await import('../src/lib/serveur/acces-externe');
  });
  const parcours = async (nom = 'ChatGPT') => {
    const c = await O.enregistrerClient({ client_name: nom, redirect_uris: [RETOUR], token_endpoint_auth_method: 'none' });
    const v = randomBytes(32).toString('base64url');
    const p = { response_type: 'code', client_id: c.client_id, redirect_uri: RETOUR, code_challenge: defiDe(v), code_challenge_method: 'S256', state: 'abc' };
    const dem = await O.lireDemande(new URLSearchParams(p));
    if (!dem.ok) throw new Error('demande refusée');
    const url = new URL(await O.autoriser(admin, dem.demande, 'https://r.fr'));
    return { c, v, code: url.searchParams.get('code')!, url };
  };
  const jeton = (corps: Record<string, string>, auth?: string) => O.echangerJeton(new URLSearchParams(corps), auth ?? null);

  it('enregistrement : refuse une adresse de retour invalide, rend un client_id', async () => {
    await expect(O.enregistrerClient({ client_name: 'X', redirect_uris: ['http://pirate.fr/cb'] })).rejects.toMatchObject({ code: 'invalid_redirect_uri' });
    await expect(O.enregistrerClient({ client_name: 'X' })).rejects.toMatchObject({ code: 'invalid_redirect_uri' });
    const c = await O.enregistrerClient({ client_name: 'Claude', redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] });
    expect(c.client_id).toMatch(/^[A-Za-z0-9_-]{20,}$/); expect(c.client_secret).toBeTruthy();
    expect((await q('SELECT secret_empreinte FROM client_oauth WHERE client_id=$1', [c.client_id]))[0].secret_empreinte).not.toBe(c.client_secret);
  });

  it('demande : client inconnu ou adresse non enregistrée → pas de redirection ; PKCE absent → erreur renvoyée à l’outil', async () => {
    const c = await O.enregistrerClient({ client_name: 'Y', redirect_uris: [RETOUR], token_endpoint_auth_method: 'none' });
    expect(await O.lireDemande(new URLSearchParams({ response_type: 'code', client_id: 'inconnu', redirect_uri: RETOUR }))).toMatchObject({ ok: false, retour: null });
    expect(await O.lireDemande(new URLSearchParams({ response_type: 'code', client_id: c.client_id, redirect_uri: 'https://autre.fr/cb' }))).toMatchObject({ ok: false, retour: null });
    const r = await O.lireDemande(new URLSearchParams({ response_type: 'code', client_id: c.client_id, redirect_uri: RETOUR, state: 's' }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.retour).toContain('error=invalid_request');
  });

  it('parcours complet : code → jetons → lecture → renouvellement → coupure', async () => {
    const { c, v, code, url } = await parcours();
    expect(url.origin + url.pathname).toBe(RETOUR); expect(url.searchParams.get('state')).toBe('abc');
    const [acc] = await q(`SELECT * FROM acces_externe WHERE type='oauth'`);
    expect(acc.nom).toBe('ChatGPT · Dan'); expect(acc.actif).toBe(true);
    expect((await q(`SELECT geste FROM journal WHERE table_nom='acces_externe' AND enregistrement_id=$1`, [acc.nom])).map((x) => x.geste)).toEqual(['autoriser_outil']);

    expect(await jeton({ grant_type: 'authorization_code', code, redirect_uri: RETOUR, client_id: c.client_id, code_verifier: 'mauvais-verificateur-mauvais-verificateur-00' })).toMatchObject({ statut: 400, corps: { error: 'invalid_grant' } });
    const ok = await jeton({ grant_type: 'authorization_code', code, redirect_uri: RETOUR, client_id: c.client_id, code_verifier: v });
    expect(ok.statut).toBe(200); expect(ok.corps).toMatchObject({ token_type: 'Bearer', expires_in: 3600 });
    const t = ok.corps as { access_token: string; refresh_token: string };
    expect(await A.verifierCle(req(t.access_token))).toEqual({ id: acc.id, nom: 'ChatGPT · Dan' });

    // Code rejoué : refusé, et les jetons déjà remis sont retirés.
    expect((await jeton({ grant_type: 'authorization_code', code, redirect_uri: RETOUR, client_id: c.client_id, code_verifier: v })).statut).toBe(400);
    expect(await A.verifierCle(req(t.access_token))).toBeNull();

    const p2 = await parcours();
    const t2 = (await jeton({ grant_type: 'authorization_code', code: p2.code, redirect_uri: RETOUR, client_id: p2.c.client_id, code_verifier: p2.v })).corps as { access_token: string; refresh_token: string };
    expect((await q(`SELECT count(*)::int n FROM acces_externe WHERE type='oauth' AND id_utilisateur=1`))[0].n).toBe(2);
    expect((await q(`SELECT nom FROM acces_externe WHERE client_id=$1`, [p2.c.client_id]))[0].nom).toMatch(/^ChatGPT · Dan · /);
    const r = await jeton({ grant_type: 'refresh_token', refresh_token: t2.refresh_token, client_id: p2.c.client_id });
    expect(r.statut).toBe(200);
    const t3 = r.corps as { access_token: string; refresh_token: string };
    expect(await A.verifierCle(req(t3.access_token))).not.toBeNull();
    // Jeton de renouvellement rejoué (signe de vol) : refusé, et toute la famille de jetons est retirée.
    expect((await jeton({ grant_type: 'refresh_token', refresh_token: t2.refresh_token, client_id: p2.c.client_id })).statut).toBe(400);
    expect(await A.verifierCle(req(t3.access_token))).toBeNull();
    const p3 = await parcours();
    const t4 = (await jeton({ grant_type: 'authorization_code', code: p3.code, redirect_uri: RETOUR, client_id: p3.c.client_id, code_verifier: p3.v })).corps as { access_token: string };
    expect(await A.verifierCle(req(t4.access_token))).not.toBeNull();
    const [acc2] = await q(`SELECT id FROM acces_externe WHERE client_id=$1`, [p3.c.client_id]);
    await A.changerEtatAcces('test', acc2.id, false);
    expect(await A.verifierCle(req(t4.access_token))).toBeNull();
    // Ré-autoriser le même outil réactive le même accès.
    const dem = await O.lireDemande(new URLSearchParams({ response_type: 'code', client_id: p3.c.client_id, redirect_uri: RETOUR, code_challenge: defiDe(p3.v), code_challenge_method: 'S256' }));
    if (dem.ok) await O.autoriser(admin, dem.demande, 'https://r.fr');
    expect((await q(`SELECT actif FROM acces_externe WHERE id=$1`, [acc2.id]))[0].actif).toBe(true);
  });

  it('client confidentiel : secret exigé ; type de demande inconnu refusé', async () => {
    const c = await O.enregistrerClient({ client_name: 'Conf', redirect_uris: [RETOUR], token_endpoint_auth_method: 'client_secret_post' });
    expect(await jeton({ grant_type: 'refresh_token', refresh_token: 'x', client_id: c.client_id })).toMatchObject({ statut: 401, corps: { error: 'invalid_client' } });
    expect(await jeton({ grant_type: 'password', client_id: c.client_id, client_secret: c.client_secret! })).toMatchObject({ statut: 400, corps: { error: 'unsupported_grant_type' } });
  });

  it('refus de l’administrateur : retour à l’outil avec access_denied', async () => {
    const c = await O.enregistrerClient({ client_name: 'Z', redirect_uris: [RETOUR], token_endpoint_auth_method: 'none' });
    const dem = await O.lireDemande(new URLSearchParams({ response_type: 'code', client_id: c.client_id, redirect_uri: RETOUR, code_challenge: defiDe('a'.repeat(43)), code_challenge_method: 'S256', state: 'q' }));
    if (!dem.ok) throw new Error();
    expect(O.refuser(dem.demande, 'https://r.fr')).toBe(RETOUR + '?error=access_denied&state=q&iss=https%3A%2F%2Fr.fr');
  });
});
