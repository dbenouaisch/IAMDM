export function KpiCard({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-ia bg-ia-gris p-5">
      <span className="text-[15px] text-ia-doux">{label}</span>
      <span className="font-titre text-[34px] font-bold leading-tight text-ia-titre tabular-nums">{value}</span>
      {hint && <span className="text-sm text-ia-doux">{hint}</span>}
    </div>
  );
}
