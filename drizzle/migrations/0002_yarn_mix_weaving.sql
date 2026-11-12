ALTER TABLE public.production_batches DROP CONSTRAINT IF EXISTS production_batches_fabric_check;
ALTER TABLE public.production_batches ADD CONSTRAINT production_batches_fabric_check CHECK (fabric = ANY (ARRAY['Fio de Algodão','Fio de Elastano','Fio de Poliéster','Mistura de fios','Algodão fio 26','Algodão fio 30','Suedine','Peruana','Moletom']));
ALTER TABLE public.production_batches ADD CONSTRAINT production_batches_yarn_stage_check CHECK (stage <> 'Fio' OR fabric = ANY (ARRAY['Fio de Algodão','Fio de Elastano','Fio de Poliéster'])) NOT VALID;
ALTER TABLE public.production_batches ADD COLUMN IF NOT EXISTS yarn_mix jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE OR REPLACE FUNCTION public.send_yarn_mix_to_weaving(p_items jsonb, p_partner text, p_date date)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE w uuid; item jsonb; b public.production_batches; amount numeric; total numeric := 0; mix jsonb := '[]'::jsonb; nfs text[] := '{}'; result_id uuid;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT workspace_id INTO w FROM public.user_roles WHERE user_id=auth.uid() AND role='admin' LIMIT 1;
IF w IS NULL THEN RAISE EXCEPTION 'Apenas administradores movimentam estoque'; END IF;
IF coalesce(trim(p_partner),'')='' THEN RAISE EXCEPTION 'Informe a tecelagem'; END IF;
IF p_date IS NULL THEN RAISE EXCEPTION 'Informe a data'; END IF;
IF jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Adicione de 1 a 20 fios'; END IF;
IF (SELECT count(DISTINCT x->>'batchId') FROM jsonb_array_elements(p_items) x) <> jsonb_array_length(p_items) THEN RAISE EXCEPTION 'Cada lote de fio só pode aparecer uma vez'; END IF;
FOR item IN SELECT * FROM jsonb_array_elements(p_items) ORDER BY value->>'batchId' LOOP
  amount := (item->>'weight')::numeric;
  IF amount IS NULL OR amount<=0 THEN RAISE EXCEPTION 'Informe um peso válido para cada fio'; END IF;
  SELECT * INTO b FROM public.production_batches WHERE id=(item->>'batchId')::uuid AND workspace_id=w FOR UPDATE;
  IF NOT FOUND OR b.stage<>'Fio' THEN RAISE EXCEPTION 'Lote de fio não encontrado'; END IF;
  IF amount>b.balance THEN RAISE EXCEPTION 'Peso excede o saldo do lote %', b.code; END IF;
  IF p_date<b.movement_date THEN RAISE EXCEPTION 'A data não pode anteceder a entrada do lote %', b.code; END IF;
  UPDATE public.production_batches SET balance=balance-amount WHERE id=b.id;
  total := total+amount; nfs := array_append(nfs,b.nf);
  mix := mix || jsonb_build_object('batchId',b.id,'code',b.code,'yarn',b.fabric,'nf',b.nf,'weight',amount);
END LOOP;
INSERT INTO public.production_batches(workspace_id,code,fabric,partner,stage,status,input,nf,movement_date,yarn_mix)
VALUES(w,'TC-'||substr(gen_random_uuid()::text,1,8),'Mistura de fios',trim(p_partner),'Tecelagem','Em Produção',total,array_to_string(ARRAY(SELECT DISTINCT unnest(nfs)),' + '),p_date,mix) RETURNING id INTO result_id;
INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data) SELECT w,result_id,auth.uid(),'weaving',t.nf,mix,to_jsonb(t) FROM public.production_batches t WHERE t.id=result_id;
RETURN result_id; END $$;
REVOKE EXECUTE ON FUNCTION public.send_yarn_mix_to_weaving(jsonb,text,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_yarn_mix_to_weaving(jsonb,text,date) TO authenticated;