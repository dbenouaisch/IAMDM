import ExcelJS from 'exceljs';
import { getTableColumns } from 'drizzle-orm';
import { getDb, schema as S } from '@/lib/serveur/db';
import { sessionAuMoins } from '@/lib/serveur/session';
import { tablesPour } from '@/lib/serveur/tables-export';
import { aujourdhui, enCode } from '@/lib/regles';
export const dynamic = 'force-dynamic';

/** Export Excel (référent ; comptes et connexions pour l'administrateur) : les tables cochées (?table=personne&table=boutique) ou tout (?table=tout), un onglet par table + un « Lisez-moi ». */
export async function GET(req: Request) {
  const s = await sessionAuMoins('referent');
  if (!s) return new Response('Réservé au référent.', { status: 403 });
  // Comptes et connexions : seulement pour l'administrateur, même demandés dans l'adresse.
  const permises = tablesPour(s.role === 'administrateur');
  const choix = new URL(req.url).searchParams.getAll('table');
  const tables = choix.includes('tout') ? permises : permises.filter((t) => choix.includes(t.cle));
  if (!tables.length) return new Response('Cochez au moins une table à exporter.', { status: 400 });
  const tout = tables.length === permises.length;

  const db = getDb();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Référentiel Idéal Audition';
  const lisez = wb.addWorksheet('Lisez-moi');
  lisez.columns = [{ header: 'Onglet', width: 20 }, { header: 'À quoi il sert', width: 100 }, { header: 'Lignes', width: 10 }];
  lisez.getRow(1).font = { bold: true };

  // Toutes les tables sont lues en parallèle, puis écrites dans l'ordre d'affichage.
  const contenus = await Promise.all(tables.map((t) => db.select().from(S[t.cle]) as Promise<Record<string, unknown>[]>));
  tables.forEach((t, i) => {
    const lignes = contenus[i];
    const cols = Object.keys(getTableColumns(S[t.cle])).filter((c) => !t.retirer?.includes(c));
    const f = wb.addWorksheet(t.onglet);
    f.columns = cols.map((c) => ({ header: c, key: c, width: Math.min(40, Math.max(12, c.length + 2)) }));
    f.getRow(1).font = { bold: true };
    f.views = [{ state: 'frozen', ySplit: 1 }];
    f.addRows(lignes.map((l) => cols.map((c) => valeur(l[c]))));
    if (cols.length) f.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
    lisez.addRow([t.onglet, t.role, lignes.length]);
  });
  lisez.addRow([]);
  lisez.addRow(['', 'Exporté le ' + new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }) + ' par ' + s.nom + '. Les codes (fonction, statut…) se traduisent avec l’onglet « Listes de choix ».']);
  lisez.getColumn(2).alignment = { wrapText: true, vertical: 'top' };

  const nom = 'referentiel-' + (tout ? 'complet' : tables.length === 1 ? enCode(tables[0].onglet) : tables.length + '-tables') + '-' + aujourdhui() + '.xlsx';
  return new Response(new Uint8Array(await wb.xlsx.writeBuffer()), {
    headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${nom}"` },
  });
}

/** Dates gardées en dates Excel ; objets (avant/après du journal) en texte lisible. */
function valeur(v: unknown) {
  if (v === null || v === undefined || v instanceof Date || typeof v !== 'object') return v ?? null;
  return JSON.stringify(v);
}
