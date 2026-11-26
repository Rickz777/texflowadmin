import { useState } from 'react';
import { Shell, PageHeading, exportCsv } from './shell';
import { BatchTable } from './batch-table';
import { Button } from '@/components/ui/button';
import { ArrowDownToLine, Boxes, Layers3, Plus, Scale } from 'lucide-react';
import { kg, type Batch } from '@/lib/production';
import { activeStock, batchWeight } from '@/lib/movements';
import { useProduction } from './production-provider';
import { MovementDialog } from './movement-dialog';
import { RollStock } from './roll-stock';
import { stockLeft } from '@/lib/movements';
export function StagePage({ stage, title, subtitle }: { stage: Batch['stage']; title: string; subtitle: string }) {
  const { batches: all, canMove, user } = useProduction();
  const [entry,setEntry] = useState(false);
  const [status,setStatus] = useState('');
  const batches = all.filter(b => b.stage === stage);
  const available = batches.filter(b => b.status === 'Disponível no Estoque');
  const weight = stage === 'Estoque final' ? activeStock(batches) : batches.reduce((s,b) => s+batchWeight(b),0);
  const statuses = stage === 'Tecelagem' ? ['Em Produção','Pronto para Envio'] : stage === 'Estoque final' ? ['Aguardando Pesagem','Disponível no Estoque'] : [];
  return <Shell title={title}><PageHeading title={title} subtitle={subtitle}><Button variant="outline" onClick={() => exportCsv(batches.map(b => ({Lote:b.id,Malha:b.fabric,Parceiro:b.partner,NF:b.nf,Status:b.status,Peso:batchWeight(b),Rolos:b.rolls})),`trama-${stage}.csv`)}><ArrowDownToLine/>Exportar estoque</Button>{stage === 'Tecelagem' && canMove && <Button size="lg" className="h-11 font-semibold shadow-sm" onClick={() => setEntry(true)}><Plus/>Entrada de fio na tecelagem</Button>}</PageHeading>
    {!user && <p className="mb-5 text-xs text-muted-foreground">Simulação interativa · alterações apenas nesta sessão. Entre para gravar no Cloud.</p>}
    <div className="metric-grid mb-8"><div className="metric"><div className="metric-top">{stage === 'Estoque final' ? 'Saldo ativo do galpão' : 'Saldo nesta etapa'}<Scale size={17}/></div><div className="metric-value">{kg(weight)}<small>kg</small></div><div className="metric-footer">{stage === 'Estoque final' ? 'Somente lotes pesados e conferidos' : 'Peso dos lotes nesta etapa'}</div></div><div className="metric"><div className="metric-top">Lotes rastreados<Boxes size={17}/></div><div className="metric-value">{batches.length}<small>lotes</small></div><div className="metric-footer">Com nota fiscal vinculada</div></div>{stage !== 'Fio' && <div className="metric"><div className="metric-top">Volume<Layers3 size={17}/></div><div className="metric-value">{stage === 'Estoque final' ? available.reduce((s,b) => s+stockLeft(b).rolls,0) : batches.reduce((s,b) => s+b.rolls,0)}<small>rolos</small></div><div className="metric-footer">{stage === 'Estoque final' ? `${batches.filter(b => b.status === 'Aguardando Pesagem').length} lotes aguardando pesagem` : 'Volume previsto ou recebido'}</div></div>}</div>
    {stage === 'Estoque final' && <><div className="section-heading"><h2>Rolos disponíveis</h2></div><div className="mb-8"><RollStock batches={batches}/></div></>}
    <div className="section-heading"><h2>{stage === 'Fio' ? 'Lotes de matéria-prima' : 'Lotes em acompanhamento'}</h2></div>
    {!!statuses.length && <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Status dos lotes">{['',...statuses].map(s => <Button key={s} variant={status===s ? 'default' : 'outline'} size="sm" onClick={() => setStatus(s)}>{s || 'Todos'}{s && ` (${batches.filter(b => b.status===s).length})`}</Button>)}</div>}
    <BatchTable batches={batches.filter(b => !status || b.status===status)}/>{entry && <MovementDialog action="entry" batch={null} onClose={() => setEntry(false)}/>}</Shell>;
}