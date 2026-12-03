'use client';
import { useState, useTransition } from 'react';
import { repondreOutil } from '@/app/actions';
import { Dialogue } from '@/components/ui/Dialogue';

/** Ce que l'outil pourra faire, en clair, puis « J'autorise » / « Je refuse ». La réponse renvoie le navigateur vers l'outil. */
export function Consentement({ parametres, nomOutil, hoteRetour, nomAdmin }: { parametres: string; nomOutil: string; hoteRetour: string; nomAdmin: string }) {
  const [enCours, lancer] = useTransition();
  const [refus, setRefus] = useState<string | null>(null);
  const repondre = (accord: boolean) => lancer(async () => {
    const r = await repondreOutil(parametres, accord);
    if (r.ok) window.location.assign(r.adresse); else setRefus(r.refus);
  });
  return (
    <>
      <div className="carte gap-5">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-[19px] font-bold">Ce que cet outil pourra faire</h2>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
            <li><b>Lire</b> les centres, les sociétés, les contrats, les équipes et les personnes, <b>e-mails compris</b>.</li>
            <li><b>Jamais modifier</b> quoi que ce soit, ni voir les comptes, les mots de passe ou l’historique.</li>
          </ul>
        </div>
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-[19px] font-bold">À vérifier avant de dire oui</h2>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
            <li>Le nom « {nomOutil} » est celui que l’outil s’est donné. Il répondra à l’adresse <b className="break-all font-mono">{hoteRetour}</b> : elle doit correspondre à l’outil que vous êtes en train de brancher (par exemple chatgpt.com ou claude.ai).</li>
            <li>Les données lues partiront chez l’éditeur de cet outil.</li>
          </ul>
        </div>
        <p className="m-0 text-ia-doux">L’autorisation est donnée au nom de {nomAdmin}. Elle apparaîtra dans <b>Administration › Accès externes</b>, où vous pourrez la couper à tout moment.</p>
        <div className="flex flex-wrap items-center gap-4 border-t border-ia-gris pt-4">
          <button type="button" className="btn-principal" disabled={enCours} onClick={() => repondre(true)}>{enCours ? 'Un instant…' : 'J’autorise'}</button>
          <button type="button" className="btn-secondaire" disabled={enCours} onClick={() => repondre(false)}>Je refuse</button>
        </div>
      </div>
      {refus && <Dialogue titre="Ce branchement n’a pas abouti" raison={refus} onFermer={() => setRefus(null)} />}
    </>
  );
}
