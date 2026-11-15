import { Link } from '@tanstack/react-router';
import { ArrowDownToLine, ArrowRight, ArrowUpRight, Boxes, CalendarDays, CircleAlert, Factory, Layers3, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Shell, PageHeading, exportCsv } from './shell';
import { BatchTable } from './batch-table';
import { kg, percent, calculateFinalLoss } from '@/lib/production';
import { movementLog } from '@/lib/history';
import { monthlyProduction } from '@/lib/dashboard-stats';
import { useProduction } from './production-provider';
import { batchWeight } from '@/lib/movements';
export function Dashboard() {
  const { batches: demoBatches, user, lossLimit } = useProduction();
  const yarn = demoBatches.filter(b => b.stage === 'Fio');
  const inProduction = demoBatches.filter(b => b.stage === 'Tecelagem' || b.stage === 'Tinturaria');
  const finished = demoBatches.filter(b => b.stage === 'Estoque final' && b.status === 'Disponível no Estoque');
  const finalKg = finished.reduce((s, b) => s + b.final, 0);
  const initialKg = finished.reduce((s, b) => s + b.input, 0);
  const rolls = finished.reduce((s, b) => s + b.rolls, 0);
  const monthly = monthlyProduction(movementLog(demoBatches));
  const peak = Math.max(0, ...monthly.flatMap(m => [m.yarn, m.finished]));
  const hasData = peak > 0;
  const chartMax = hasData ? Math.ceil(peak / 1000) * 1000 : 6000;
  const alerts = [
    ...finished.filter(b => b.input > 0 && calculateFinalLoss(b.input, b.final, lossLimit).alert).map(b => ({ key: `l-${b.key}`, kind: 'loss' as const, to: '/rolos' as const, title: 'Quebra acima do limite', text: `${b.fabric} · ${b.id} · NF ${b.nf || '—'}: ${percent(calculateFinalLoss(b.input, b.final, lossLimit).lossPercent)}% (limite ${percent(lossLimit)}%)` })),
    ...inProduction.map(b => ({ key: `p-${b.key}`, kind: 'wait' as const, to: (b.stage === 'Tecelagem' ? '/tecelagem' : '/tinturaria') as '/tecelagem' | '/tinturaria', title: `Aguardando retorno · ${b.stage}`, text: `${b.fabric} · ${b.id} · ${b.partner || '—'} · ${kg(batchWeight(b))} kg desde ${b.date}` })),
  ];
  return <Shell title="Visão geral"><PageHeading title="Visão geral" subtitle="Do fio ao rolo. Toda a sua produção, em um só lugar."><Button variant="outline" onClick={() => exportCsv(demoBatches.map(b => ({ Lote: b.id, Malha: b.fabric, Etapa: b.stage, NF: b.nf, PesoInicial: b.input, PesoFinal: b.stage === 'Estoque final' && b.status === 'Disponível no Estoque' ? b.final : '' })), 'producao-trama.csv')}><ArrowDownToLine/>Exportar relatório</Button><Button asChild><Link to="/fios"><ArrowUpRight/>Registrar entrada</Link></Button></PageHeading>
    <div className="flex items-center justify-between mb-5"><span className="text-xs font-semibold">Resumo da operação</span><span className="demo-note"><CalendarDays size={13}/> {user ? 'Estoque atualizado' : 'Novembro de 2026 · Dados de exemplo'}</span></div>
    <div className="metric-grid">{[
      { title: 'Fio disponível', value: kg(yarn.reduce((s,b) => s+b.balance,0)), unit: 'kg', icon: Boxes, detail: `${yarn.length} lotes disponíveis para remessa`, tone: 'success' },
      { title: 'Em produção', value: kg(inProduction.reduce((s,b) => s+batchWeight(b),0)), unit: 'kg', icon: Factory, detail: `${inProduction.length} lotes entre tecelagem e tinturaria`, tone: 'info' },
      { title: 'Estoque de rolos', value: kg(finalKg), unit: 'kg', icon: Layers3, detail: `${rolls} rolos prontos para expedição`, tone: 'success' },
      { title: 'Quebra média', value: percent(initialKg ? (initialKg - finalKg) / initialKg * 100 : 0), unit: '%', icon: TrendingUp, detail: `Fio enviado − peso no barracão · limite ${percent(lossLimit)}%`, tone: 'warning' },
    ].map(m => <div className="metric" key={m.title}><div className="metric-top">{m.title}<span className={`metric-icon ${m.tone === 'info' ? 'bg-info-soft text-info' : m.tone === 'warning' ? 'bg-warning-soft text-warning' : ''}`}><m.icon size={17}/></span></div><div className="metric-value">{m.value}<small>{m.unit}</small></div><div className="metric-footer"><span className="text-success"><ArrowUpRight size={12}/></span>{m.detail}</div></div>)}</div>
    <div className="section-heading"><div><h2>Fluxo produtivo</h2><p>Acompanhe os lotes em cada etapa da cadeia.</p></div><span className="demo-note"><span className="h-1.5 w-1.5 rounded-full bg-success"/>{demoBatches.length} lotes rastreados</span></div>
    <div className="process-grid">{(['Fio','Tecelagem','Tinturaria','Estoque final'] as const).map((stage,i) => { const rows=demoBatches.filter(b=>b.stage===stage && (stage!=='Estoque final' || b.status==='Disponível no Estoque')); return { title:['Estoque de fio','Tecelagem','Tinturaria','Estoque de rolos'][i], value:kg(rows.reduce((s,b)=>s+batchWeight(b),0)),unit:'kg',detail:`${rows.length} lotes`,to:(['/fios','/tecelagem','/tinturaria','/rolos'] as const)[i] ?? '/fios' }; }).map((s, i) => <Link key={s.title} to={s.to} className="process-step"><div className="process-step-top"><span className="process-number">0{i + 1}</span>{s.title}</div><div className="process-amount">{s.value} <small>{s.unit}</small></div><p className="process-detail">{s.detail}</p>{i < 3 && <ArrowRight className="process-arrow" size={20}/>}</Link>)}</div>
    <div className="overview-grid"><section className="data-panel"><div className="panel-heading"><span>Produção nos últimos meses</span><div className="legend"><span><i/>Fio enviado</span><span><i className="secondary"/>Malha acabada</span></div></div><div className="chart" role="img" aria-label={`Fio enviado e malha acabada nos últimos 6 meses`}><div className="chart-axis">{[1, 2/3, 1/3, 0].map(f => <span key={f}>{kg(Math.round(chartMax * f))} kg</span>)}</div><div className="chart-columns">{monthly.map(m => <div className="chart-column" key={`${m.year}-${m.month}`}><div className="chart-bars"><span className="chart-bar" style={{ height: `${m.yarn / chartMax * 100}%` }} title={`Fio enviado: ${kg(m.yarn)} kg`}/><span className="chart-bar secondary" style={{ height: `${m.finished / chartMax * 100}%` }} title={`Malha acabada: ${kg(m.finished)} kg`}/></div><span>{m.label}</span></div>)}</div></div>{!hasData && <p className="demo-note mt-3">Ainda sem envios ou recebimentos nos últimos 6 meses.</p>}</section><section className="data-panel"><div className="panel-heading">Pontos de atenção<span className={`status ${alerts.length ? 'warning' : ''}`}>{alerts.length} {alerts.length === 1 ? 'alerta' : 'alertas'}</span></div>{alerts.length === 0 && <p className="process-detail py-4">Nenhuma quebra acima de {percent(lossLimit)}% e nenhum lote fora da empresa.</p>}{alerts.slice(0, 4).map(a => <div className="alert-item" key={a.key}>{a.kind === 'loss' ? <CircleAlert size={18} className="text-warning shrink-0"/> : <Factory size={18} className="text-info shrink-0"/>}<div><strong>{a.title}</strong><p>{a.text}</p></div><Button variant="ghost" size="icon" asChild title="Ver lote"><Link to={a.to}><ArrowUpRight/></Link></Button></div>)}</section></div>
    <div className="section-heading"><div><h2>Movimentações recentes</h2><p>Rastreabilidade e notas fiscais dos seus lotes.</p></div><Button variant="ghost" size="sm" asChild><Link to="/rolos">Ver estoque final<ArrowRight/></Link></Button></div><BatchTable batches={demoBatches} compact/>
  </Shell>;
}