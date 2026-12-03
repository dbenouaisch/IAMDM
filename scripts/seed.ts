/**
 * Données de départ : listes de choix, société Siège, 91 centres du fichier « liste Centres », compte référent.
 * Idempotent : peut être relancé sans créer de doublon.
 *   npm run db:seed                       (fichier par défaut : data/liste-centres.xlsx)
 *   ADMIN_IDENTIFIANT=… ADMIN_MOT_DE_PASSE=… npm run db:seed
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { sql } from 'drizzle-orm';
import { getDb, schema as S } from '../src/lib/serveur/db';
import { deduireLocalisation } from '../src/lib/regles';
import { lireFichierCentres } from '../src/lib/serveur/import-excel';

const CODES: [string, string, string, boolean][] = [
  // domaine, code, libellé, système (utilisé par les règles)
  ['statut_centre', 'en_ouverture', 'En ouverture', true], ['statut_centre', 'actif', 'Actif', true], ['statut_centre', 'en_cession', 'En cession', false],
  ['statut_centre', 'ferme', 'Fermé', true], ['statut_centre', 'inactif', 'Inactif', true],
  ['statut_societe', 'actif', 'Active', true], ['statut_societe', 'inactif', 'Inactive', true],
  ['statut_personne', 'actif', 'Active', true], ['statut_personne', 'inactif', 'Inactive', true],
  ['fonction', 'gerant', 'Gérant', false], ['fonction', 'gerant_adjoint', 'Gérant adjoint', false], ['fonction', 'audioprothesiste', 'Audioprothésiste', false],
  ['fonction', 'assistant_audioprothesiste', 'Assistant(e) audioprothésiste', false], ['fonction', 'responsable_qualite', 'Responsable qualité', false], ['fonction', 'animateur_reseau', 'Animateur réseau', false],
  ['role', 'gerant', 'Gérant', true], ['role', 'gerant_adjoint', 'Gérant adjoint', false], ['role', 'collaborateur', 'Collaborateur', true],
  ['type_contrat', 'franchise', 'Contrat de franchise', true],
];

async function main() {
  const db = getDb();
  await db.insert(S.referentielCode).values(CODES.map(([domaine, code, libelle, systeme], i) => ({ domaine, code, libelle, systeme, ordre: i, modifiePar: 'installation' }))).onConflictDoNothing();

  const [siege] = await db.select().from(S.societe).where(sql`type_societe = 'siege'`);
  if (!siege) await db.insert(S.societe).values({ code: 1, raisonSociale: 'Siège', typeSociete: 'siege', sourceSysteme: 'Installation', modifiePar: 'installation' });

  const fichier = process.env.FICHIER_CENTRES ?? 'data/liste-centres.xlsx';
  const lignes = (await lireFichierCentres(fichier)).map((l) => {
    const loc = deduireLocalisation(l.codePostal);
    return { ...l, departement: loc.departement, zone: loc.zone, region: loc.region, statut: 'actif', sourceSysteme: 'Fichier centres', modifiePar: 'installation' };
  });
  if (lignes.length) await db.insert(S.boutique).values(lignes).onConflictDoNothing();
  // Les nouveaux centres reçoivent le numéro suivant (92, 93…) ; un numéro n'est jamais réutilisé.
  await db.execute(sql`SELECT setval('boutique_code_seq', (SELECT COALESCE(MAX(code_boutique), 0) + 1 FROM boutique), false)`);
  await db.execute(sql`SELECT setval('societe_code_seq', (SELECT COALESCE(MAX(code), 0) + 1 FROM societe), false)`);
  await db.execute(sql`SELECT setval('personne_matricule_seq', (SELECT COALESCE(MAX(matricule), 0) + 1 FROM personne), false)`);

  if (process.env.ADMIN_IDENTIFIANT && process.env.ADMIN_MOT_DE_PASSE) {
    await db.insert(S.utilisateur).values({ identifiant: process.env.ADMIN_IDENTIFIANT, nom: process.env.ADMIN_NOM ?? 'Référent', role: 'administrateur', motDePasseHash: await bcrypt.hash(process.env.ADMIN_MOT_DE_PASSE, 12) }).onConflictDoNothing();
  }
  const [{ n }] = (await db.execute(sql`SELECT count(*)::int AS n FROM boutique`)).rows as { n: number }[];
  console.log(`Installation terminée : ${lignes.length} centres lus dans le fichier, ${n} centres en base.`);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
