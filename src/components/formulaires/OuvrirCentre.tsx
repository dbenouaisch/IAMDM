'use client';
import { useState } from 'react';
import { Formulaire, Champ } from './Formulaire';
import { ouvrirCentre } from '@/app/actions';

export function OuvrirCentre({ franchisees, aujourdhui }: { franchisees: { v: number; l: string }[]; aujourdhui: string }) {
  const [mode, setMode] = useState<'succursale' | 'franchise' | ''>('');
  return (
    <Formulaire action={ouvrirCentre} bouton="J’ouvre le centre">
      <Champ libelle="Nom du centre" nom="nomBoutique" requis aide="Par exemple : Paris 14e - Gal Leclerc" />
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1.5 font-semibold text-ia-titre">Mode d’exploitation <span aria-hidden="true" className="text-ia-orange-texte">*</span></legend>
        <div className="flex flex-wrap gap-2">
          {(['succursale', 'franchise'] as const).map((m) => (
            <label key={m} className="pastille cursor-pointer has-[:checked]:border-ia-marine has-[:checked]:bg-ia-marine has-[:checked]:font-semibold has-[:checked]:text-white">
              <input type="radio" name="modeExploitation" value={m} className="sr-only" onChange={() => setMode(m)} />{m === 'succursale' ? 'Succursale (Siège)' : 'Franchise'}
            </label>
          ))}
        </div>
      </fieldset>
      {mode === 'franchise' && <>
        <Champ libelle="Société franchisée qui exploite" nom="idSociete" requis options={franchisees} aide="Si elle n’existe pas, créez-la d’abord dans Sociétés." />
        <Champ libelle="Référence du contrat" nom="referenceContrat" aide="Facultatif" />
      </>}
      <Champ libelle="Adresse" nom="adresse" requis />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[10em_1fr]"><Champ libelle="Code postal" nom="codePostal" requis inputMode="numeric" maxLength={5} /><Champ libelle="Ville" nom="ville" requis /></div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><Champ libelle="Téléphone" nom="telephone" type="tel" /><Champ libelle="E-mail" nom="email" type="email" /></div>
      <Champ libelle="Date d’ouverture" nom="dateOuverture" type="date" requis defaut={aujourdhui} />
      <div className="flex flex-col gap-2 rounded-ia bg-statut-ok-fond p-4 text-[15px] text-ia-titre">
        <span className="text-[13px] font-bold tracking-widest text-statut-ok-texte uppercase">L’application s’en charge</span>
        <span>✓ Numéro du centre attribué automatiquement, jamais réutilisé</span>
        <span>✓ Département, zone et région déduits du code postal</span>
        <span>✓ Succursale : rattachée au Siège · Franchise : contrat créé avec la société</span>
        <span>✓ Le gérant principal à désigner apparaît dans « À faire »</span>
      </div>
    </Formulaire>
  );
}
