import { describe,expect,it } from 'vitest';
import { activeStock,sendYarnMix,validateYarnMix,transitionBatch,validateMovement,type ProductionBatch } from '@/lib/movements';
const batch: ProductionBatch = {key:'test',id:'LT-1',fabric:'Moletom',partner:'Parceiro',stage:'Fio',status:'Saldo disponível',input:1000,balance:1000,raw:0,final:0,nfWeight:0,rolls:0,color:'Natural',nf:'001',date:'11/11/2026',history:[]};
const data = {weight:970,rolls:40,partner:'Tinturaria',fabric:'Moletom' as const,nf:'002',date:'2026-11-12'};
describe('Movimentações produtivas',()=>{
  it('recusa enviar mais que os 1000 kg disponíveis',()=>{expect(()=>validateMovement('weaving',batch,{...data,weight:1001})).toThrow();expect(()=>validateMovement('weaving',batch,{...data,weight:1000})).not.toThrow();});
  it('transfere retorno da tecelagem para em tingimento',()=>{const b=transitionBatch({...batch,stage:'Tecelagem'},'dyeing',data);expect(b.stage).toBe('Tinturaria');expect(b.status).toBe('Em Tingimento');expect(b.raw).toBe(batch.input);expect(b.nf).toBe('002');});
  it('recebimento no barracão já pesa, guarda peso da NF e entra no saldo ativo',()=>{const b=transitionBatch({...batch,stage:'Tinturaria'},'warehouse',{...data,weight:960,finalWeight:940});expect(b.status).toBe('Disponível no Estoque');expect(b.nfWeight).toBe(960);expect(b.final).toBe(940);expect(activeStock([b])).toBe(940);});
  it('recebimento exige peso real da balança',()=>{expect(()=>validateMovement('warehouse',{...batch,stage:'Tinturaria'},{...data,weight:960,rolls:10})).toThrow('balança');});
  it('peso real confirmado passa a compor saldo e impede segunda pesagem',()=>{const pending={...batch,stage:'Estoque final' as const,status:'Aguardando Pesagem',raw:970,nfWeight:960};const b=transitionBatch(pending,'weigh',{...data,weight:950});expect(b.status).toBe('Disponível no Estoque');expect(activeStock([b])).toBe(950);expect(()=>transitionBatch(b,'weigh',data)).toThrow();});
  it('não aceita volume fracionário de rolos',()=>{expect(()=>validateMovement('warehouse',{...batch,stage:'Tinturaria'},{...data,rolls:1.5})).toThrow();});
  it('soma 180 kg de algodão + 20 kg de elastano = 200 kg enviados e debita cada lote',()=>{const a={...batch,key:'a',fabric:'Fio de Algodão' as const,nf:'NF-A'};const e={...batch,key:'e',fabric:'Fio de Elastano' as const,nf:'NF-E',balance:300};const r=sendYarnMix([a,e],[{key:'a',weight:180},{key:'e',weight:20}],'Tecelagem X','2026-11-12','00000000-aaaa');expect(r[0]!.input).toBe(200);expect(r[0]!.nf).toBe('NF-A + NF-E');expect(r.find(b=>b.key==='a')?.balance).toBe(820);expect(r.find(b=>b.key==='e')?.balance).toBe(280);});
  it('recusa fio acima do saldo do lote na mistura',()=>{expect(()=>validateYarnMix([batch],[{key:'test',weight:1001}],'T','2026-11-12')).toThrow();});
});
