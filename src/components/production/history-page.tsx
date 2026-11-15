import { useState } from 'react';
import { ArrowDownToLine, Search, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { kg } from '@/lib/production';
import { historyGroups, movementLog, type HistoryRow } from '@/lib/history';
import { Shell, PageHeading, exportCsv } from './shell';
import { useProduction } from './production-provider';

const when = (at: string) => { const d = new Date(at.length > 10 ? at : `${at}T12:00:00`); return at.length > 10 ? d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : d.toLocaleDateString('pt-BR'); };
const tone: Record<string, string> = { entry: 'info', weaving: 'info', dyeing: 'warning', warehouse: 'success', weigh: 'success', edit: 'warning', cut: 'success', cut_undo: 'warning' };

export function HistoryPage() {
  const { batches, canMove, user, reverseCut } = useProduction();
  const [target, setTarget] = useState<HistoryRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function confirm() { if (!target?.movementId) return; setBusy(true); setError(''); try { await reverseCut(target.movementId); setTarget(null); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [limit, setLimit] = useState(30);
  const rows = movementLog(batches).filter(r => (!type || r.action === type || (type === 'warehouse' && r.action === 'weigh')) && `${r.lot} ${r.material} ${r.partner} ${r.ref}`.toLowerCase().includes(search.toLowerCase()));
  const visible = rows.slice(0, limit);
  return <Shell title="Histórico"><PageHeading title="Histórico de movimentações" subtitle="Entradas, envios, ajustes e saídas de cada fio e lote.">
    <Button variant="outline" onClick={() => exportCsv(rows.map(r => ({ Data: when(r.at), Movimento: r.label, Material: r.material, Lote: r.lot, Parceiro: r.partner, Referencia: r.ref, Rolos: r.rolls ?? '', Ribanas: r.ribRolls ?? '', Kg: r.kg ?? '' })), 'texflow-historico.csv')}><ArrowDownToLine/>Exportar</Button></PageHeading>
    <div className="table-tools"><label className="search-field"><Search size={15}/><input aria-label="Buscar no histórico" placeholder="Buscar fio, lote, parceiro ou NF..." value={search} onChange={e => setSearch(e.target.value)}/></label>
      <select aria-label="Filtrar movimento" className="select-field" value={type} onChange={e => setType(e.target.value)}><option value="">Todos os movimentos</option>{Object.entries(historyGroups).map(([k, v]) => <option key={k} value={k}>{v}</option>)}<option value="warehouse">Recebimentos no barracão</option></select></div>
    <ol className="space-y-2">{visible.map(r => <li key={r.id} className="rounded-lg border border-border bg-card p-3 sm:flex sm:items-center sm:gap-4">
      <div className="mb-2 flex items-center justify-between gap-2 sm:mb-0 sm:w-56 sm:shrink-0 sm:flex-col sm:items-start"><span className="text-xs text-muted-foreground">{when(r.at)}</span><span className={`status ${tone[r.action] ?? 'info'}`}>{r.label}</span></div>
      <div className="min-w-0 flex-1"><strong className="block break-words">{r.material}</strong><span className="block break-words text-xs font-mono text-muted-foreground">{r.lot} · {r.partner}</span>
        <span className="mt-1 block break-words text-xs text-muted-foreground">{r.action === 'cut' ? `Corte: ${r.ref} · NF ${r.nf}${r.rolls ? ` · ${r.rolls} rolos` : ''}${r.ribRolls ? ` · ${r.ribRolls} ribanas` : ''}` : `NF ${r.ref}`}</span></div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2 sm:mt-0 sm:shrink-0 sm:border-0 sm:pt-0"><strong className="text-base sm:w-28 sm:text-right">{r.kg !== undefined ? `${kg(r.kg)} kg` : '—'}</strong>
      {r.action === 'cut' && (r.reversed ? <span className="status warning">Estornada</span> : canMove && user && r.movementId && <Button className="h-10 sm:h-8" size="sm" variant="outline" onClick={() => { setError(''); setTarget(r); }}><Undo2/>Estornar</Button>)}</div></li>)}
      {!visible.length && <li className="py-10 text-center text-sm text-muted-foreground">Nenhuma movimentação encontrada.</li>}</ol>
    {rows.length > limit && <div className="mt-4 text-center"><Button variant="outline" onClick={() => setLimit(l => l + 30)}>Ver mais ({rows.length - limit} restantes)</Button></div>}
    {target && <Dialog open onOpenChange={o => { if (!o) setTarget(null); }}><DialogContent>
      <DialogTitle>Estornar saída para corte?</DialogTitle>
      <DialogDescription>{target.material} · lote {target.lot} · corte {target.ref}. Os rolos e <strong>{kg(target.kg ?? 0)} kg</strong> voltam ao saldo da NF no estoque. Use só se a baixa foi feita errada.</DialogDescription>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setTarget(null)}>Cancelar</Button><Button variant="destructive" disabled={busy} onClick={confirm}><Undo2/>Estornar para o estoque</Button></div>
    </DialogContent></Dialog>}
  </Shell>;
}
