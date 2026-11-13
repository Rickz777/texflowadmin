import { useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { yarnSuggestions, kg } from '@/lib/production';
import { undoDescription, type EditData, type ProductionBatch } from '@/lib/movements';
import { useProduction } from './production-provider';

const iso = (d: string) => d.split('/').reverse().join('-');
const field = 'mt-1 h-11 w-full rounded-md border border-input bg-background px-3 text-base';

export function BatchEditDialog({ batch, onClose }: { batch: ProductionBatch; onClose: () => void }) {
  const { edit, user, batches: all } = useProduction();
  const s = batch.stage;
  const [partner, setPartner] = useState(batch.partner);
  const [nf, setNf] = useState(batch.nf);
  const [date, setDate] = useState(iso(batch.date));
  const [fabric, setFabric] = useState(batch.fabric);
  const [weight, setWeight] = useState(String(batch.input));
  const [rolls, setRolls] = useState(String(batch.rolls));
  const [finalWeight, setFinal] = useState(String(batch.final));
  const [nfWeight, setNfWeight] = useState(String(batch.nfWeight));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const used = Math.abs(batch.balance - batch.input) > 0.0005;
  async function submit(e: FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    const num = (v: string) => Number(v.replace(',', '.'));
    const v: EditData = { date };
    if (s !== 'Estoque final') v.partner = partner;
    if (s !== 'Tecelagem') v.nf = nf;
    if (s === 'Fio') { v.fabric = fabric; v.weight = num(weight); }
    if (s === 'Tinturaria' || s === 'Estoque final') v.rolls = Number(rolls);
    if (s === 'Estoque final') { v.finalWeight = num(finalWeight); v.nfWeight = num(nfWeight); }
    try { await edit(batch, v); setDone(true); } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar.'); } finally { setBusy(false); }
  }
  const partnerLabel = s === 'Fio' ? 'Fornecedor' : s === 'Tecelagem' ? 'Tecelagem' : 'Tinturaria';
  return <Dialog open onOpenChange={o => { if (!o && !busy) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"><DialogTitle>Corrigir lote {batch.id}</DialogTitle><DialogDescription>{batch.fabric} · {s}{!user && ' · Simulação'}</DialogDescription>
    {done ? <div className="space-y-4 py-4"><CheckCircle2 className="text-success" size={30}/><p role="status" className="font-semibold">Correção salva.</p><Button onClick={onClose}>Concluir</Button></div> :
    <form onSubmit={submit} className="space-y-4">
      {s !== 'Estoque final' && <label className="block text-sm font-medium">{partnerLabel}<input className={field} value={partner} onChange={e => setPartner(e.target.value)} maxLength={200}/></label>}
      {s === 'Tecelagem' ? <p className="text-sm text-muted-foreground">NF herdada do fio: <strong>{batch.nf}</strong> · Peso enviado: <strong>{kg(batch.input)} kg</strong> (para mudar, desfaça a remessa)</p> :
        <label className="block text-sm font-medium">Nota fiscal<input className={field} inputMode="numeric" value={nf} onChange={e => setNf(e.target.value)} maxLength={100}/></label>}
      {s === 'Fio' && <><label className="block text-sm font-medium">Tipo de fio<input className={field} list="edit-yarn-suggestions" autoComplete="off" minLength={2} maxLength={80} required value={fabric} disabled={used} onChange={e => setFabric(e.target.value)}/><datalist id="edit-yarn-suggestions">{yarnSuggestions(all).map(t => <option key={t} value={t}/>)}</datalist></label>
        <label className="block text-sm font-medium">Peso de entrada (kg)<input className={field} inputMode="decimal" value={weight} disabled={used} onChange={e => setWeight(e.target.value)}/></label>
        {used && <p className="text-xs text-muted-foreground">Parte deste fio já foi enviada à tecelagem, por isso peso e tipo estão travados.</p>}</>}
      {(s === 'Tinturaria' || s === 'Estoque final') && <label className="block text-sm font-medium">Quantidade de rolos<input className={field} inputMode="numeric" value={rolls} onChange={e => setRolls(e.target.value)}/></label>}
      {s === 'Estoque final' && <><label className="block text-sm font-medium">Peso real na balança (kg)<input className={field} inputMode="decimal" value={finalWeight} onChange={e => setFinal(e.target.value)}/></label>
        <label className="block text-sm font-medium">Peso da NF (kg)<input className={field} inputMode="decimal" value={nfWeight} onChange={e => setNfWeight(e.target.value)}/></label></>}
      <label className="block text-sm font-medium">Data<input type="date" className={field} value={date} onChange={e => setDate(e.target.value)}/></label>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <div className="flex gap-2"><Button type="submit" size="lg" className="h-12 flex-1" disabled={busy}>{busy ? 'Salvando…' : 'Salvar correção'}</Button><Button type="button" variant="outline" size="lg" className="h-12" onClick={onClose} disabled={busy}>Cancelar</Button></div>
    </form>}
  </DialogContent></Dialog>;
}

export function BatchUndoDialog({ batch, onClose }: { batch: ProductionBatch; onClose: () => void }) {
  const { undo, batches } = useProduction();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  let info = ''; let blocked = '';
  try { info = undoDescription(batches, batch); } catch (e) { blocked = e instanceof Error ? e.message : 'Não permitido.'; }
  const title = batch.stage === 'Fio' ? 'Excluir lote de fio?' : batch.stage === 'Tecelagem' ? 'Cancelar remessa para tecelagem?' : 'Desfazer última etapa?';
  async function confirm() { setBusy(true); setError(''); try { await undo(batch); onClose(); } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível desfazer.'); setBusy(false); } }
  return <AlertDialog open onOpenChange={o => { if (!o && !busy) onClose(); }}><AlertDialogContent><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{batch.id} · {batch.fabric} · NF {batch.nf}</AlertDialogDescription>
    <p className={`text-sm ${blocked ? 'font-medium text-destructive' : ''}`} role={blocked ? 'alert' : undefined}>{blocked || info}</p>
    {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
    <AlertDialogFooter><AlertDialogCancel disabled={busy}>Voltar</AlertDialogCancel>{!blocked && <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={busy} onClick={e => { e.preventDefault(); void confirm(); }}>{busy ? 'Aguarde…' : batch.stage === 'Fio' ? 'Excluir' : 'Desfazer'}</AlertDialogAction>}</AlertDialogFooter>
  </AlertDialogContent></AlertDialog>;
}
