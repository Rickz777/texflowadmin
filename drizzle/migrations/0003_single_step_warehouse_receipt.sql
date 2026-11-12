CREATE OR REPLACE FUNCTION public.move_production_batch(p_action text,p_batch_id uuid,p_data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE b public.production_batches; old_b jsonb; w uuid; result_id uuid; amount numeric; raw_weight numeric; roll_count integer; real_weight numeric; mdate date; invoice text; BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT workspace_id INTO w FROM public.user_roles WHERE user_id=auth.uid() AND role='admin' LIMIT 1; IF w IS NULL THEN RAISE EXCEPTION 'Apenas administradores movimentam estoque'; END IF;
invoice:=trim(p_data->>'nf'); IF invoice IS NULL OR invoice='' THEN RAISE EXCEPTION 'Informe a nota fiscal'; END IF;
mdate:=coalesce((p_data->>'date')::date,CURRENT_DATE);
amount:=(p_data->>'weight')::numeric; IF amount IS NULL OR amount<=0 OR amount>99999999999.999 THEN RAISE EXCEPTION 'Informe um peso válido'; END IF;
IF p_action='entry' THEN
IF coalesce(trim(p_data->>'partner'),'')='' THEN RAISE EXCEPTION 'Informe o fornecedor'; END IF;
INSERT INTO public.production_batches(workspace_id,code,fabric,partner,stage,status,input,balance,nf,movement_date) VALUES(w,'LT-'||substr(gen_random_uuid()::text,1,8),p_data->>'fabric',trim(p_data->>'partner'),'Fio','Saldo disponível',amount,amount,invoice,mdate) RETURNING id INTO result_id;
ELSE
SELECT * INTO b FROM public.production_batches WHERE id=p_batch_id AND workspace_id=w FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Lote não encontrado'; END IF;
old_b:=to_jsonb(b); IF mdate<b.movement_date THEN RAISE EXCEPTION 'A data não pode anteceder a última movimentação'; END IF;
IF p_action='weaving' THEN
IF b.stage<>'Fio' OR amount>b.balance THEN RAISE EXCEPTION 'Peso excede o saldo disponível ou etapa inválida'; END IF;
IF coalesce(trim(p_data->>'partner'),'')='' THEN RAISE EXCEPTION 'Informe a tecelagem'; END IF;
UPDATE public.production_batches SET balance=balance-amount WHERE id=b.id;
INSERT INTO public.production_batches(workspace_id,code,parent_id,fabric,partner,stage,status,input,nf,movement_date) VALUES(w,b.code||'-'||substr(gen_random_uuid()::text,1,4),b.id,b.fabric,trim(p_data->>'partner'),'Tecelagem','Em Produção',amount,invoice,mdate) RETURNING id INTO result_id;
ELSIF p_action IN ('dyeing','warehouse','weigh') THEN
roll_count:=(p_data->>'rolls')::integer; IF roll_count IS NULL OR roll_count<=0 THEN RAISE EXCEPTION 'Informe um volume inteiro positivo'; END IF;
IF p_action='dyeing' THEN
IF b.stage<>'Tecelagem' THEN RAISE EXCEPTION 'Etapa inválida'; END IF;
IF coalesce(trim(p_data->>'partner'),'')='' THEN RAISE EXCEPTION 'Informe a tinturaria'; END IF;
UPDATE public.production_batches SET stage='Tinturaria',status='Em Tingimento',raw=b.input,rolls=roll_count,fabric=p_data->>'fabric',partner=trim(p_data->>'partner'),nf=invoice,movement_date=mdate WHERE id=b.id;
ELSIF p_action='warehouse' THEN
IF b.stage<>'Tinturaria' THEN RAISE EXCEPTION 'Etapa inválida'; END IF;
real_weight:=(p_data->>'finalWeight')::numeric; IF real_weight IS NULL OR real_weight<=0 OR real_weight>99999999999.999 THEN RAISE EXCEPTION 'Informe o peso real da balança'; END IF;
UPDATE public.production_batches SET stage='Estoque final',status='Disponível no Estoque',nf_weight=amount,final=real_weight,rolls=roll_count,nf=invoice,movement_date=mdate WHERE id=b.id;
ELSE
IF b.stage<>'Estoque final' OR b.status<>'Aguardando Pesagem' THEN RAISE EXCEPTION 'Lote já conferido ou etapa inválida'; END IF;
UPDATE public.production_batches SET status='Disponível no Estoque',final=amount,rolls=roll_count,nf=invoice,movement_date=mdate WHERE id=b.id;
END IF; result_id:=b.id;
ELSE RAISE EXCEPTION 'Operação inválida'; END IF;
END IF;
INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data) SELECT w,result_id,auth.uid(),p_action,invoice,old_b,to_jsonb(t) FROM public.production_batches t WHERE t.id=result_id;
RETURN result_id; END $$;