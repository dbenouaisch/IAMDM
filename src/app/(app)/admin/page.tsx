import { count } from 'drizzle-orm';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { CollapsibleCard } from '@/components/ui/CollapsibleCard';
import { Onglets } from '@/components/ui/Onglets';
import { StatusBadge, type Ton } from '@/components/ui/StatusBadge';
import { ImportExcel, ListeCodes, Comptes, ExportDonnees } from '@/components/formulaires/Admin';
import { GROUPES, tablesPour } from '@/lib/serveur/tables-export';
import { peut } from '@/lib/roles';
import { exigerSession } from '@/lib/serveur/session';
import { chargerReseau, derniersChangements } from '@/lib/serveur/lecture';
import { getDb, schema as S } from '@/lib/serveur/db';
import { dernieresConnexions } from '@/lib/serveur/connexions';
import { dateFr, dateIso } from '@/lib/regles';

export const metadata = { title: 'Administration' };
const DOMAINES: [string, string][] = [['fonction', 'Fonctions (métier)'], ['role', 'Rôles dans un centre'], ['statut_centre', 'Statuts d’un centre'], ['statut_societe', 'Statuts d’une société'], ['statut_personne', 'Statuts d’une personne'], ['type_contrat', 'Types de contrat']];

/** Un onglet = un moment de la vie du référentiel : au quotidien, de temps en temps, en cas de doute. */
const ONGLETS = [
  { id: 'acces', quand: 'Au quotidien', libelle: 'Accès', titre: 'Gérer les accès', phrase: 'Qui peut se connecter, et pour quoi faire. On ajoute une personne qui arrive, on change son rôle, on redonne un mot de passe oublié, on désactive un compte au départ.', admin: true },
  { id: 'donnees', quand: 'De temps en temps', libelle: 'Données', titre: 'Faire évoluer les données', phrase: 'Sortir les données dans Excel, mettre à jour beaucoup de centres d’un coup, ajuster les valeurs proposées dans les fiches.' },
  { id: 'controle', quand: 'En cas de doute', libelle: 'Contrôle', titre: 'Contrôler et protéger', phrase: 'Retrouver qui a changé quoi, voir qui s’est connecté, et garder une copie des données.' },
] as const;
type IdOnglet = (typeof ONGLETS)[number]['id'];

export default async function Admin({ searchParams }: { searchParams: Promise<{ onglet?: string }> }) {
  const s = await exigerSession('referent');
  const admin = peut(s.role, 'administrateur');
  const permis = ONGLETS.filter((x) => admin || !('admin' in x));
  const demande = (await searchParams).onglet;
  const o = permis.find((x) => x.id === demande) ?? permis[0];
  const [journal, comptes, connexions] = await Promise.all([derniersChangements(15),
    admin ? getDb().select().from(S.utilisateur).orderBy(S.utilisateur.nom) : [], admin ? dernieresConnexions(20) : null]);
  const actifs = comptes.filter((c) => c.actif);
  const dernier = journal[0];
  return (
    <>
      <PageHeader surTitre={'Administration · ' + (admin ? 'administrateur' : 'référent')} titre="Les réglages du référentiel" phrase={admin ? 'Qui a accès, comment les données évoluent, et ce qui les protège.' : 'Faire évoluer les données et retrouver qui a changé quoi. Les comptes restent gérés par l’administrateur.'} recherche={false}
        chiffres={<>
        {admin && <KpiCard label="Comptes actifs" value={actifs.length} hint={'dont ' + actifs.filter((c) => c.role === 'administrateur').length + ' administrateur(s)'} />}
        <KpiCard label="Dernier changement" value={dernier ? depuis(dernier.le) : '—'} hint={dernier ? 'le ' + dateFr(dateIso(dernier.le)) + ', par ' + dernier.auteur.replace(/ \(.*\)$/, '') : 'Aucun changement pour l’instant'} />
        {connexions && <KpiCard label="Connexions refusées" value={connexions.echecs24h} hint={connexions.echecs24h ? 'Ces dernières 24 h · voir l’onglet Contrôle' : 'Aucune ces dernières 24 h'} />}
        </>} />

      <Onglets base="/admin" actif={o.id} onglets={permis.map(({ id, libelle, quand }) => ({ id, libelle, quand }))} />

      <section aria-labelledby="t-onglet" className="flex flex-col gap-5">
        <div className="flex flex-col gap-1 border-l-4 border-ia-orange pl-4">
          <span className="text-sm font-bold uppercase tracking-[0.12em] text-ia-orange-texte">{o.quand}</span>
          <h2 id="t-onglet" className="m-0 text-[26px] font-bold">{o.titre}</h2>
          <p className="m-0 max-w-[75ch] text-ia-doux">{o.phrase}</p>
        </div>
        {await Contenu({ id: o.id, moi: s.id, admin, comptes, journal, connexions })}
      </section>
    </>
  );
}

