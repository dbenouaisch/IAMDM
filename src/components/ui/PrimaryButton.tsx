import Link from 'next/link';
/** Un seul bouton principal par écran ; sur mobile il se fixe en bas (variante « fixeMobile »). */
export function PrimaryButton({ href, children, fixeMobile = false, ...rest }: { href?: string; children: React.ReactNode; fixeMobile?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const el = href ? <Link href={href} className="btn-principal w-full sm:w-auto">{children}</Link> : <button className="btn-principal w-full sm:w-auto" {...rest}>{children}</button>;
  if (!fixeMobile) return el;
  return (
    <>
      <div className="hidden sm:block">{el}</div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ia-bord bg-white p-3 shadow-ia sm:hidden">{el}</div>
    </>
  );
}
