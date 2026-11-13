import type { ProductionBatch } from './movements';

export const historyLabels: Record<string, string> = { entry: 'Entrada de fio', weaving: 'Envio p/ tecelagem', dyeing: 'Envio p/ tinturaria', warehouse: 'Recebido no barracão', weigh: 'Pesagem', edit: 'Ajuste de dados', cut: 'Saída p/ corte', undo: 'Desfeito' };
export const historyGroups = { entry: 'Entradas', weaving: 'Tecelagem', dyeing: 'Tinturaria', edit: 'Ajustes', cut: 'Saídas' } as const;

const num = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0)) || 0;
/** Peso movimentado em cada registro, a partir do lote antes/depois. */
export function movementKg(action: string, before: Record<string, unknown> | null, after: Record<string, unknown>) {
  if (action === 'entry' || action === 'weaving') return num(after['input']);
  if (action === 'dyeing') return num(after['raw']);
  if (action === 'warehouse' || action === 'weigh') return num(after['final']);
  if (action === 'cut') return Math.round((num(after['dispatched_kg']) - num(before?.['dispatched_kg'])) * 1000) / 1000;
  return undefined;
}
function fallbackKg(b: ProductionBatch, action: string) {
  if (action === 'entry' || action === 'weaving') return b.input;
  if (action === 'dyeing') return b.raw || b.input;
  if (action === 'warehouse' || action === 'weigh') return b.final;
  return undefined;
}
export type HistoryRow = { id: string; at: string; action: string; label: string; lot: string; material: string; partner: string; ref: string; kg?: number | undefined };
/** Linha do tempo de todas as movimentações, da mais recente para a mais antiga. */
export function movementLog(batches: ProductionBatch[]): HistoryRow[] {
  return batches.flatMap(b => b.history.map((h, i) => ({ id: `${b.key}-${i}`, at: h.at ?? h.date, action: h.action, label: historyLabels[h.action] ?? h.action, lot: b.id, material: b.fabric, partner: b.partner, ref: h.nf, kg: h.kg ?? (h.action === 'cut' ? undefined : fallbackKg(b, h.action)) })))
    .sort((a, b) => b.at.localeCompare(a.at));
}
