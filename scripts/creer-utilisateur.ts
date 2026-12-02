/**
 * Crée un compte ou remet un mot de passe à zéro, depuis le serveur :
 *   docker compose run --rm installation npm run utilisateur -- <identifiant> "<Nom affiché>" <referent|utilisateur> <mot-de-passe>
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { getDb, schema as S } from '../src/lib/serveur/db';

const [identifiant, nom, role, mdp] = process.argv.slice(2);
if (!identifiant || !nom || !['referent', 'utilisateur'].includes(role) || !mdp || mdp.length < 10) {
  console.error('Usage : npm run utilisateur -- <identifiant> "<Nom>" <referent|utilisateur> <mot-de-passe (10 caractères min.)>');
  process.exit(1);
}
const hash = await bcrypt.hash(mdp, 12);
await getDb().insert(S.utilisateur).values({ identifiant: identifiant.toLowerCase(), nom, role: role as 'referent' | 'utilisateur', motDePasseHash: hash })
  .onConflictDoUpdate({ target: S.utilisateur.identifiant, set: { nom, role: role as 'referent' | 'utilisateur', motDePasseHash: hash, actif: true } });
console.log('Compte « ' + identifiant + ' » prêt.');
process.exit(0);
