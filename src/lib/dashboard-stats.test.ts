import { describe, it, expect } from 'vitest';
import { monthlyProduction } from './dashboard-stats';
describe('monthlyProduction', () => {
  it('soma fio enviado e malha recebida por mês, ignorando outros tipos e meses antigos', () => {
    const r = monthlyProduction([
      { at: '2026-11-02T10:00:00Z', action: 'weaving', kg: 1000 },
      { at: '05/11/2026', action: 'weaving', kg: 500 },
      { at: '2026-11-10', action: 'warehouse', kg: 1400 },
      { at: '2026-10-10', action: 'entry', kg: 9999 },
      { at: '2026-01-10', action: 'weaving', kg: 9999 },
    ], new Date(2026, 10, 13));
    expect(r.map(m => m.label)).toEqual(['Jun','Jul','Ago','Set','Out','Nov']);
    expect(r[5]).toMatchObject({ yarn: 1500, finished: 1400 });
    expect(r[4]).toMatchObject({ yarn: 0, finished: 0 });
  });
});
