
import { dispatchRolls as _dr, dispatchWeight as _dw, stockLeft as _sl } from './movements';
describe('baixa de rolos por peso médio', () => {
  const lot = { key: 'r', id: 'R', fabric: 'Moletom', partner: 'X', stage: 'Estoque final', status: 'Disponível no Estoque', input: 650, raw: 650, final: 600, balance: 0, nfWeight: 0, rolls: 30, color: 'Preto', nf: '1', date: '01/01/2026', history: [] } as never;
  it('abate 10 rolos de 30 rolos/600 kg = 200 kg', () => { expect(_dw(lot, 10)).toBe(200); });
  it('não permite baixar mais rolos que o saldo', () => { expect(() => _dw(lot, 31)).toThrow(); });
  it('última baixa leva o saldo exato', () => { const a = _dr([lot], 'r', 7, 'Corte 1', '2026-01-02'); const b = _dr(a, 'r', 23, 'Corte 2', '2026-01-02'); expect(_sl(b[0]!)).toMatchObject({ rolls: 0, kg: 0 }); });
});
describe('ribana no estoque', () => {
  const lot = { key: 'r', id: 'R', fabric: 'Moletom', partner: 'X', stage: 'Estoque final', status: 'Disponível no Estoque', input: 700, raw: 700, final: 660, balance: 0, nfWeight: 0, rolls: 30, ribRolls: 6, ribKg: 60, color: '-', nf: '1', date: '01/01/2026', history: [] } as never;
  it('separa saldo de malha e ribana com médias', () => expect(_sl(lot)).toMatchObject({ rolls: 30, kg: 600, average: 20, ribRolls: 6, ribKg: 60, ribAverage: 10, total: 660 }));
  it('baixa junta abate 10 rolos (200 kg) + 3 ribanas (30 kg)', () => expect(_dw(lot, 10, 3)).toBe(230));
  it('não baixa mais ribanas que o saldo', () => expect(() => _dw(lot, 1, 7)).toThrow());
});
