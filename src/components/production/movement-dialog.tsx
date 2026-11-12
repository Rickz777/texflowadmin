import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, CircleAlert, LoaderCircle, Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { calculateFinalLoss, fabricTypes, kg, percent, type FabricType } from '@/lib/production';
import { type MovementAction, type ProductionBatch } from '@/lib/movements';
import { useProduction } from './production-provider';
export const movementLabels: Record<MovementAction,string> = { entry:'Registrar entrada de fio', weaving:'Enviar para Tecelagem', dyeing:'Registrar Retorno e Enviar para Tinturaria', warehouse:'Enviar para Barracão (Estoque Final)', weigh:'Pesar e Dar Entrada' };
export function MovementDialog({ action, batch, onClose }: { action: MovementAction; batch: ProductionBatch | null; onClose: () => void }) {
  const { save, user } = useProduction();
  const [weight,setWeight] = useState('');
  const [rolls,setRolls] = useState(batch?.rolls ? String(batch.rolls) : '');
  const [partner,setPartner] = useState('');
  const [nf,setNf] = useState(action === 'weaving' ? batch?.nf ?? '' : '');
  const [date,setDate] = useState(new Date().toLocaleDateString('sv-SE'));
  const [fabric,setFabric] = useState<FabricType>(batch?.fabric ?? fabricTypes[0]);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [saved,setSaved] = useState(false);
  const isRolls = ['dyeing','warehouse','weigh'].includes(action);
  const isPartner = ['entry','weaving','dyeing'].includes(action);
  const weightLabel = action === 'entry' ? 'Peso de entrada (kg)' : action === 'weaving' ? 'Quantidade de fio a enviar (kg)' : action === 'dyeing' ? 'Peso total tecido (kg de malha crua)' : action === 'warehouse' ? 'Peso informado na NF de retorno (kg)' : 'Peso real da balança (kg)';
  let loss: ReturnType<typeof calculateFinalLoss> | null = null;
  if (action === 'weigh' && batch && weight.trim()) { try { loss = calculateFinalLoss(batch.input,Number(weight)); } catch { /* Invalid weight is shown by the form. */ } }
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true);
    try { await save(action,batch,{ weight:Number(weight), rolls:isRolls ? Number(rolls) : undefined, partner:isPartner ? partner : undefined, fabric, nf, date }); setSaved(true); } catch(e) { setError(e instanceof Error ? e.message : 'Não foi possível salvar. Tente novamente.'); } finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"><DialogTitle className="pr-6 leading-7">{movementLabels[action]}</DialogTitle><DialogDescription>{batch ? `${batch.id} · ${batch.fabric}` : 'Recebimento de matéria-prima'}{!user && ' · Simulação, sem gravação no Cloud'}</DialogDescription>{saved ? <div className="space-y-5 py-4"><CheckCircle2 className="text-success" size={30}/><p role="status" className="font-semibold">{action === 'weigh' ? 'Lote disponível no estoque.' : action === 'entry' ? 'Entrada registrada.' : 'Lote transferido para a próxima etapa.'}</p><Button onClick={onClose}>Concluir</Button></div> : <form onSubmit={submit} className="space-y-4">
    {action === 'weaving' && batch && <p className="rounded-md bg-success-soft p-3 text-sm text-success">Saldo disponível: <strong>{kg(batch.balance)} kg</strong></p>}
    {action === 'weigh' && batch && <p className="rounded-md bg-info-soft p-3 text-sm text-info">NF da tinturaria: {batch.nf} · {kg(batch.nfWeight)} kg · {batch.rolls} rolos</p>}
    <label className="field">{weightLabel}<Input autoFocus type="number" min="0.001" max={action === 'weaving' ? batch?.balance : 99999999999.999} step="0.001" required value={weight} onChange={e => setWeight(e.target.value)}/></label>
    {isRolls && <label className="field">{action === 'dyeing' ? 'Quantidade de rolos tecidos (volume)' : action === 'warehouse' ? 'Quantidade de rolos (volume final)' : 'Volume conferido (rolos)'}<Input type="number" min="1" step="1" required value={rolls} onChange={e => setRolls(e.target.value)}/></label>}
    {(action === 'entry' || action === 'dyeing') && <label className="field">Tipo de tecido / malha<select className="select-field w-full" value={fabric} onChange={e => { const f = fabricTypes.find(f => f === e.target.value); if(f) setFabric(f); }}>{fabricTypes.map(f => <option key={f}>{f}</option>)}</select></label>}
    {isPartner && <label className="field">{action === 'entry' ? 'Fornecedor' : action === 'weaving' ? 'Nome / parceiro da tecelagem' : 'Nome da tinturaria de destino'}<Input required maxLength={200} value={partner} onChange={e => setPartner(e.target.value)}/></label>}
    {action === 'weaving' ? <p className="rounded-md bg-muted p-3 text-sm">NF da remessa (herdada da entrada do fio): <strong>{batch?.nf}</strong></p> : <label className="field">{action === 'dyeing' ? 'Número da NF de retorno / remessa' : action === 'warehouse' ? 'Número da NF de retorno da tinturaria' : action === 'weigh' ? 'Número da NF de entrada no galpão' : 'Número da NF de entrada'}<Input required maxLength={100} value={nf} onChange={e => setNf(e.target.value)}/></label>}
    <label className="field">{action === 'weaving' ? 'Data de envio' : 'Data da movimentação'}<Input type="date" required min={batch?.date.split('/').reverse().join('-')} value={date} onChange={e => setDate(e.target.value)}/></label>
    {loss && <section aria-label="Conferência de quebra" className="border-t border-border pt-4 text-sm space-y-3"><p className="flex justify-between gap-3">Peso fio inicial (enviado à tecelagem)<strong>{kg(loss.yarnKg)} kg</strong></p><p className="flex justify-between gap-3">Peso final pronto (balança)<strong>{kg(loss.finalKg)} kg</strong></p><div role="status" className={`rounded-md p-3 flex gap-2 ${loss.alert ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success'}`}>{loss.alert ? <CircleAlert className="shrink-0" size={18}/> : <CheckCircle2 className="shrink-0" size={18}/>}<div><strong>Quebra: {kg(loss.lossKg)} kg · {percent(loss.lossPercent)}%</strong><p className="mt-1 text-xs">{loss.alert ? 'Alerta: quebra maior que 4%.' : 'Quebra dentro do limite de 4%.'}</p></div></div>{loss.weightGain && <p className="text-warning">Ganho de peso detectado. Confira umidade e aferição da balança.</p>}</section>}
    {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
    <div className="flex justify-end gap-2 border-t border-border pt-4"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button disabled={busy} type="submit">{busy ? <LoaderCircle className="animate-spin"/> : action === 'weigh' ? <Scale/> : <ArrowRight/>}{busy ? 'Salvando…' : action === 'weigh' ? 'Confirmar entrada' : 'Salvar movimentação'}</Button></div>
  </form>}</DialogContent></Dialog>;
}