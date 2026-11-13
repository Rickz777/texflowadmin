import { useState } from 'react';
import { ArrowDownToLine, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { kg } from '@/lib/production';
import { historyGroups, movementLog } from '@/lib/history';
import { Shell, PageHeading, exportCsv } from './shell';
import { useProduction } from './production-provider';

const when = (at: string) => { const d = new Date(at.length > 10 ? at : `${at}T12:00:00`); return at.length > 10 ? d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : d.toLocaleDateString('pt-BR'); };
const tone: Record<string, string> = { entry: 'info', weaving: 'info', dyeing: 'warning', warehouse: 'success', weigh: 'success', edit: 'warning', cut: 'success' };

export function HistoryPage() {
  const { batches } = useProduction();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [limit, setLimit] = useState(30);
  const rows = movementLog(batches).filter(r => (!type || r.action === type || (type === 'warehouse' && r.action === 'weigh')) && `${r.lot} ${r.material} ${r.partner} ${r.ref}`.toLowerCase().includes(search.toLowerCase()));
  const visible = rows.slice(0, limit);
  return <Shell title="Histórico"><PageHeading title="Histórico de movimentações" subtitle="Entradas, envios, ajustes e saídas de cada fio e lote.">
    <Button variant="outline" onClick={() => exportCsv(rows.map(r => ({ Data: when(r.at), Movimento: r.label, Material: r.material, Lote: r.lot, Parceiro: r.partner, Referencia: r.ref, Kg: r.kg ?? '' })), 'texflow-historico.csv')}><ArrowDownToLine/>Exportar</Button></PageHeading>
    <div className="table-tools"><label className="search-field"><Search size={15}/><input aria-label="Buscar no histórico" placeholder="Buscar fio, lote, parceiro ou NF..." value={search} onChange={e => setSearch(e.target.value)}/></label>
      <select aria-label="Filtrar movimento" className="select-field" value={type} onChange={e => setType(e.target.value)}><option value="">Todos os movimentos</option>{Object.entries(historyGroups).map(([k, v]) => <option key={k} value={k}>{v}</option>)}<option value="warehouse">Recebimentos no barracão</option></select></div>
    <ol className="space-y-2">{visible.map(r => <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-card p-3">
      <span className="w-32 shrink-0 text-xs text-muted-foreground">{when(r.at)}</span>
      <span className={`status ${tone[r.action] ?? 'info'}`}>{r.label}</span>
      <div className="min-w-0 flex-1"><strong className="block truncate">{r.material}</strong><span className="text-xs font-mono text-muted-foreground">{r.lot} · {r.partner}</span></div>
      <span className="text-xs text-muted-foreground">{r.action === 'cut' ? `Corte: ${r.ref}` : `NF ${r.ref}`}</span>
      <strong className="w-28 text-right">{r.kg !== undefined ? `${kg(r.kg)} kg` : '—'}</strong></li>)}
      {!visible.length && <li className="py-10 text-center text-sm text-muted-foreground">Nenhuma movimentação encontrada.</li>}</ol>
    {rows.length > limit && <div className="mt-4 text-center"><Button variant="outline" onClick={() => setLimit(l => l + 30)}>Ver mais ({rows.length - limit} restantes)</Button></div>}
  </Shell>;
}
