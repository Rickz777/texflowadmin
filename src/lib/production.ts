export const fabricTypes = ['Algodão fio 26', 'Algodão fio 30', 'Suedine', 'Peruana', 'Moletom'] as const;
export type FabricType = typeof fabricTypes[number];
/** Matérias-primas puras aceitas na entrada de fio. */
export const yarnTypes = ['Fio de Algodão', 'Fio de Elastano', 'Fio de Poliéster'] as const;
export type YarnType = typeof yarnTypes[number];
/** Fios são digitados livremente; os nomes conhecidos seguem tipados para autocompletar. */
export type Material = FabricType | YarnType | 'Mistura de fios' | (string & {});
export const materialTypes: readonly Material[] = [...yarnTypes, 'Mistura de fios', ...fabricTypes];

/**
 * Calcula perdas sem arredondar valores intermediários.
 * A perda total compara o fio enviado com a pesagem física no barracão;
 * a perda exclusiva do beneficiamento compara a malha crua com essa pesagem.
 * Ganhos de peso permanecem negativos para não ocultar divergências.
 * O alerta é estritamente maior que o limite configurado, não maior ou igual.
 */
export function calculateLoss(yarnKg: number, rawKg: number, finalKg: number, limitPercent = 4) {
  if (![yarnKg, rawKg, finalKg, limitPercent].every(Number.isFinite) || yarnKg <= 0 || rawKg <= 0 || finalKg < 0 || limitPercent < 0) {
    throw new Error('Informe pesos válidos. Fio e malha crua devem ser maiores que zero.');
  }
  const weavingKg = yarnKg - rawKg;
  const weavingPercent = weavingKg / yarnKg * 100;
  const dyeingKg = rawKg - finalKg;
  const dyeingPercent = dyeingKg / rawKg * 100;
  const totalKg = yarnKg - finalKg;
  const totalPercent = totalKg / yarnKg * 100;
  return { weavingKg, weavingPercent, dyeingKg, dyeingPercent, totalKg, totalPercent, yieldPercent: finalKg / yarnKg * 100, weavingAlert: weavingPercent > limitPercent, totalAlert: totalPercent > limitPercent, weightGain: rawKg > yarnKg || finalKg > rawKg };
}

export const kg = (value: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value);
export const percent = (value: number) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
export type Batch = { id: string; fabric: Material; partner: string; stage: 'Fio' | 'Tecelagem' | 'Tinturaria' | 'Estoque final'; input: number; raw: number; final: number; rolls: number; color: string; date: string; nf: string };
export const demoBatches: Batch[] = [
  { id: 'LT-2026-11-11-AL', fabric: 'Algodão fio 26', partner: 'Tinturaria Horizonte', stage: 'Tinturaria', input: 1200, raw: 1176, final: 1148, rolls: 48, color: 'Verde oliva', date: '11/11/2026', nf: '000.014.582' },
  { id: 'LT-2026-11-10-ML', fabric: 'Moletom', partner: 'Tecelagem São Bento', stage: 'Tecelagem', input: 850, raw: 825, final: 802, rolls: 34, color: 'Cinza mescla', date: '10/11/2026', nf: '000.014.579' },
  { id: 'LT-2026-11-10-SU', fabric: 'Suedine', partner: 'Malharia Central', stage: 'Estoque final', input: 1000, raw: 978, final: 967, rolls: 42, color: 'Off-white', date: '10/11/2026', nf: '000.014.576' },
  { id: 'LT-2026-11-09-AL', fabric: 'Algodão fio 30', partner: 'Tinturaria Horizonte', stage: 'Estoque final', input: 1500, raw: 1458, final: 1419, rolls: 60, color: 'Azul marinho', date: '09/11/2026', nf: '000.014.570' },
  { id: 'LT-2026-11-09-AL', fabric: 'Fio de Algodão', partner: 'Fiação Santa Clara', stage: 'Fio', input: 2200, raw: 0, final: 0, rolls: 0, color: 'Natural', date: '09/11/2026', nf: '000.014.565' },
  { id: 'LT-2026-11-10-EL', fabric: 'Fio de Elastano', partner: 'Elastec Fios', stage: 'Fio', input: 300, raw: 0, final: 0, rolls: 0, color: 'Natural', date: '10/11/2026', nf: '000.014.590' },
  { id: 'LT-2026-11-11-PO', fabric: 'Fio de Poliéster', partner: 'Polifios Brasil', stage: 'Fio', input: 900, raw: 0, final: 0, rolls: 0, color: 'Natural', date: '11/11/2026', nf: '000.014.593' },
  { id: 'LT-2026-11-08-ML', fabric: 'Moletom', partner: 'Malharia Central', stage: 'Estoque final', input: 800, raw: 784, final: 778, rolls: 32, color: 'Preto', date: '08/11/2026', nf: '000.014.562' },
];
/** Quebra única do barracão: fio enviado à tecelagem − peso final na balança. Alerta estritamente acima do limite. */
export function calculateFinalLoss(yarnKg: number, finalKg: number, limitPercent = 4) {
  if (![yarnKg, finalKg, limitPercent].every(Number.isFinite) || yarnKg <= 0 || finalKg < 0) throw new Error('Informe pesos válidos. O fio enviado deve ser maior que zero.');
  const lossKg = yarnKg - finalKg;
  const lossPercent = lossKg / yarnKg * 100;
  return { yarnKg, finalKg, lossKg, lossPercent, alert: lossPercent > limitPercent, weightGain: finalKg > yarnKg };
}

