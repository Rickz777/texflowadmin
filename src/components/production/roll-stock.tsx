import { useState } from 'react';
import { Scissors } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { kg } from '@/lib/production';
import { dispatchSplit, stockLeft, type ProductionBatch } from '@/lib/movements';
import { useProduction } from './production-provider';

const today = () => new Date().toISOString().slice(0, 10);

export function RollStock({ batches }: { batches: ProductionBatch[] }) {
  const { canMove } = useProduction();
  const [target, setTarget] = useState<ProductionBatch[] | null>(null);
  const rows = batches.filter(b => b.status === 'Disponível no Estoque' && (stockLeft(b).rolls > 0 || stockLeft(b).ribRolls > 0));
  const groups = new Map<string, ProductionBatch[]>();
  for (const b of rows) { const k = b.fabric.trim().toLowerCase(); groups.set(k, [...(groups.get(k) ?? []), b]); }
  return <>
    <div className="roll-grid">{[...groups.values()].map(list => { const left = list.map(stockLeft); const rolls = left.reduce((t,x) => t+x.rolls,0); const total = left.reduce((t,x) => t+x.kg,0); const rr = left.reduce((t,x) => t+x.ribRolls,0); const rk = left.reduce((t,x) => t+x.ribKg,0); return <article key={list[0]!.key} className="batch-card">
      <h3 className="text-lg font-bold leading-tight">{list[0]!.fabric}</h3>
      <div className="mt-1 flex flex-wrap gap-1.5 text-xs text-muted-foreground"><span className="chip">{list.length} {list.length === 1 ? 'nota' : 'notas'} no galpão</span>{list.map(b => <span key={b.key} className="chip">NF {b.nf}</span>)}</div>
      <div className="mt-3 text-2xl font-bold">{rolls}<small className="ml-1 text-sm font-medium text-muted-foreground">rolos</small> · {kg(total)}<small className="ml-1 text-sm font-medium text-muted-foreground">kg</small></div>
      <p className="text-xs text-muted-foreground">Média {kg(rolls ? total / rolls : 0)} kg/rolo</p>
      {rr > 0 && <><div className="mt-2 text-lg font-bold">{rr}<small className="ml-1 text-sm font-medium text-muted-foreground">ribanas</small> · {kg(rk)}<small className="ml-1 text-sm font-medium text-muted-foreground">kg</small></div><p className="text-xs text-muted-foreground">Média {kg(rk / rr)} kg/ribana</p></>}
      {canMove && <Button size="lg" className="mt-3 h-12 w-full text-base font-semibold" onClick={() => setTarget(list)}><Scissors/>Dar baixa p/ corte</Button>}
    </article>; })}
    {!rows.length && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum rolo disponível no estoque.</p>}</div>
    {target && <DispatchDialog options={target} onClose={() => setTarget(null)}/>}
  </>;
}

function DispatchDialog({ options, onClose }: { options: ProductionBatch[]; onClose: () => void }) {
  const { dispatch } = useProduction();
  const [key, setKey] = useState(options.length === 1 ? options[0]!.key : '');
  const batch = options.find(b => b.key === key);
  const [rolls, setRolls] = useState('');
  const [ribRolls, setRibRolls] = useState('');
  const [cut, setCut] = useState('');
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const n = Number(rolls);
  const s = batch ? stockLeft(batch) : { rolls: 0, kg: 0, average: 0, ribRolls: 0, ribKg: 0, ribAverage: 0 };
  const rn = Number(ribRolls) || 0;
  let preview = ''; try { if ((rolls || ribRolls) && batch) { const a = dispatchSplit(batch, Number(rolls) || 0, rn); preview = s.ribRolls > 0 ? `${kg(a.total)} kg (malha ${kg(a.malha)} + ribana ${kg(a.rib)})` : `${kg(a.total)} kg`; } } catch (e) { preview = (e as Error).message; }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { if (!batch) throw new Error('Escolha a nota fiscal.'); await dispatch(batch, Number(rolls) || 0, cut, date, rn); onClose(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={o => { if (!o) onClose(); }}><DialogContent>
    <DialogTitle>Dar baixa para corte</DialogTitle>
    <DialogDescription>{options[0]!.fabric}{batch ? ` · NF ${batch.nf}: ${s.rolls} rolos · ${kg(s.kg)} kg (média ${kg(s.average)} kg/rolo)${s.ribRolls ? ` · ${s.ribRolls} ribanas · ${kg(s.ribKg)} kg (média ${kg(s.ribAverage)} kg/ribana)` : ''}` : ''}</DialogDescription>
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5"><Label htmlFor="cut-nf">Nota fiscal</Label><select id="cut-nf" required value={key} onChange={e => { setKey(e.target.value); setRolls(''); setRibRolls(''); }} className="h-12 w-full rounded-md border border-input bg-background px-3 text-base"><option value="">Escolha a NF…</option>{options.map(b => { const x = stockLeft(b); return <option key={b.key} value={b.key}>NF {b.nf} — {x.rolls} rolos · {kg(x.kg)} kg (média {kg(x.average)} kg/rolo){x.ribRolls ? ` · ${x.ribRolls} ribanas` : ''} · {b.date}</option>; })}</select></div>
      <div className="space-y-1.5"><Label htmlFor="cut-rolls">{s.ribRolls > 0 ? 'Rolos de malha' : 'Quantidade de rolos'}</Label><Input id="cut-rolls" type="number" inputMode="numeric" min={s.ribRolls > 0 ? 0 : 1} max={s.rolls} step={1} required={s.ribRolls === 0} value={rolls} onChange={e => setRolls(e.target.value)} className="h-12 text-lg"/></div>
      {s.ribRolls > 0 && <div className="space-y-1.5"><Label htmlFor="cut-rib">Rolos de ribana</Label><Input id="cut-rib" type="number" inputMode="numeric" min={0} max={s.ribRolls} step={1} value={ribRolls} onChange={e => setRibRolls(e.target.value)} className="h-12 text-lg"/></div>}
      <div className="space-y-1.5"><Label htmlFor="cut-dest">Corte de destino</Label><Input id="cut-dest" required maxLength={200} placeholder="Ex.: Corte 15 / Oficina Maria" value={cut} onChange={e => setCut(e.target.value)} className="h-12"/></div>
      <div className="space-y-1.5"><Label htmlFor="cut-date">Data</Label><Input id="cut-date" type="date" required value={date} onChange={e => setDate(e.target.value)} className="h-12"/></div>
      <div className="rounded-md border border-border bg-muted p-3 text-sm">Peso a abater: <strong>{preview || '—'}</strong></div>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="h-12 w-full text-base font-semibold" disabled={busy}><Scissors/>Confirmar baixa</Button>
    </form>
  </DialogContent></Dialog>;
}
