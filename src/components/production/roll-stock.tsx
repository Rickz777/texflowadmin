import { useState } from 'react';
import { Scissors } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { kg } from '@/lib/production';
import { dispatchWeight, stockLeft, type ProductionBatch } from '@/lib/movements';
import { useProduction } from './production-provider';

const today = () => new Date().toISOString().slice(0, 10);

export function RollStock({ batches }: { batches: ProductionBatch[] }) {
  const { canMove } = useProduction();
  const [target, setTarget] = useState<ProductionBatch | null>(null);
  const rows = batches.filter(b => b.status === 'Disponível no Estoque' && stockLeft(b).rolls > 0);
  return <>
    <div className="roll-grid">{rows.map(b => { const s = stockLeft(b); return <article key={b.key} className="batch-card">
      <h3 className="text-lg font-bold leading-tight">{b.fabric}{b.color && b.color !== 'Não informado' && <span className="text-muted-foreground"> — {b.color}</span>}</h3>
      <div className="mt-1 flex flex-wrap gap-1.5 text-xs text-muted-foreground"><span className="chip">{b.id}</span><span className="chip">NF {b.nf}</span><span className="chip">{b.date}</span></div>
      <div className="mt-3 text-2xl font-bold">{s.rolls}<small className="ml-1 text-sm font-medium text-muted-foreground">rolos</small> · {kg(s.kg)}<small className="ml-1 text-sm font-medium text-muted-foreground">kg</small></div>
      <p className="text-xs text-muted-foreground">Média {kg(s.average)} kg/rolo{(b.dispatchedRolls ?? 0) > 0 && ` · ${b.dispatchedRolls} rolos já baixados`}</p>
      {canMove && <Button size="lg" className="mt-3 h-12 w-full text-base font-semibold" onClick={() => setTarget(b)}><Scissors/>Dar baixa p/ corte</Button>}
    </article>; })}
    {!rows.length && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum rolo disponível no estoque.</p>}</div>
    {target && <DispatchDialog batch={target} onClose={() => setTarget(null)}/>}
  </>;
}

function DispatchDialog({ batch, onClose }: { batch: ProductionBatch; onClose: () => void }) {
  const { dispatch } = useProduction();
  const s = stockLeft(batch);
  const [rolls, setRolls] = useState('');
  const [cut, setCut] = useState('');
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const n = Number(rolls);
  let preview = ''; try { if (rolls) preview = `${kg(dispatchWeight(batch, n))} kg`; } catch (e) { preview = (e as Error).message; }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { await dispatch(batch, n, cut, date); onClose(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={o => { if (!o) onClose(); }}><DialogContent>
    <DialogTitle>Dar baixa para corte</DialogTitle>
    <DialogDescription>{batch.fabric}{batch.color !== 'Não informado' ? ` — ${batch.color}` : ''} · {s.rolls} rolos · {kg(s.kg)} kg (média {kg(s.average)} kg/rolo)</DialogDescription>
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5"><Label htmlFor="cut-rolls">Quantidade de rolos</Label><Input id="cut-rolls" type="number" inputMode="numeric" min={1} max={s.rolls} step={1} required value={rolls} onChange={e => setRolls(e.target.value)} className="h-12 text-lg"/></div>
      <div className="space-y-1.5"><Label htmlFor="cut-dest">Corte de destino</Label><Input id="cut-dest" required maxLength={200} placeholder="Ex.: Corte 15 / Oficina Maria" value={cut} onChange={e => setCut(e.target.value)} className="h-12"/></div>
      <div className="space-y-1.5"><Label htmlFor="cut-date">Data</Label><Input id="cut-date" type="date" required value={date} onChange={e => setDate(e.target.value)} className="h-12"/></div>
      <div className="rounded-md border border-border bg-muted p-3 text-sm">Peso a abater: <strong>{preview || '—'}</strong></div>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="h-12 w-full text-base font-semibold" disabled={busy}><Scissors/>Confirmar baixa</Button>
    </form>
  </DialogContent></Dialog>;
}