async function Contenu({ id, moi, admin, comptes, journal, connexions }: {
  id: IdOnglet; moi: number; admin: boolean; comptes: (typeof S.utilisateur.$inferSelect)[];
  journal: Awaited<ReturnType<typeof derniersChangements>>; connexions: Awaited<ReturnType<typeof dernieresConnexions>> | null;
}) {
  if (id === 'acces') {
    return <Comptes comptes={comptes.map((c) => ({ id: c.id, identifiant: c.identifiant, nom: c.nom, role: c.role, actif: c.actif, moi: c.id === moi }))} />;
  }

  if (id === 'donnees') {
    const db = getDb();
    const tables = tablesPour(admin);
    const [r, ...comptages] = await Promise.all([chargerReseau(), ...tables.map((t) => db.select({ n: count() }).from(S[t.cle]))]);
    const lignes = Object.fromEntries(tables.map((t, i) => [t.cle, comptages[i][0].n]));
    return (
      <>
        <Bloc titre="Exporter les données" phrase="Cochez ce que vous voulez sortir dans Excel. Chaque table est expliquée ; le fichier reprend ces explications.">
          <ExportDonnees tables={tables} groupes={GROUPES} lignes={lignes} />
        </Bloc>
        <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 lg:grid-cols-2">
          <CollapsibleCard entete={<EnteteBloc titre="Mise à jour par fichier Excel" phrase="Pour modifier beaucoup de centres d’un coup. Rien n’est enregistré avant votre confirmation." />} detail={<ImportExcel />} />
          <CollapsibleCard entete={<EnteteBloc titre="Listes de choix" phrase="Les valeurs proposées dans les fiches. On ajoute, on renomme, on désactive ; on ne supprime jamais." />}
            detail={<div className="flex flex-col gap-5 pt-2">{DOMAINES.map(([d, l]) => <ListeCodes key={d} domaine={d} libelle={l} codes={r.codes.filter((c) => c.domaine === d)} />)}</div>} />
        </ul>
      </>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {connexions && <Bloc titre="Connexions récentes" phrase="Les 20 dernières tentatives. Après 5 essais ratés, le compte est mis en attente 15 minutes.">
          {connexions.liste.length === 0 ? <p className="m-0">Aucune connexion notée pour l’instant.</p> : (
            <Lignes>{connexions.liste.map((c, i) => {
              const [ton, l] = ISSUE[c.reussie ? 'ok' : c.motif ?? 'mot_de_passe'] ?? ISSUE.mot_de_passe;
              return <Ligne key={i} titre={c.nom ?? c.identifiant} detail={heureFr(c.le) + (c.ip ? ' · adresse ' + c.ip : '')} badge={<StatusBadge ton={ton}>{l}</StatusBadge>} />;
            })}</Lignes>
          )}
        </Bloc>}
        <Bloc titre="Historique des changements" phrase="Les 15 derniers changements. L’ancienne valeur est toujours gardée ; tout l’historique s’exporte depuis l’onglet Données.">
          {journal.length === 0 ? <p className="m-0">Aucun changement pour l’instant.</p> : (
            <Lignes>{journal.map((j, i) => (
              <Ligne key={i} titre={libelleGeste(j.geste ?? j.action) + ' · ' + j.tableNom + ' ' + j.enregistrementId} detail={heureFr(j.le) + ' · ' + j.auteur.replace(/ \(.*\)$/, '')} />
            ))}</Lignes>
          )}
        </Bloc>
      </div>
      {admin && <div className="carte sm:flex-row sm:items-center sm:justify-between">
        <EnteteBloc titre="Sauvegarde" phrase="Une copie complète est faite chaque nuit sur le serveur et gardée 14 jours. Vous pouvez aussi télécharger une copie technique complète (fichier JSON)." />
        <a href="/api/export" className="btn-secondaire shrink-0 self-start sm:self-center">Je télécharge une sauvegarde</a>
      </div>}
    </>
  );
}

function EnteteBloc({ titre, phrase }: { titre: string; phrase: string }) {
  return <div className="flex flex-col gap-1"><h3 className="m-0 text-[19px] font-bold">{titre}</h3><p className="m-0 text-ia-doux">{phrase}</p></div>;
}
function Bloc({ titre, phrase, children }: { titre: string; phrase: string; children: React.ReactNode }) {
  return <div className="carte gap-4"><EnteteBloc titre={titre} phrase={phrase} /><div className="border-t border-ia-gris pt-4">{children}</div></div>;
}
function Lignes({ children }: { children: React.ReactNode }) {
  return <ul className="m-0 flex list-none flex-col divide-y divide-ia-bord p-0">{children}</ul>;
}
function Ligne({ titre, detail, badge }: { titre: string; detail: string; badge?: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 first:pt-0 last:pb-0">
      <span className="flex min-w-0 flex-col"><span className="font-semibold">{titre}</span><span className="text-sm text-ia-doux">{detail}</span></span>
      {badge}
    </li>
  );
}

/** « Aujourd’hui », « Hier », « Il y a 3 j » : plus parlant qu’une date dans un chiffre clé. */
function depuis(d: Date) {
  const j = Math.floor((Date.now() - d.getTime()) / 86400000);
  return j <= 0 ? 'Aujourd’hui' : j === 1 ? 'Hier' : 'Il y a ' + j + ' j';
}
const libelleGeste = (g: string) => g.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** Issue d'une tentative de connexion, toujours écrite (jamais la couleur seule). */
const ISSUE: Record<string, [Ton, string]> = {
  ok: ['ok', 'Connexion réussie'], mot_de_passe: ['ko', 'Refusée · mauvais mot de passe'], inconnu: ['ko', 'Refusée · identifiant inconnu'],
  desactive: ['ko', 'Refusée · compte désactivé'], attente: ['alerte', 'Mise en attente · trop d’essais'],
};
const heureFr = (d: Date) => d.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
