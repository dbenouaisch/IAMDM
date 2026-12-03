'use client';
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dialogue } from '../ui/Dialogue';
import type { Resultat } from '@/app/actions';

type Action = (etat: unknown, fd: FormData) => Promise<Resultat>;
const Ctx = createContext<Record<string, string>>({});

/** Formulaire relié à une action serveur : erreurs sous les champs, fenêtre de refus, message de réussite. */
export function Formulaire({ action, children, bouton, secondaire, className = '', apres, discret = false, lectureSeule = false }: {
  action: Action; children: React.ReactNode; bouton: string; secondaire?: React.ReactNode; className?: string; apres?: (r: Resultat) => void;
  /** Bouton secondaire : quand l'écran a déjà son bouton principal (un seul par écran). */ discret?: boolean;
  /** Rôle Lecteur : les champs restent lisibles, grisés, sans bouton d'envoi. */ lectureSeule?: boolean;
}) {
  const [etat, envoyer, enCours] = useActionState(action, null as Resultat | null);
  const [refus, setRefus] = useState<Resultat | null>(null);
  const routeur = useRouter();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!etat) return;
    if (etat.ok) { if (etat.redirection) routeur.push(etat.redirection); else routeur.refresh(); apres?.(etat); }
    else setRefus(etat);
  }, [etat]); // eslint-disable-line react-hooks/exhaustive-deps
  const champs = etat && !etat.ok ? etat.champs ?? {} : {};
  const libelles = (c: string) => form.current?.querySelector(`[name="${c}"]`)?.closest('label')?.querySelector('[data-libelle]')?.textContent ?? c;
  return (
    <Ctx.Provider value={champs}>
      {/* Envoi manuel : la saisie reste en place après un refus (une action de formulaire React viderait les champs). */}
      <form ref={form} onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => envoyer(fd)); }} className={'flex flex-col gap-4 ' + className} noValidate>
        {etat?.ok && <p role="status" className="m-0 rounded-ia bg-statut-ok-fond p-4 font-semibold text-statut-ok-texte">{etat.message}</p>}
        {lectureSeule ? <fieldset disabled className="contents">{children}</fieldset> : children}
        {!lectureSeule && <div className={discret ? 'flex flex-wrap items-center gap-4' : 'flex flex-wrap items-center gap-4 max-sm:sticky max-sm:bottom-0 max-sm:z-10 max-sm:-mx-4 max-sm:border-t max-sm:border-ia-bord max-sm:bg-white max-sm:p-3'}>
          <button className={(discret ? 'btn-secondaire' : 'btn-principal') + ' max-sm:flex-1'} disabled={enCours}>{enCours ? 'Un instant…' : bouton}</button>
          {secondaire}
        </div>}
      </form>
      {refus && !refus.ok && (
        <Dialogue titre="Ce n’est pas encore enregistré" raison={refus.refus}
          points={Object.entries(refus.champs ?? {}).map(([c, m]) => libelles(c) + ' : ' + m)}
          onFermer={() => { const c = Object.keys(refus.ok ? {} : refus.champs ?? {})[0]; setRefus(null); if (c) (form.current?.querySelector(`[name="${c}"]`) as HTMLElement | null)?.focus(); }} />
      )}
    </Ctx.Provider>
  );
}

/** Champ de saisie avec libellé, aide et message d'erreur. */
export function Champ({ libelle, aide, nom, type = 'text', defaut, requis, options, ...rest }: {
  libelle: string; aide?: string; nom: string; type?: string; defaut?: string | number | null; requis?: boolean; options?: { v: string | number; l: string }[];
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'defaultValue'>) {
  const err = useContext(Ctx)[nom];
  const id = 'f-' + nom;
  const commun = { id, name: nom, 'aria-invalid': !!err || undefined, 'aria-describedby': err ? id + '-err' : undefined };
  return (
    <label className="champ" htmlFor={id}>
      <span data-libelle>{libelle}{requis && <span aria-hidden="true" className="text-ia-orange-texte"> *</span>}</span>
      {aide && <small>{aide}</small>}
      {options ? (
        <select {...commun} {...(rest as React.SelectHTMLAttributes<HTMLSelectElement>)} defaultValue={defaut ?? ''} className="saisie">
          {!requis && <option value="">—</option>}
          {requis && defaut == null && <option value="">Choisissez…</option>}
          {options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
      ) : type === 'checkbox' ? null : (
        <input {...commun} type={type} defaultValue={rest.value === undefined ? defaut ?? '' : undefined} className="saisie" {...rest} />
      )}
      {err && <span id={id + '-err'} className="erreur">{err}</span>}
    </label>
  );
}
export function Case({ libelle, nom, defaut }: { libelle: string; nom: string; defaut?: boolean }) {
  const err = useContext(Ctx)[nom];
  return (
    <label className="flex min-h-11 flex-wrap items-center gap-3 font-semibold text-ia-titre">
      <input type="checkbox" name={nom} defaultChecked={defaut} aria-invalid={!!err || undefined} className="h-5 w-5 accent-ia-marine" /><span data-libelle>{libelle}</span>
      {err && <span className="erreur w-full">{err}</span>}
    </label>
  );
}

/** Mot de passe facile à dicter : 3 groupes de 4, sans caractères ambigus (0/O, 1/l/I). */
export function genererMotDePasse() {
  const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const n = new Uint32Array(12); crypto.getRandomValues(n);
  const c = Array.from(n, (x) => a[x % a.length]).join('');
  return c.slice(0, 4) + '-' + c.slice(4, 8) + '-' + c.slice(8, 12);
}

/** Champ mot de passe contrôlé : afficher / masquer, et proposition d'un mot de passe sûr. */
export function ChampMotDePasse({ libelle, nom, aide, valeur, onValeur, generer = true, autoComplete = 'new-password' }: {
  libelle: string; nom: string; aide?: string; valeur: string; onValeur: (v: string) => void; generer?: boolean; autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);
  const err = useContext(Ctx)[nom];
  const id = 'f-' + nom;
  return (
    <div className="champ">
      <label htmlFor={id} data-libelle>{libelle}<span aria-hidden="true" className="text-ia-orange-texte"> *</span></label>
      {aide && <small>{aide}</small>}
      <div className="flex flex-wrap items-stretch gap-2">
        <input id={id} name={nom} type={visible ? 'text' : 'password'} value={valeur} onChange={(e) => onValeur(e.target.value)} autoComplete={autoComplete} spellCheck={false}
          aria-invalid={!!err || undefined} aria-describedby={err ? id + '-err' : undefined} className="saisie min-w-0 flex-1 font-mono tracking-wide" />
        <button type="button" className="btn-secondaire" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? 'Masquer' : 'Afficher'}</button>
        {generer && <button type="button" className="btn-secondaire" onClick={() => { onValeur(genererMotDePasse()); setVisible(true); }}>Je génère un mot de passe</button>}
      </div>
      {err && <span id={id + '-err'} className="erreur">{err}</span>}
    </div>
  );
}
