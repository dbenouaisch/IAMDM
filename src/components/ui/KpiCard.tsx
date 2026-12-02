/** Chiffre clé. Dans un PageHeader (`.hero`), il prend le style du bandeau ; ailleurs, carte claire. */
export function KpiCard({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="flex items-baseline gap-4 rounded-ia border border-ia-bord bg-white px-5 py-4 in-[.hero]:rounded-none in-[.hero]:border-0 in-[.hero]:border-t in-[.hero]:border-white/10 in-[.hero]:bg-transparent in-[.hero]:px-6 in-[.hero]:py-3 sm:in-[.hero]:py-4 sm:in-[.hero]:border-t-0 lg:in-[.hero]:px-10">
      <span className="font-titre text-[34px] font-bold leading-none tabular-nums text-ia-titre in-[.hero]:text-white">{value}</span>
      <span className="flex min-w-0 flex-col">
        <span className="font-semibold text-ia-titre in-[.hero]:text-white">{label}</span>
        {hint && <span className="text-sm text-ia-doux in-[.hero]:text-ia-hero-texte">{hint}</span>}
      </span>
    </div>
  );
}
