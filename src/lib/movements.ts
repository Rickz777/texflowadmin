import { lotCode } from './production';
import { calculateLoss, type Batch } from './production';
export type MovementAction = 'entry' | 'weaving' | 'dyeing' | 'warehouse' | 'weigh';
export type ProductionBatch = Batch & { key: string; balance: number; status: string; nfWeight: number; history: { id?: string; reverses?: string | undefined; action: string; nf: string; date: string; at?: string; kg?: number | undefined; rolls?: number | undefined; ribRolls?: number | undefined }[]; previous?: ProductionBatch; mix?: YarnMixItem[]; dispatchedRolls?: number; dispatchedKg?: number; ribRolls?: number; ribKg?: number; ribDispatchedRolls?: number; ribDispatchedKg?: number };
export type MovementData = { weight: number; finalWeight?: number | undefined; rolls?: number | undefined; partner?: string | undefined; fabric?: Batch['fabric']; nf: string; date: string; ribRolls?: number | undefined; ribKg?: number | undefined };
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
export function sendYarnMix(batches: ProductionBatch[], items: YarnMixItem[], partner: string, date: string, id: string, fabric: string = 'Suedine'): ProductionBatch[] {
  const total = validateYarnMix(batches, items, partner, date);
  const sources = items.map(i => batches.find(b => b.key === i.key)!);
  const nf = [...new Set(sources.map(b => b.nf))].join(' + ');
  fabric = fabric.trim(); if (fabric.length < 2) throw new Error('Informe o tecido.');
  const woven: ProductionBatch = { key: id, id: lotCode(fabric, date, batches.map(b => b.id)), fabric, partner: partner.trim(), stage: 'Tecelagem', status: 'Em Produção', input: total, balance: 0, raw: 0, final: 0, nfWeight: 0, rolls: 0, color: 'Não informado', nf, date: date.split('-').reverse().join('/'), history: [{ action: 'weaving', nf, date }], mix: items };
  return [woven, ...batches.map(b => { const i = items.find(x => x.key === b.key); return i ? { ...b, balance: Math.round((b.balance - i.weight) * 1000) / 1000 } : b; })];
}
export function batchWeight(b: ProductionBatch) { return b.stage === 'Fio' ? b.balance : b.stage === 'Estoque final' ? b.status === 'Aguardando Pesagem' ? b.nfWeight : b.final : b.stage === 'Tinturaria' ? b.raw : b.input; }
export function activeStock(batches: ProductionBatch[]) { return batches.filter(b => b.stage === 'Estoque final' && b.status === 'Disponível no Estoque').reduce((sum, b) => sum + stockLeft(b).kg, 0); }
const r3 = (n: number) => Math.round(n * 1000) / 1000;
/** Saldo restante de um lote no barracão (malha e ribana), descontadas as baixas para corte. `kg` é o total. */
export function stockLeft(b: ProductionBatch) {
  const ribRolls = (b.ribRolls ?? 0) - (b.ribDispatchedRolls ?? 0); const ribKg = r3((b.ribKg ?? 0) - (b.ribDispatchedKg ?? 0));
  const total = r3(b.final - (b.dispatchedKg ?? 0)); const rolls = b.rolls - (b.dispatchedRolls ?? 0); const kgLeft = r3(total - ribKg);
  return { rolls, kg: kgLeft, average: rolls > 0 ? r3(kgLeft / rolls) : 0, ribRolls, ribKg, ribAverage: ribRolls > 0 ? r3(ribKg / ribRolls) : 0, total };
}
/** Peso abatido na baixa pelo peso médio por rolo (malha e ribana separadas); a última baixa leva o saldo exato. */
export function dispatchSplit(b: ProductionBatch, rolls: number, ribRolls = 0) {
  const left = stockLeft(b);
  if (b.stage !== 'Estoque final' || b.status !== 'Disponível no Estoque') throw new Error('Este lote não está disponível no estoque.');
  if (!Number.isInteger(rolls) || !Number.isInteger(ribRolls) || rolls < 0 || ribRolls < 0 || rolls + ribRolls === 0) throw new Error('Informe uma quantidade inteira de rolos maior que zero.');
  if (rolls > left.rolls) throw new Error(`Restam apenas ${left.rolls} rolos de malha neste lote.`);
  if (ribRolls > left.ribRolls) throw new Error(`Restam apenas ${left.ribRolls} rolos de ribana neste lote.`);
  const malha = rolls === 0 ? 0 : rolls === left.rolls ? left.kg : r3(left.kg * rolls / left.rolls);
  const rib = ribRolls === 0 ? 0 : ribRolls === left.ribRolls ? left.ribKg : r3(left.ribKg * ribRolls / left.ribRolls);
  return { malha, rib, total: r3(malha + rib) };
}
export function dispatchWeight(b: ProductionBatch, rolls: number, ribRolls = 0) { return dispatchSplit(b, rolls, ribRolls).total; }
export function dispatchRolls(batches: ProductionBatch[], key: string, rolls: number, cut: string, date: string, ribRolls = 0): ProductionBatch[] {
  const b = batches.find(x => x.key === key); if (!b) throw new Error('Lote não encontrado.');
  if (!cut.trim()) throw new Error('Informe o corte de destino.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < b.date.split('/').reverse().join('-')) throw new Error('Informe uma data válida, a partir da entrada no estoque.');
  const a = dispatchSplit(b, rolls, ribRolls);
  return batches.map(x => x.key === key ? { ...x, dispatchedRolls: (x.dispatchedRolls ?? 0) + rolls, dispatchedKg: r3((x.dispatchedKg ?? 0) + a.total), ribDispatchedRolls: (x.ribDispatchedRolls ?? 0) + ribRolls, ribDispatchedKg: r3((x.ribDispatchedKg ?? 0) + a.rib), history: [...x.history, { action: 'cut', nf: cut.trim(), date, kg: a.total, rolls: rolls || undefined, ribRolls: ribRolls || undefined }] } : x);
}
export function validateMovement(action: MovementAction, b: ProductionBatch | null, data: MovementData) {
  if (!data.nf.trim()) throw new Error('Informe a nota fiscal.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date) || !Number.isFinite(Date.parse(data.date))) throw new Error('Informe uma data válida.');
  if (!Number.isFinite(data.weight) || data.weight <= 0) throw new Error('Informe um peso maior que zero.');
  if (action === 'entry' || action === 'weaving' || action === 'dyeing') { if (!data.partner?.trim()) throw new Error('Informe o parceiro.'); }
  if (action === 'warehouse' && (!Number.isFinite(data.finalWeight) || (data.finalWeight ?? 0) <= 0)) throw new Error('Informe o peso real da balança.');
  if ((data.ribRolls ?? 0) > 0 !== (data.ribKg ?? 0) > 0) throw new Error('Informe rolos e kg da ribana.');
  if ((data.ribKg ?? 0) >= (data.finalWeight ?? Infinity)) throw new Error('O peso da ribana deve ser menor que o peso total.');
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
  const next = { ...b, previous: b, nf: data.nf.trim(), date: data.date.split('-').reverse().join('/'), history: [...b.history, { action, nf: data.nf.trim(), date: data.date }] };
  if (action === 'dyeing') return { ...next, stage: 'Tinturaria', status: 'Em Tingimento', raw: b.input, rolls: data.rolls ?? 0, fabric: data.fabric ?? b.fabric, partner: data.partner ?? b.partner };
  if (action === 'warehouse') return { ...next, stage: 'Estoque final', status: 'Disponível no Estoque', nfWeight: data.weight, final: data.finalWeight ?? 0, rolls: data.rolls ?? 0, ribRolls: data.ribRolls ?? 0, ribKg: data.ribKg ?? 0 };
  if (action === 'weigh') { calculateLoss(b.input, b.raw, data.weight); return { ...next, status: 'Disponível no Estoque', final: data.weight, rolls: data.rolls ?? 0 }; }
  throw new Error('Transição inválida.');
}
export type EditData = { partner?: string; nf?: string; date?: string; fabric?: Batch['fabric']; weight?: number; rolls?: number; finalWeight?: number; nfWeight?: number };
const used = (b: ProductionBatch) => Math.abs(b.balance - b.input) > 0.0005;
/** Valida uma correção de lote: quais campos podem mudar depende da etapa. */
export function validateEdit(b: ProductionBatch, d: EditData) {
  if (d.date !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || !Number.isFinite(Date.parse(d.date)))) throw new Error('Informe uma data válida.');
  if (d.partner !== undefined && !d.partner.trim()) throw new Error('Informe o parceiro.');
  if (d.nf !== undefined && !d.nf.trim()) throw new Error('Informe a nota fiscal.');
  if (b.stage === 'Fio') {
    if (d.weight !== undefined && (!Number.isFinite(d.weight) || d.weight <= 0)) throw new Error('Informe um peso maior que zero.');
    if (used(b) && ((d.weight !== undefined && d.weight !== b.input) || (d.fabric !== undefined && d.fabric !== b.fabric))) throw new Error('Este fio já foi usado em uma remessa; peso e tipo não podem mudar. Desfaça a remessa antes.');
  }
  if ((b.stage === 'Tinturaria' || b.stage === 'Estoque final') && d.rolls !== undefined && (!Number.isInteger(d.rolls) || d.rolls <= 0)) throw new Error('Informe uma quantidade inteira de rolos maior que zero.');
  if (b.stage === 'Estoque final') {
    if (d.finalWeight !== undefined && (!Number.isFinite(d.finalWeight) || d.finalWeight <= 0)) throw new Error('Informe o peso real da balança.');
    if (d.nfWeight !== undefined && (!Number.isFinite(d.nfWeight) || d.nfWeight < 0)) throw new Error('Peso da NF inválido.');
  }
}
export function editBatch(batches: ProductionBatch[], key: string, d: EditData): ProductionBatch[] {
  const b = batches.find(x => x.key === key); if (!b) throw new Error('Lote não encontrado.');
  validateEdit(b, d);
  const date = d.date ? d.date.split('-').reverse().join('/') : b.date;
  let n: ProductionBatch = { ...b, date };
  if (b.stage === 'Fio') n = { ...n, partner: d.partner?.trim() ?? b.partner, nf: d.nf?.trim() ?? b.nf, fabric: d.fabric ?? b.fabric, input: d.weight ?? b.input, balance: used(b) ? b.balance : d.weight ?? b.balance };
  else if (b.stage === 'Tecelagem') n = { ...n, partner: d.partner?.trim() ?? b.partner };
  else if (b.stage === 'Tinturaria') n = { ...n, partner: d.partner?.trim() ?? b.partner, nf: d.nf?.trim() ?? b.nf, rolls: d.rolls ?? b.rolls };
  else n = { ...n, nf: d.nf?.trim() ?? b.nf, rolls: d.rolls ?? b.rolls, final: d.finalWeight ?? b.final, nfWeight: d.nfWeight ?? b.nfWeight };
  return batches.map(x => x.key === key ? n : x);
}
/** Explica o que "Desfazer" fará, ou lança erro quando não é permitido. */
export function undoDescription(batches: ProductionBatch[], b: ProductionBatch) {
  if ((b.dispatchedRolls ?? 0) > 0 || (b.ribDispatchedRolls ?? 0) > 0) throw new Error('Este lote já teve rolos baixados para corte e não pode ser desfeito.');
  if (b.stage === 'Fio') { if (used(b) || batches.some(x => x.mix?.some(i => i.key === b.key))) throw new Error('Este fio já foi usado em uma remessa para a tecelagem. Desfaça a remessa antes de excluir.'); return 'O lote de fio será excluído do estoque.'; }
  if (b.stage === 'Tecelagem') return 'A remessa será cancelada e os kg de fio voltam para os lotes de origem.';
  if (b.stage === 'Tinturaria') return 'O envio para a tinturaria será desfeito e o lote volta para a Tecelagem.';
  return 'O recebimento no barracão será desfeito e o lote volta para a Tinturaria.';
}
export function undoBatch(batches: ProductionBatch[], key: string): ProductionBatch[] {
  const b = batches.find(x => x.key === key); if (!b) throw new Error('Lote não encontrado.');
  undoDescription(batches, b);
  if (b.stage === 'Fio') return batches.filter(x => x.key !== key);
  if (b.stage === 'Tecelagem') return batches.filter(x => x.key !== key).map(x => { const i = b.mix?.find(m => m.key === x.key); return i ? { ...x, balance: Math.round((x.balance + i.weight) * 1000) / 1000 } : x; });
  if (!b.previous) throw new Error('Não há etapa anterior registrada para desfazer.');
  return batches.map(x => x.key === key ? b.previous! : x);
}
