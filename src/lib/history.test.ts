import { describe, it, expect } from 'vitest';
import { movementKg } from './history';
describe('peso no histórico', () => {
  it('saída p/ corte mostra só o peso baixado', () => expect(movementKg('cut', { dispatched_kg: 100 }, { dispatched_kg: 160.5 })).toBe(60.5));
  it('entrada mostra o peso de entrada', () => expect(movementKg('entry', null, { input: 250 })).toBe(250));
  it('ajuste não tem peso', () => expect(movementKg('edit', {}, {})).toBeUndefined());
});
