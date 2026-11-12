import { describe,expect,it } from 'vitest';
import { activeStock,transitionBatch,validateMovement,type ProductionBatch } from '@/lib/movements';
const batch: ProductionBatch = {key:'test',id:'LT-1',fabric:'Moletom',partner:'Parceiro',stage:'Fio',status:'Saldo disponível',input:1000,balance:1000,raw:0,final:0,nfWeight:0,rolls:0,color:'Natural',nf:'001',date:'11/11/2026',history:[]};
const data = {weight:970,rolls:40,partner:'Tinturaria',fabric:'Moletom' as const,nf:'002',date:'2026-11-12'};
describe('Movimentações produtivas',()=>{
  it('recusa enviar mais que os 1000 kg disponíveis',()=>{expect(()=>validateMovement('weaving',batch,{...data,weight:1001})).toThrow();expect(()=>validateMovement('weaving',batch,{...data,weight:1000})).not.toThrow();});
  it('transfere retorno da tecelagem para em tingimento',()=>{const b=transitionBatch({...batch,stage:'Tecelagem'},'dyeing',data);expect(b.stage).toBe('Tinturaria');expect(b.status).toBe('Em Tingimento');expect(b.raw).toBe(970);expect(b.nf).toBe('002');});
  it('retorno da tinturaria aguarda pesagem sem compor saldo ativo',()=>{const b=transitionBatch({...batch,stage:'Tinturaria',raw:970},'warehouse',{...data,weight:960});expect(b.status).toBe('Aguardando Pesagem');expect(b.nfWeight).toBe(960);expect(activeStock([b])).toBe(0);});
  it('peso real confirmado passa a compor saldo e impede segunda pesagem',()=>{const pending={...batch,stage:'Estoque final' as const,status:'Aguardando Pesagem',raw:970,nfWeight:960};const b=transitionBatch(pending,'weigh',{...data,weight:950});expect(b.status).toBe('Disponível no Estoque');expect(activeStock([b])).toBe(950);expect(()=>transitionBatch(b,'weigh',data)).toThrow();});
  it('não aceita volume fracionário de rolos',()=>{expect(()=>validateMovement('warehouse',{...batch,stage:'Tinturaria'},{...data,rolls:1.5})).toThrow();});
});