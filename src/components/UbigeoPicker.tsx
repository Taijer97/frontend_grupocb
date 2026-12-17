import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../lib/api'
import type { ApiList, Ubigeo } from '../lib/types'
import { Button, Input, useDebounced } from './ui'

export default function UbigeoPicker({ value, onChange }: { value: Ubigeo | null; onChange: (u: Ubigeo | null) => void }) {
  const [text, setText] = useState('')
  const q = useDebounced(text.trim())
  const results = useQuery({
    queryKey: ['ubigeo', q],
    queryFn: () => api<ApiList<Ubigeo>>('/ubigeo', { query: { q } }).then((r) => r.data),
    enabled: q.length >= 2,
  })
  if (value) {
    return (
      <div className="flex items-center gap-2">
        <span className="flex-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm">{value.label}</span>
        <Button variant="secondary" type="button" onClick={() => onChange(null)}>Cambiar</Button>
      </div>
    )
  }
  return (
    <div className="relative">
      <Input placeholder="Escribe el distrito o provincia…" value={text} onChange={(e) => setText(e.target.value)} />
      {q.length >= 2 && results.data && (
        <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto pop-in rounded-lg border border-slate-200 bg-surface shadow-lg">
          {results.data.map((u) => (
            <li key={u.id}>
              <button type="button" className="w-full px-3 py-1.5 text-left text-sm hover:bg-brand-50" onClick={() => onChange(u)}>{u.label}</button>
            </li>
          ))}
          {results.data.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">Sin resultados</li>}
        </ul>
      )}
    </div>
  )
}
