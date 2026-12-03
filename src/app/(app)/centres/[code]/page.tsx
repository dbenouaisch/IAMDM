import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { CollapsibleCard } from '@/components/ui/CollapsibleCard';
import { Champs } from '@/components/ui/Champs';
import { Gestes } from '@/components/formulaires/Gestes';
import { chargerReseau, historique } from '@/lib/serveur/lecture';
import { exigerSession } from '@/lib/serveur/session';
import { peut } from '@/lib/roles';
import { dateFr, dateIso } from '@/lib/regles';

const MODE: Record<string, string> = { succursale: 'Succursale', franchise: 'Franchise' };
const ACTION: Record<string, string> = { creation: 'Création', modification: 'Modification' };

export default async function FicheCentre({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ geste?: string }> }) {
  const code = Number((await params).code);
  const { geste } = await searchParams;
  const [r, histo, session] = await Promise.all([chargerReseau(), historique('boutique', code, 5), exigerSession()]);
  const b = r.boutiques.find((x) => x.codeBoutique === code);
  if (!b) notFound();
  const soc = new Map(r.societes.map((x) => [x.id, x]));
  const s = b.idSociete ? soc.get(b.idSociete) : undefined;
  const e = r.etatCentre(b);
  const ferme = b.statut === 'ferme';
  const contrats = r.contrats.filter((c) => c.idBoutique === b.id).sort((x, y) => y.dateDebut.localeCompare(x.dateDebut));
  const ct = contrats.find((c) => r.enCours(c));
  const equipe = r.affectations.filter((a) => a.idBoutique === b.id && r.enCours(a)).sort((x, y) => Number(y.estPrincipal) - Number(x.estPrincipal));
  const pers = new Map(r.personnes.map((p) => [p.id, p]));
  const nomP = (id: number) => { const p = pers.get(id); return p ? p.prenom + ' ' + p.nom : '—'; };
  const gerant = equipe.find((a) => a.estPrincipal);
  const dejaLa = new Set(equipe.map((a) => a.idPersonne));
  const jourFr = (d: Date) => dateFr(dateIso(d));
  return (
    <>
      <PageHeader surTitre={'Centre n° ' + b.codeBoutique + (b.modeExploitation ? ' · ' + MODE[b.modeExploitation] : '')} titre={b.nomBoutique}
        phrase="Tout ce qui concerne ce centre se fait depuis cette page." recherche={false}
        action={<div className="flex flex-wrap gap-2">
          <StatusBadge ton={ferme ? 'neutre' : e.complete ? 'ok' : 'alerte'}>{ferme ? 'Fermé' : e.complete ? 'Complète' : 'À compléter · ' + e.manquants.length + ' information' + (e.manquants.length > 1 ? 's' : '')}</StatusBadge>
          {b.zone && <StatusBadge>{b.zone + (b.departement ? ' · ' + b.departement : '')}</StatusBadge>}
        </div>} />
      <Link href="/centres" className="btn-lien self-start">← Tous les centres</Link>
      <div className="flex flex-wrap items-start gap-8">
        <div className="grid min-w-0 flex-[999_1_520px] grid-cols-1 items-start gap-4 sm:grid-cols-2">
          <CollapsibleCard as="section" ouverte
            entete={<><span className="text-[13px] font-semibold tracking-widest text-ia-marine uppercase">Coordonnées</span><h2 className="m-0 text-[19px] font-bold">{b.adresse || 'Adresse à compléter'}</h2><p className="m-0">{[b.codePostal, b.ville].filter(Boolean).join(' ')}{b.telephone ? ' · ' + b.telephone : ''}</p></>}
            detail={<Champs champs={[{ l: 'Département · zone', v: [b.departement, b.zone].filter(Boolean).join(' · ') }, { l: 'Région', v: b.region }, { l: 'E-mail', v: b.email }, { l: 'Fiche sur le site', v: b.urlFiche?.replace(/^https?:\/\/(www\.)?/, '') }]} />} />
          <CollapsibleCard as="section"
            entete={<><span className="text-[13px] font-semibold tracking-widest text-ia-marine uppercase">Exploitant</span><h2 className="m-0 text-[19px] font-bold">{s?.raisonSociale ?? 'Société à compléter'}</h2>
              <p className="m-0">{b.modeExploitation === 'franchise' ? (ct ? 'Contrat de franchise depuis le ' + dateFr(ct.dateDebut) : 'Aucun contrat en cours') : b.modeExploitation === 'succursale' ? 'Succursale du Siège' : 'Mode d’exploitation à compléter'}</p></>}
            detail={<Champs champs={[{ l: 'Mode d’exploitation', v: b.modeExploitation ? MODE[b.modeExploitation] : null },
              ...contrats.map((c) => ({ l: 'Contrat' + (c === ct ? ' en cours' : ''), v: (soc.get(c.idSociete)?.raisonSociale ?? '') + ' · du ' + dateFr(c.dateDebut) + (c.dateFin ? ' au ' + dateFr(c.dateFin) : '') + (c.reference ? ' · réf. ' + c.reference : '') }))]} />} />
          <CollapsibleCard as="section"
            entete={<><span className="text-[13px] font-semibold tracking-widest text-ia-marine uppercase">Équipe</span><h2 className="m-0 text-[19px] font-bold">{gerant ? nomP(gerant.idPersonne) : 'Gérant principal à désigner'}</h2><p className="m-0">{gerant ? 'Gérant principal · ' : ''}{equipe.length} personne{equipe.length > 1 ? 's' : ''} en poste</p></>}
            detail={<Champs champs={equipe.map((a) => ({ l: nomP(a.idPersonne), v: r.libelle('role', a.role) + (a.estPrincipal ? ' principal' : '') + ' · employé par ' + (soc.get(a.idSocieteEmployeur)?.raisonSociale ?? '') }))} />} />
          <CollapsibleCard as="section"
            entete={<><span className="text-[13px] font-semibold tracking-widest text-ia-marine uppercase">Historique</span><h2 className="m-0 text-[19px] font-bold">{histo.length ? 'Dernier changement le ' + jourFr(histo[0].le) : 'Aucun changement'}</h2><p className="m-0">{histo[0]?.auteur ?? 'Données du fichier des centres'}</p></>}
            detail={<Champs champs={histo.map((h) => ({ l: jourFr(h.le), v: (ACTION[h.action] ?? h.action) + ' · ' + h.auteur }))} />} />
        </div>
        <aside aria-label="Que se passe-t-il pour ce centre ?" className="panneau-collant w-full flex-[1_1_360px] rounded-ia border border-ia-bord bg-ia-fond p-5 lg:sticky lg:max-w-[460px]">
          {!peut(session.role, 'utilisateur') ? <p className="m-0">Vous consultez ce centre en lecture seule. Pour signaler un changement, adressez-vous à un utilisateur ou au référent.</p> : <Gestes initial={geste} d={{
            codeBoutique: b.codeBoutique, mode: b.modeExploitation, ferme, aujourdhui: r.jour, contratEnCours: !!ct,
            franchisees: r.societes.filter((x) => x.typeSociete === 'franchisee' && x.statut === 'actif' && x.id !== ct?.idSociete).map((x) => ({ v: x.id, l: x.raisonSociale })),
            societes: r.societes.filter((x) => x.statut === 'actif').map((x) => ({ v: x.id, l: x.raisonSociale + (x.typeSociete === 'siege' ? ' (Siège)' : '') })),
            personnes: r.personnes.filter((p) => p.statut === 'actif' && !dejaLa.has(p.id)).map((p) => ({ v: p.id, l: p.prenom + ' ' + p.nom + ' · ' + r.libelle('fonction', p.fonction) })),
            fonctions: r.options('fonction'), roles: r.options('role'), statuts: r.options('statut_centre', b.statut),
            equipe: equipe.map((a) => ({ id: a.id, libelle: nomP(a.idPersonne) + ' · ' + r.libelle('role', a.role) + (a.estPrincipal ? ' principal' : '') })),
            centre: { nomBoutique: b.nomBoutique, adresse: b.adresse, codePostal: b.codePostal, ville: b.ville, telephone: b.telephone, email: b.email, urlFiche: b.urlFiche, modeExploitation: b.modeExploitation, idSociete: b.idSociete, statut: b.statut },
          }} />}
        </aside>
      </div>
    </>
  );
}
