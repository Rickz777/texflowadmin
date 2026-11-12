import { describe, it, expect } from 'vitest';
import { calculateLoss } from '@/lib/production';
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
});import { calculateFinalLoss } from '@/lib/production';
describe('Quebra única do barracão', () => {
  it('quebra = fio enviado − peso final; % sobre o fio', () => {
    const l = calculateFinalLoss(1000, 950);
    expect(l.lossKg).toBe(50); expect(l.lossPercent).toBe(5); expect(l.alert).toBe(true);
  });
});
