/**
 * Mise à jour par fichier Excel (mêmes colonnes que « liste Centres ») :
 * 1. lecture et comparaison, rien n'est écrit ; 2. confirmation, tout est écrit en une transaction avec le journal.
 */
import ExcelJS from 'exceljs';
import { eq, sql } from 'drizzle-orm';
import { getDb, schema as S } from './db';
import { Refus } from './erreurs';
import { deduireLocalisation, formaterTelephone, formaterNom, codePostalValide, emailValide } from '../regles';

export type LigneFichier = { codeBoutique: number; nomBoutique: string; adresse: string | null; codePostal: string | null; ville: string | null; telephone: string | null; email: string | null; urlFiche: string | null };
const COLONNES: [keyof LigneFichier, string][] = [['codeBoutique', 'N°'], ['nomBoutique', 'Centre'], ['adresse', 'Adresse'], ['codePostal', 'Code postal'], ['ville', 'Ville'], ['telephone', 'Téléphone'], ['email', 'E-mail'], ['urlFiche', 'Fiche centre (URL)']];
const LIB: Record<string, string> = { nomBoutique: 'Nom', adresse: 'Adresse', codePostal: 'Code postal', ville: 'Ville', telephone: 'Téléphone', email: 'E-mail', urlFiche: 'Fiche web' };

export async function lireFichierCentres(source: Buffer | string): Promise<LigneFichier[]> {
  const wb = new ExcelJS.Workbook();
  if (typeof source === 'string') await wb.xlsx.readFile(source); else await wb.xlsx.load(source as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Refus('Le fichier ne contient aucune feuille.');
  const entetes = (ws.getRow(1).values as unknown[]).map((v) => String(v ?? '').trim());
  const manquantes = COLONNES.filter(([, n]) => n !== 'Fiche centre (URL)' && !entetes.includes(n)).map(([, n]) => n);
  if (manquantes.length) throw new Refus('Colonnes introuvables : ' + manquantes.join(', ') + '. Utilisez le même modèle que la liste des centres.');
  const lignes: LigneFichier[] = [];
  ws.eachRow((row, i) => {
    if (i === 1) return;
    const v = (nom: string) => { const k = entetes.indexOf(nom); if (k < 0) return null; const c = row.getCell(k).value as unknown; const t = c && typeof c === 'object' && 'text' in c ? (c as { text: string }).text : c; return t == null || String(t).trim() === '' ? null : String(t).trim(); };
    const n = Number(v('N°')); if (!n || !v('Centre')) return;
    const cp = v('Code postal'); const tel = v('Téléphone');
    lignes.push({ codeBoutique: n, nomBoutique: v('Centre')!, adresse: v('Adresse'), codePostal: cp ? cp.padStart(5, '0') : null, ville: v('Ville') ? formaterNom(v('Ville')!) : null,
      telephone: tel ? formaterTelephone(tel) : null, email: v('E-mail'), urlFiche: v('Fiche centre (URL)') });
  });
  return lignes;
}

export type Changement = { codeBoutique: number; nom: string; nouveau: boolean; champs: { champ: string; libelle: string; avant: string | null; apres: string | null }[]; ligne: LigneFichier; erreurs: string[] };

export async function importerFichier(buf: Buffer) {
  const lignes = await lireFichierCentres(buf);
  const existants = new Map((await getDb().select().from(S.boutique)).map((b) => [b.codeBoutique, b]));
  const changements: Changement[] = [];
  for (const l of lignes) {
    const erreurs = [!codePostalValide(l.codePostal) ? 'code postal invalide' : '', !emailValide(l.email) ? 'e-mail invalide' : ''].filter(Boolean);
    const b = existants.get(l.codeBoutique);
    if (!b) { changements.push({ codeBoutique: l.codeBoutique, nom: l.nomBoutique, nouveau: true, champs: [], ligne: l, erreurs }); continue; }
    const champs = (Object.keys(LIB) as (keyof LigneFichier)[]).filter((k) => l[k] != null && String(l[k]) !== String(b[k as keyof typeof b] ?? ''))
      .map((k) => ({ champ: k, libelle: LIB[k], avant: (b[k as keyof typeof b] as string | null) ?? null, apres: l[k] as string | null }));
    if (champs.length || erreurs.length) changements.push({ codeBoutique: l.codeBoutique, nom: b.nomBoutique, nouveau: false, champs, ligne: l, erreurs });
  }
  return { lus: lignes.length, changements, sansChangement: lignes.length - changements.length };
}

export async function appliquerImport(auteur: string, changements: Changement[]) {
  const valides = changements.filter((c) => !c.erreurs.length && (c.nouveau || c.champs.length));
  return getDb().transaction(async (tx) => {
    for (const c of valides) {
      const loc = deduireLocalisation(c.ligne.codePostal);
      if (c.nouveau) {
        const [b] = await tx.insert(S.boutique).values({ ...c.ligne, departement: loc.departement, zone: loc.zone, region: loc.region, statut: 'actif', sourceSysteme: 'Fichier centres', modifiePar: auteur }).returning();
        await tx.insert(S.journal).values({ tableNom: 'boutique', enregistrementId: String(b.codeBoutique), action: 'creation', geste: 'import_excel', apres: b, auteur });
      } else {
        const [avant] = await tx.select().from(S.boutique).where(eq(S.boutique.codeBoutique, c.codeBoutique)).for('update');
        const maj: Record<string, unknown> = Object.fromEntries(c.champs.map((x) => [x.champ, x.apres]));
        if ('codePostal' in maj) Object.assign(maj, { departement: loc.departement, zone: loc.zone, region: loc.region });
        const [b] = await tx.update(S.boutique).set({ ...maj, modifiePar: auteur }).where(eq(S.boutique.id, avant.id)).returning();
        await tx.insert(S.journal).values({ tableNom: 'boutique', enregistrementId: String(b.codeBoutique), action: 'modification', geste: 'import_excel', avant, apres: b, auteur });
      }
    }
    await tx.execute(sql`SELECT setval('boutique_code_seq', GREATEST((SELECT MAX(code_boutique) FROM boutique), (SELECT last_value FROM boutique_code_seq)))`);
    return valides.length;
  });
}
