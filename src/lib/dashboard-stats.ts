const monthNames = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
/** Lê datas ISO (2026-11-13...) ou BR (13/11/2026) e devolve [ano, mês 0-11]. */
export function monthOf(at: string): [number, number] | null {
  let m = /^(\d{4})-(\d{2})/.exec(at);
  if (m) return [Number(m[1]), Number(m[2]) - 1];
  m = /^\d{2}\/(\d{2})\/(\d{4})/.exec(at);
  if (m) return [Number(m[2]), Number(m[1]) - 1];
  return null;
}
/** Soma por mês (últimos `months`) o fio enviado à tecelagem e a malha recebida no barracão. */
export function monthlyProduction(rows: { at: string; action: string; kg?: number | undefined }[], now = new Date(), months = 6) {
  const out = Array.from({ length: months }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1);
    return { year: d.getFullYear(), month: d.getMonth(), label: monthNames[d.getMonth()]!, yarn: 0, finished: 0 };
  });
  for (const r of rows) {
    if (!r.kg || (r.action !== 'weaving' && r.action !== 'warehouse')) continue;
    const ym = monthOf(r.at); if (!ym) continue;
    const slot = out.find(o => o.year === ym[0] && o.month === ym[1]); if (!slot) continue;
    if (r.action === 'weaving') slot.yarn += r.kg; else slot.finished += r.kg;
  }
  return out;
}
