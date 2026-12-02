import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { CollapsibleCard } from '@/components/ui/CollapsibleCard';
import { Champs } from '@/components/ui/Champs';
import { ImportExcel, ListeCodes, Comptes, ExportDonnees } from '@/components/formulaires/Admin';
import { TABLES_EXPORT } from '@/lib/serveur/tables-export';
import { exigerSession } from '@/lib/serveur/session';
import { chargerReseau, derniersChangements } from '@/lib/serveur/lecture';
import { getDb, schema as S } from '@/lib/serveur/db';
import { dernieresConnexions } from '@/lib/serveur/connexions';
import { StatusBadge, type Ton } from '@/components/ui/StatusBadge';
import { dateFr } from '@/lib/regles';

export const metadata = { title: 'Administration' };
const DOMAINES: [string, string][] = [['fonction', 'Fonctions (métier)'], ['role', 'Rôles dans un centre'], ['statut_centre', 'Statuts d’un centre'], ['statut_societe', 'Statuts d’une société'], ['statut_personne', 'Statuts d’une personne'], ['type_contrat', 'Types de contrat']];

export default async function Admin() {
  const s = await exigerSession('referent');
  const r = await chargerReseau();
  const [journal, comptes, connexions] = await Promise.all([derniersChangements(15), getDb().select().from(S.utilisateur).orderBy(S.utilisateur.nom), dernieresConnexions(20)]);
  const actifs = comptes.filter((c) => c.actif);
  const dernier = journal[0];
  return (
    <>
      <PageHeader surTitre="Administration · réservé au référent" titre="Les réglages du référentiel" phrase="Qui a accès, comment les données évoluent, et ce qui les protège. Les autres utilisateurs ne voient pas cette page." recherche={false}
        chiffres={<>
        <KpiCard label="Comptes actifs" value={actifs.length} hint={'dont ' + actifs.filter((c) => c.role === 'referent').length + ' référent(s)'} />
        <KpiCard label="Dernier changement" value={dernier ? depuis(dernier.le) : '—'} hint={dernier ? 'le ' + dateFr(dernier.le.toISOString().slice(0, 10)) + ', par ' + dernier.auteur.replace(/ \(.*\)$/, '') : 'Aucun changement pour l’instant'} />
        <KpiCard label="Connexions refusées" value={connexions.echecs24h} hint={connexions.echecs24h ? 'Ces dernières 24 h · détail plus bas' : 'Aucune ces dernières 24 h'} />
        </>} />

      <nav aria-label="Parties de la page" className="flex flex-wrap gap-2">
        {PARTIES.map(([id, l]) => <a key={id} href={'#' + id} className="pastille">{l}</a>)}
      </nav>

      <Partie id="acces" surTitre="Au quotidien" titre="Gérer les accès" phrase="Qui peut se connecter, avec quel rôle. On ajoute une personne qui arrive, on redonne un mot de passe oublié, on désactive un compte au départ.">
        <div className="carte"><Comptes comptes={comptes.map((c) => ({ id: c.id, identifiant: c.identifiant, nom: c.nom, role: c.role, actif: c.actif, moi: c.id === s.id }))} /></div>
      </Partie>

      <Partie id="donnees" surTitre="De temps en temps" titre="Faire évoluer les données" phrase="Mettre à jour beaucoup de centres d’un coup, ajuster les valeurs proposées dans les fiches, ou sortir les données dans Excel.">
        <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 lg:grid-cols-2">
          <CollapsibleCard entete={<><h3 className="m-0 text-[19px] font-bold">Mise à jour par fichier Excel</h3><p className="m-0">Pour modifier beaucoup de centres d’un coup. Rien n’est enregistré avant votre confirmation.</p></>} detail={<ImportExcel />} />
          <CollapsibleCard entete={<><h3 className="m-0 text-[19px] font-bold">Listes de choix</h3><p className="m-0">Les valeurs proposées dans les fiches. On ajoute, on renomme, on désactive ; on ne supprime jamais.</p></>}
            detail={<div className="flex flex-col gap-5 pt-2">{DOMAINES.map(([d, l]) => <ListeCodes key={d} domaine={d} libelle={l} codes={r.codes.filter((c) => c.domaine === d)} />)}</div>} />
          <CollapsibleCard entete={<><h3 className="m-0 text-[19px] font-bold">Exporter les données</h3><p className="m-0">Une table ou tout le référentiel, dans un fichier Excel. Pour un tableau croisé, un envoi, une vérification.</p></>}
            detail={<ExportDonnees tables={TABLES_EXPORT} />} />
        </ul>
      </Partie>

      <Partie id="controle" surTitre="En cas de doute" titre="Contrôler et protéger" phrase="Voir qui s’est connecté, retrouver qui a changé quoi, et garder une copie des données.">
        <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 lg:grid-cols-2">
          <CollapsibleCard ouverte={connexions.echecs24h >= 5}
            entete={<><h3 className="m-0 text-[19px] font-bold">Connexions récentes</h3><p className="m-0">Les 20 dernières tentatives : qui, quand, d’où. Après 5 essais ratés, le compte est mis en attente 15 minutes.</p></>}
            detail={connexions.liste.length === 0 ? <p className="m-0 pt-2">Aucune connexion notée pour l’instant.</p> : (
              <ul className="m-0 flex list-none flex-col divide-y divide-ia-bord p-0 pt-2">
                {connexions.liste.map((c, i) => {
                  const [ton, l] = ISSUE[c.reussie ? 'ok' : c.motif ?? 'mot_de_passe'] ?? ISSUE.mot_de_passe;
                  return (
                    <li key={i} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
                      <span className="flex min-w-0 flex-col">
                        <span className="font-semibold">{c.nom ?? c.identifiant}</span>
                        <span className="text-sm text-ia-doux">{heureFr(c.le)}{c.ip ? ' · adresse ' + c.ip : ''}</span>
                      </span>
                      <StatusBadge ton={ton}>{l}</StatusBadge>
                    </li>
                  );
                })}
              </ul>
            )} />
          <CollapsibleCard entete={<><h3 className="m-0 text-[19px] font-bold">Historique des changements</h3><p className="m-0">Les 15 derniers changements : qui, quoi, quand. L’ancienne valeur est toujours gardée.</p></>}
            detail={<Champs champs={journal.map((j) => ({ l: dateFr(j.le.toISOString().slice(0, 10)), v: (j.geste ?? j.action) + ' · ' + j.tableNom + ' ' + j.enregistrementId + ' · ' + j.auteur }))} />} />
          <CollapsibleCard entete={<><h3 className="m-0 text-[19px] font-bold">Sauvegarde</h3><p className="m-0">Une copie complète est faite chaque nuit sur le serveur. Vous pouvez aussi en télécharger une.</p></>}
            detail={<Champs champs={[{ l: 'Fréquence', v: 'Chaque nuit, gardée 14 jours' }, { l: 'Contenu', v: 'Centres, sociétés, personnes, équipes, contrats, listes, historique' }]} />}
            actions={<a href="/api/export" className="btn-secondaire">Je télécharge une sauvegarde</a>} />
        </ul>
      </Partie>
    </>
  );
}

