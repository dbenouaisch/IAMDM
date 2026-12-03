import { Chiffre } from './PageHeader';

/** Chiffre clé. Dans un PageHeader (`.hero`), on passe par `Chiffre` ; ailleurs, carte claire. */
export function KpiCard({ label, value, hint, clair }: { label: string; value: React.ReactNode; hint?: string; clair?: boolean }) {
  if (!clair) return <Chiffre valeur={value} libelle={label} precision={hint} />;
  return (
    <div className="flex items-baseline gap-4 rounded-ia border border-ia-bord bg-white px-5 py-4">
      <span className="font-titre text-[34px] font-bold leading-none tabular-nums text-ia-titre">{value}</span>
      <span className="flex min-w-0 flex-col">
        <span className="font-semibold text-ia-titre">{label}</span>
        {hint && <span className="text-sm text-ia-doux">{hint}</span>}
      </span>
    </div>
  );
}
