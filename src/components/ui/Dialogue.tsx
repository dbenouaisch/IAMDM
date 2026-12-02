'use client';
import { useEffect, useRef } from 'react';

/** Fenêtre de refus (règle 51 bis) : la raison, les points à corriger, et « J'ai compris, je ferme ». */
export function Dialogue({ titre, raison, points, onFermer }: { titre: string; raison: string; points?: string[]; onFermer: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onFermer} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }} aria-labelledby="dlg-titre"
      className="m-auto w-[min(520px,calc(100%-32px))] rounded-hero border-0 p-0 shadow-ia backdrop:bg-ia-titre/40">
      <div className="flex flex-col gap-4 border-t-4 border-ia-orange p-6">
        <h2 id="dlg-titre" className="m-0 text-[22px] font-bold">{titre}</h2>
        <p className="m-0 text-ia-titre">{raison}</p>
        {!!points?.length && <ul className="m-0 flex list-disc flex-col gap-1 pl-5">{points.map((p) => <li key={p}>{p}</li>)}</ul>}
        <button type="button" className="btn-principal self-start" autoFocus onClick={() => ref.current?.close()}>J’ai compris, je ferme</button>
      </div>
    </dialog>
  );
}
