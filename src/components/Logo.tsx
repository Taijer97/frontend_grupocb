/** Marca del sistema: isotipo de Grupo CB y, si no es compacta, el nombre (los comprobantes usan el logo de la cooperativa). */
export const APP_NAME = 'Grupo CB'

export default function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <img src="/grupocb-isotipo.png" alt="Grupo CB" className="h-8 w-auto shrink-0 dark:rounded-md dark:bg-white dark:p-0.5" />
      {!compact && (
        <span className="leading-none">
          <span className="block text-[17px] font-extrabold tracking-tight italic">
            <span className="text-[#0f2a5c] dark:text-white">GRUPO</span><span className="text-[#1a56c4] dark:text-sky-400">CB</span>
          </span>
          <span className="mt-0.5 block text-[8.5px] font-semibold tracking-[0.2em] text-slate-500">GRUPO EMPRESARIAL</span>
        </span>
      )}
    </span>
  )
}
