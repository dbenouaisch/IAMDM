import { INFO } from '@/lib/regles';
export type Champ = { l: string; v: string | null | undefined };
/** Liste de champs ; une valeur manquante s'affiche « Information à compléter ». */
export function Champs({ champs }: { champs: Champ[] }) {
  return (
    <dl className="m-0">
      {champs.map((c) => (
        <div key={c.l} className="ligne-champ">
          <dt>{c.l}</dt>
          <dd className={c.v ? '' : 'manque'}>{c.v || INFO}</dd>
        </div>
      ))}
    </dl>
  );
}