const lotPrefix: Record<string, string> = { 'Fio de Algodão': 'AL', 'Algodão fio 26': 'AL', 'Algodão fio 30': 'AL', 'Fio de Elastano': 'EL', 'Fio de Poliéster': 'PO', 'Mistura de fios': 'MX', 'Suedine': 'SU', 'Moletom': 'ML', 'Peruana': 'PR' };
function guessPrefix(name: string) {
  const n = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (n.includes('algod')) return 'AL'; if (n.includes('elast')) return 'EL'; if (n.includes('poli')) return 'PO'; if (n.includes('viscos')) return 'VI';
  return n.replace(/[^a-z]/g, '').slice(0, 2).toUpperCase() || 'XX';
}
/** Nomes de fio já usados na empresa (sem repetir, ignorando maiúsculas), para sugerir na próxima entrada. */
export function yarnSuggestions(batches: { stage: string; fabric: string }[]) {
  const seen = new Map<string, string>();
  for (const b of batches) if (b.stage === 'Fio' && b.fabric.trim()) { const k = b.fabric.trim().toLowerCase(); if (!seen.has(k)) seen.set(k, b.fabric.trim()); }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
/** Tecidos já usados (fora do estoque de fio) somados aos clássicos, sem repetir, para sugerir no envio à tecelagem. */
export function fabricSuggestions(batches: { fabric: string; stage: string }[]) {
  const seen = new Map<string, string>();
  for (const f of [...fabricTypes.filter(f => !f.startsWith('Algodão fio')), ...batches.filter(b => b.stage !== 'Fio').map(b => b.fabric)]) {
    const name = f.trim(); if (name.length < 2 || name === 'Mistura de fios') continue;
    const k = name.toLocaleLowerCase('pt-BR'); if (!seen.has(k)) seen.set(k, name);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
/** Lote legível: LT-AAAA-MM-DD-SIGLA, com -2, -3... quando repetir no mesmo dia. `date` aceita AAAA-MM-DD ou DD/MM/AAAA. */
export function lotCode(fabric: string, date: string, existing: Iterable<string> = []) {
  const iso = date.includes('/') ? date.split('/').reverse().join('-') : date;
  const base = `LT-${iso}-${lotPrefix[fabric] ?? guessPrefix(fabric)}`;
  const used = new Set(existing);
  let code = base, n = 1;
  while (used.has(code)) code = `${base}-${++n}`;
  return code;
}
