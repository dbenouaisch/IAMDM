import ExcelJS from 'exceljs';
import { getTableColumns } from 'drizzle-orm';
import { getDb, schema as S } from '@/lib/serveur/db';
import { sessionValide } from '@/lib/serveur/session';
import { TABLES_EXPORT } from '@/lib/serveur/tables-export';
export const dynamic = 'force-dynamic';

/** Export Excel (référent) : une table au choix (?table=personne) ou tout (?table=tout), un onglet par table + un « Lisez-moi ». */
export async function GET(req: Request) {
  const s = await sessionValide();
  if (s?.role !== 'referent') return new Response('Réservé au référent.', { status: 403 });
  const choix = new URL(req.url).searchParams.get('table') ?? 'tout';
  const tables = choix === 'tout' ? TABLES_EXPORT : TABLES_EXPORT.filter((t) => t.cle === choix);
  if (!tables.length) return new Response('Table inconnue.', { status: 400 });

  const db = getDb();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Référentiel Idéal Audition';
  const lisez = wb.addWorksheet('Lisez-moi');
  lisez.columns = [{ header: 'Onglet', width: 20 }, { header: 'À quoi il sert', width: 100 }, { header: 'Lignes', width: 10 }];
  lisez.getRow(1).font = { bold: true };

  for (const t of tables) {
    const lignes = (await db.select().from(S[t.cle])) as Record<string, unknown>[];
    const cols = Object.keys(getTableColumns(S[t.cle])).filter((c) => !t.retirer?.includes(c));
    const f = wb.addWorksheet(t.onglet);
    f.columns = cols.map((c) => ({ header: c, key: c, width: Math.min(40, Math.max(12, c.length + 2)) }));
    f.getRow(1).font = { bold: true };
    f.views = [{ state: 'frozen', ySplit: 1 }];
    for (const l of lignes) f.addRow(Object.fromEntries(cols.map((c) => [c, valeur(l[c])])));
    if (cols.length) f.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
    lisez.addRow([t.onglet, t.role, lignes.length]);
  }
  lisez.addRow([]);
  lisez.addRow(['', 'Exporté le ' + new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }) + ' par ' + s.nom + '. Les codes (fonction, statut…) se traduisent avec l’onglet « Listes de choix ».']);
  lisez.getColumn(2).alignment = { wrapText: true, vertical: 'top' };

  const jour = new Date().toISOString().slice(0, 10);
  const nom = 'referentiel-' + (choix === 'tout' ? 'complet' : tables[0].onglet.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '-')) + '-' + jour + '.xlsx';
  return new Response(new Uint8Array(await wb.xlsx.writeBuffer()), {
    headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${nom}"` },
  });
}

/** Dates gardées en dates Excel ; objets (avant/après du journal) en texte lisible. */
function valeur(v: unknown) {
  if (v === null || v === undefined || v instanceof Date || typeof v !== 'object') return v ?? null;
  return JSON.stringify(v);
}
