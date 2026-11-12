import { useEffect, useState } from 'react';
import { useProduction } from './production-provider';
import { CircleAlert, CheckCircle2, Calculator } from 'lucide-react';
import { Shell, PageHeading } from './shell';
import { calculateFinalLoss, kg, percent } from '@/lib/production';

export function LossPage() {
  const { lossLimit } = useProduction();
  const [values, setValues] = useState({ yarn: '1000', final: '950', limit: String(lossLimit) });
  useEffect(() => { setValues(v => ({ ...v, limit: String(lossLimit) })); }, [lossLimit]);
  let result: ReturnType<typeof calculateFinalLoss> | null = null;
  let error = '';
  try {
    if (Object.values(values).some(v => v.trim() === '')) throw new Error('Preencha os dois pesos e o limite.');
    result = calculateFinalLoss(Number(values.yarn), Number(values.final), Number(values.limit));
  } catch (e) {
    error = e instanceof Error ? e.message : 'Informe valores válidos.';
  }
  return (
    <Shell title="Quebra e rendimento">
      <PageHeading title="Quebra e rendimento" subtitle="Compare o peso do fio enviado à tecelagem com o peso aferido no barracão." />
      <section className="data-panel max-w-4xl">
        <div className="panel-heading">
          <span className="flex items-center gap-2"><Calculator size={18} />Simulador de quebra final</span>
          <span className="demo-note">Cálculo sem alterar estoque</span>
        </div>
        <div className="field-grid mt-7">
          {[{ key: 'yarn', label: 'Fio enviado à tecelagem (kg)', min: '0.001' }, { key: 'final', label: 'Peso final no barracão (kg)', min: '0' }, { key: 'limit', label: 'Limite de alerta (%)', min: '0' }].map(f => (
            <label className="field" key={f.key}>
              {f.label}
              <input type="number" min={f.min} step="0.001" value={values[f.key as keyof typeof values]} onChange={e => setValues({ ...values, [f.key]: e.target.value })} />
            </label>
          ))}
        </div>
        {error && <p role="alert" className="mt-5 text-destructive text-sm">{error}</p>}
        {result && <>
          <div className="result-grid">
            <div className="text-xs text-muted-foreground">Peso fio inicial<strong className="text-foreground">{kg(result.yarnKg)} kg</strong><p className="mt-2">Enviado à tecelagem</p></div>
            <div className="text-xs text-muted-foreground">Peso final pronto<strong className="text-foreground">{kg(result.finalKg)} kg</strong><p className="mt-2">Aferido na balança do barracão</p></div>
            <div className="text-xs text-muted-foreground">Quebra<strong className="text-primary">{kg(result.lossKg)} kg</strong><p className="mt-2">{percent(result.lossPercent)}% do fio enviado</p></div>
          </div>
          <div className={`mt-7 flex items-center gap-3 rounded-md p-4 ${result.alert ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success'}`} role="status">
            {result.alert ? <CircleAlert size={20} /> : <CheckCircle2 size={20} />}
            <div className="text-sm font-semibold">
              Quebra final: {kg(result.lossKg)} kg ({percent(result.lossPercent)}%)
              <p className="text-xs font-normal mt-1">{result.alert ? 'Perda acima' : 'Perda dentro'} do limite de {percent(Number(values.limit))}%.</p>
            </div>
          </div>
          {result.weightGain && <p role="alert" className="text-warning text-xs mt-4">Ganho de peso detectado. Verifique umidade e aferição da balança.</p>}
        </>}
      </section>
      <section className="mt-8 max-w-4xl">
        <h2 className="font-semibold text-sm">Critérios de cálculo</h2>
        <div className="grid gap-4 mt-4 text-xs text-muted-foreground">
          <p>Quebra (kg) = peso do fio enviado à tecelagem − peso final pesado na balança do barracão.</p>
          <p>Quebra (%) = ((peso do fio enviado − peso final no barracão) ÷ peso do fio enviado) × 100.</p>
          <p>O alerta é acionado somente quando a perda ultrapassa o limite. Valores negativos indicam ganho de peso.</p>
        </div>
      </section>
    </Shell>
  );
}
