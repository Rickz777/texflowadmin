import { calculateLoss, type Batch } from './production';
export type MovementAction = 'entry' | 'weaving' | 'dyeing' | 'warehouse' | 'weigh';
export type ProductionBatch = Batch & { key: string; balance: number; status: string; nfWeight: number; history: { action: string; nf: string; date: string }[] };
export type MovementData = { weight: number; finalWeight?: number | undefined; rolls?: number | undefined; partner?: string | undefined; fabric?: Batch['fabric']; nf: string; date: string };
export type YarnMixItem = { key: string; weight: number };
/** Valida a mistura de fios de uma remessa e devolve o Peso Total Enviado (base da quebra final). */
export function validateYarnMix(batches: ProductionBatch[], items: YarnMixItem[], partner: string, date: string) {
  if (!items.length) throw new Error('Adicione pelo menos um fio.');
  if (!partner.trim()) throw new Error('Informe a tecelagem.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))) throw new Error('Informe uma data válida.');
  if (new Set(items.map(i => i.key)).size !== items.length) throw new Error('Cada lote de fio só pode aparecer uma vez na mistura.');
  let total = 0;
  for (const item of items) {
    const b = batches.find(x => x.key === item.key);
    if (!b || b.stage !== 'Fio') throw new Error('Escolha um lote de fio disponível.');
    if (!Number.isFinite(item.weight) || item.weight <= 0) throw new Error('Informe um peso maior que zero para cada fio.');
    if (item.weight > b.balance) throw new Error(`O lote ${b.id} tem apenas ${b.balance} kg disponíveis.`);
    if (date < b.date.split('/').reverse().join('-')) throw new Error(`A data não pode anteceder a entrada do lote ${b.id}.`);
    total += item.weight;
  }
  return Math.round(total * 1000) / 1000;
}
/** Simulação: debita cada lote de fio e cria um lote de tecelagem com o peso total e as NFs herdadas. */
export function sendYarnMix(batches: ProductionBatch[], items: YarnMixItem[], partner: string, date: string, id: string): ProductionBatch[] {
  const total = validateYarnMix(batches, items, partner, date);
  const sources = items.map(i => batches.find(b => b.key === i.key)!);
  const nf = [...new Set(sources.map(b => b.nf))].join(' + ');
  const woven: ProductionBatch = { key: id, id: `TC-${id.slice(0,8)}`, fabric: 'Mistura de fios', partner: partner.trim(), stage: 'Tecelagem', status: 'Em Produção', input: total, balance: 0, raw: 0, final: 0, nfWeight: 0, rolls: 0, color: 'Não informado', nf, date: date.split('-').reverse().join('/'), history: [{ action: 'weaving', nf, date }] };
  return [woven, ...batches.map(b => { const i = items.find(x => x.key === b.key); return i ? { ...b, balance: Math.round((b.balance - i.weight) * 1000) / 1000 } : b; })];
}
export function batchWeight(b: ProductionBatch) { return b.stage === 'Fio' ? b.balance : b.stage === 'Estoque final' ? b.status === 'Aguardando Pesagem' ? b.nfWeight : b.final : b.stage === 'Tinturaria' ? b.raw : b.input; }
export function activeStock(batches: ProductionBatch[]) { return batches.filter(b => b.stage === 'Estoque final' && b.status === 'Disponível no Estoque').reduce((sum, b) => sum + b.final, 0); }
export function validateMovement(action: MovementAction, b: ProductionBatch | null, data: MovementData) {
  if (!data.nf.trim()) throw new Error('Informe a nota fiscal.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date) || !Number.isFinite(Date.parse(data.date))) throw new Error('Informe uma data válida.');
  if (!Number.isFinite(data.weight) || data.weight <= 0) throw new Error('Informe um peso maior que zero.');
  if (action === 'entry' || action === 'weaving' || action === 'dyeing') { if (!data.partner?.trim()) throw new Error('Informe o parceiro.'); }
  if (action === 'warehouse' && (!Number.isFinite(data.finalWeight) || (data.finalWeight ?? 0) <= 0)) throw new Error('Informe o peso real da balança.');
  if (action === 'entry') return;
  if (!b) throw new Error('Lote não encontrado.');
  const previous = b.date.split('/').reverse().join('-');
  if (data.date < previous) throw new Error('A data não pode anteceder a última movimentação.');
  if (action === 'weaving') { if (b.stage !== 'Fio' || data.weight > b.balance) throw new Error('A quantidade não pode ser maior que o saldo disponível.'); }
  else {
    if (!Number.isInteger(data.rolls) || (data.rolls ?? 0) <= 0) throw new Error('Informe uma quantidade inteira de rolos maior que zero.');
    if (action === 'dyeing' && b.stage !== 'Tecelagem' || action === 'warehouse' && b.stage !== 'Tinturaria' || action === 'weigh' && (b.stage !== 'Estoque final' || b.status !== 'Aguardando Pesagem')) throw new Error('Este lote já mudou de etapa. Atualize a consulta.');
  }
}
export function transitionBatch(b: ProductionBatch, action: MovementAction, data: MovementData): ProductionBatch {
  validateMovement(action, b, data);
  const next = { ...b, nf: data.nf.trim(), date: data.date.split('-').reverse().join('/'), history: [...b.history, { action, nf: data.nf.trim(), date: data.date }] };
  if (action === 'dyeing') return { ...next, stage: 'Tinturaria', status: 'Em Tingimento', raw: b.input, rolls: data.rolls ?? 0, fabric: data.fabric ?? b.fabric, partner: data.partner ?? b.partner };
  if (action === 'warehouse') return { ...next, stage: 'Estoque final', status: 'Disponível no Estoque', nfWeight: data.weight, final: data.finalWeight ?? 0, rolls: data.rolls ?? 0 };
  if (action === 'weigh') { calculateLoss(b.input, b.raw, data.weight); return { ...next, status: 'Disponível no Estoque', final: data.weight, rolls: data.rolls ?? 0 }; }
  throw new Error('Transição inválida.');
}