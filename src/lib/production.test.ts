
import { yarnSuggestions as _ys, lotCode as _lc } from './production';
describe('fio digitado livremente', () => {
  it('sugere fios já usados sem repetir', () => {
    expect(_ys([{ stage: 'Fio', fabric: 'Algodão 30/1' }, { stage: 'Fio', fabric: 'algodão 30/1 ' }, { stage: 'Tecelagem', fabric: 'Suedine' }, { stage: 'Fio', fabric: 'Viscose' }])).toEqual(['Algodão 30/1', 'Viscose']);
  });
  it('gera sigla pelo nome digitado', () => {
    expect(_lc('Poliéster 150/48', '2026-11-13')).toBe('LT-2026-11-13-PO');
    expect(_lc('Viscose', '2026-11-13')).toBe('LT-2026-11-13-VI');
    expect(_lc('Linho', '2026-11-13')).toBe('LT-2026-11-13-LI');
  });
});
