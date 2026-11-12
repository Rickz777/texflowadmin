
import { dispatchRolls as _dr, dispatchWeight as _dw, stockLeft as _sl } from './movements';
describe('baixa de rolos por peso médio', () => {
  const lot = { key: 'r', id: 'R', fabric: 'Moletom', partner: 'X', stage: 'Estoque final', status: 'Disponível no Estoque', input: 650, raw: 650, final: 600, balance: 0, nfWeight: 0, rolls: 30, color: 'Preto', nf: '1', date: '01/01/2026', history: [] } as never;
  it('abate 10 rolos de 30 rolos/600 kg = 200 kg', () => { expect(_dw(lot, 10)).toBe(200); });
  it('não permite baixar mais rolos que o saldo', () => { expect(() => _dw(lot, 31)).toThrow(); });
  it('última baixa leva o saldo exato', () => { const a = _dr([lot], 'r', 7, 'Corte 1', '2026-01-02'); const b = _dr(a, 'r', 23, 'Corte 2', '2026-01-02'); expect(_sl(b[0]!)).toMatchObject({ rolls: 0, kg: 0 }); });
});
