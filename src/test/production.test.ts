import { describe, it, expect } from 'vitest';
import { calculateLoss, calculateFinalLoss } from '@/lib/production';

describe('Quebra da cadeia produtiva', () => {
  it('calcula a quebra da tecelagem como fio menos malha crua', () => {
    const loss = calculateLoss(1000, 970, 950);
    expect(loss.weavingKg).toBe(30);
    expect(loss.weavingPercent).toBe(3);
  });
  it('calcula a quebra total usando a pesagem real do barracão', () => {
    const loss = calculateLoss(1000, 970, 950);
    expect(loss.totalKg).toBe(50);
    expect(loss.totalPercent).toBe(5);
    expect(loss.yieldPercent).toBe(95);
  });
  it('alerta somente acima de 4% por padrão', () => {
    expect(calculateLoss(1000, 980, 960).totalAlert).toBe(false);
    expect(calculateLoss(1000, 980, 959).totalAlert).toBe(true);
  });
  it('aplica o limite configurado', () => {
    expect(calculateLoss(1000, 970, 950, 6).totalAlert).toBe(false);
    expect(calculateLoss(1000, 970, 930, 6).totalAlert).toBe(true);
  });
  it('rejeita peso inicial zero para evitar divisão por zero', () => {
    expect(() => calculateLoss(0, 10, 5)).toThrow();
  });
});

describe('Quebra única do barracão', () => {
  it('quebra = fio enviado − peso final; % sobre o fio', () => {
    const l = calculateFinalLoss(1000, 950);
    expect(l.lossKg).toBe(50);
    expect(l.lossPercent).toBe(5);
    expect(l.alert).toBe(true);
  });
  it('não usa malha crua: só fio enviado e peso da balança entram na conta', () => {
    const l = calculateFinalLoss(1200, 1148);
    expect(l.lossKg).toBe(52);
    expect(l.lossPercent).toBeCloseTo(4.3333, 4);
    expect(l.alert).toBe(true);
    expect(Object.keys(l).sort()).toEqual(['alert', 'finalKg', 'lossKg', 'lossPercent', 'weightGain', 'yarnKg']);
  });
  it('alerta somente acima do limite, nunca igual', () => {
    expect(calculateFinalLoss(1000, 960).alert).toBe(false);
    expect(calculateFinalLoss(1000, 959.999).alert).toBe(true);
  });
  it('aplica o limite configurado', () => {
    expect(calculateFinalLoss(1000, 950, 6).alert).toBe(false);
    expect(calculateFinalLoss(1000, 930, 6).alert).toBe(true);
  });
  it('sinaliza ganho de peso como divergência', () => {
    const l = calculateFinalLoss(1000, 1010);
    expect(l.weightGain).toBe(true);
    expect(l.lossKg).toBe(-10);
  });
  it('rejeita peso inicial zero ou negativo', () => {
    expect(() => calculateFinalLoss(0, 10)).toThrow();
    expect(() => calculateFinalLoss(-5, 10)).toThrow();
  });
});

import { lotCode as lc } from '@/lib/production';
describe('lotCode', () => {
  it('formata LT-ANO-MES-DIA-SIGLA', () => expect(lc('Suedine', '13/11/2026')).toBe('LT-2026-11-13-SU'));
  it('numera repetições no mesmo dia', () => expect(lc('Moletom', '2026-11-13', ['LT-2026-11-13-ML'])).toBe('LT-2026-11-13-ML-2'));
});