/** « Aujourd’hui », « Hier », « Il y a 3 j » : plus parlant qu’une date dans un chiffre clé. */
function depuis(d: Date) {
  const j = Math.floor((Date.now() - d.getTime()) / 86400000);
  return j <= 0 ? 'Aujourd’hui' : j === 1 ? 'Hier' : 'Il y a ' + j + ' j';
}

/** Issue d'une tentative de connexion, toujours écrite (jamais la couleur seule). */
const ISSUE: Record<string, [Ton, string]> = {
  ok: ['ok', 'Connexion réussie'], mot_de_passe: ['ko', 'Refusée · mauvais mot de passe'], inconnu: ['ko', 'Refusée · identifiant inconnu'],
  desactive: ['ko', 'Refusée · compte désactivé'], attente: ['alerte', 'Mise en attente · trop d’essais'],
};
const heureFr = (d: Date) => d.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const PARTIES = [['acces', 'Gérer les accès'], ['donnees', 'Faire évoluer les données'], ['controle', 'Contrôler et protéger']] as const;

/** Une partie de la page = un moment de l'histoire du référent (quotidien, de temps en temps, en cas de doute). */
function Partie({ id, surTitre, titre, phrase, children }: { id: string; surTitre: string; titre: string; phrase: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={'t-' + id} className="flex scroll-mt-28 flex-col gap-4">
      <div className="flex flex-col gap-1 border-l-4 border-ia-orange pl-4">
        <span className="text-sm font-bold uppercase tracking-[0.12em] text-ia-orange-texte">{surTitre}</span>
        <h2 id={'t-' + id} className="m-0 text-[24px] font-bold">{titre}</h2>
        <p className="m-0 max-w-[75ch] text-ia-doux">{phrase}</p>
      </div>
      {children}
    </section>
  );
}
