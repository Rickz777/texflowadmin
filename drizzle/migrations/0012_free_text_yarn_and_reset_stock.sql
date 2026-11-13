CREATE OR REPLACE FUNCTION public.edit_production_batch(p_batch_id uuid, p_data jsonb)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE w uuid; b public.production_batches; old_b jsonb; v_partner text; v_nf text; v_date date; v_rolls integer; v_weight numeric; v_final numeric; v_nfw numeric; v_fabric text;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT workspace_id INTO w FROM public.user_roles WHERE user_id=auth.uid() AND role='admin' LIMIT 1;
IF w IS NULL THEN RAISE EXCEPTION 'Apenas administradores alteram lotes'; END IF;
SELECT * INTO b FROM public.production_batches WHERE id=p_batch_id AND workspace_id=w FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Lote não encontrado'; END IF;
old_b:=to_jsonb(b);
v_partner:=coalesce(nullif(trim(p_data->>'partner'),''),b.partner);
v_nf:=coalesce(nullif(trim(p_data->>'nf'),''),b.nf);
v_date:=coalesce((p_data->>'date')::date,b.movement_date);
IF length(v_partner)>200 OR length(v_nf)>100 THEN RAISE EXCEPTION 'Texto muito longo'; END IF;
IF b.stage='Fio' THEN
  v_fabric:=trim(coalesce(p_data->>'fabric',b.fabric));
  IF v_fabric IS NULL OR length(v_fabric)<2 OR length(v_fabric)>80 THEN RAISE EXCEPTION 'Informe o nome do fio (2 a 80 letras)'; END IF;
  v_weight:=coalesce((p_data->>'weight')::numeric,b.input);
  IF v_weight<=0 OR v_weight>99999999999.999 THEN RAISE EXCEPTION 'Informe um peso válido'; END IF;
  IF v_weight<>b.input AND b.balance<>b.input THEN RAISE EXCEPTION 'Este fio já foi usado em uma remessa; o peso não pode ser alterado. Desfaça a remessa antes.'; END IF;
  IF v_fabric<>b.fabric AND b.balance<>b.input THEN RAISE EXCEPTION 'Este fio já foi usado em uma remessa; o tipo não pode ser alterado.'; END IF;
  UPDATE public.production_batches SET partner=v_partner,nf=v_nf,movement_date=v_date,fabric=v_fabric,input=v_weight,balance=CASE WHEN b.balance=b.input THEN v_weight ELSE b.balance END WHERE id=b.id;
ELSIF b.stage='Tecelagem' THEN
  UPDATE public.production_batches SET partner=v_partner,movement_date=v_date WHERE id=b.id;
ELSIF b.stage='Tinturaria' THEN
  v_rolls:=coalesce((p_data->>'rolls')::integer,b.rolls);
  IF v_rolls<=0 THEN RAISE EXCEPTION 'Informe um volume inteiro positivo'; END IF;
  UPDATE public.production_batches SET partner=v_partner,nf=v_nf,movement_date=v_date,rolls=v_rolls WHERE id=b.id;
ELSE
  v_rolls:=coalesce((p_data->>'rolls')::integer,b.rolls);
  v_final:=coalesce((p_data->>'finalWeight')::numeric,b.final);
  v_nfw:=coalesce((p_data->>'nfWeight')::numeric,b.nf_weight);
  IF v_rolls<=0 THEN RAISE EXCEPTION 'Informe um volume inteiro positivo'; END IF;
  IF v_final<=0 OR v_final>99999999999.999 OR v_nfw<0 OR v_nfw>99999999999.999 THEN RAISE EXCEPTION 'Informe um peso válido'; END IF;
  UPDATE public.production_batches SET nf=v_nf,movement_date=v_date,rolls=v_rolls,final=v_final,nf_weight=v_nfw WHERE id=b.id;
END IF;
INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data)
SELECT w,b.id,auth.uid(),'edit',t.nf,old_b,to_jsonb(t) FROM public.production_batches t WHERE t.id=b.id;
END $function$;

CREATE OR REPLACE FUNCTION public.receive_yarn_entries(p_items jsonb, p_partner text, p_nf text, p_date date)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE w uuid; it jsonb; amount numeric; new_id uuid; fab text;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT workspace_id INTO w FROM public.user_roles WHERE user_id=auth.uid() AND role='admin' LIMIT 1;
IF w IS NULL THEN RAISE EXCEPTION 'Apenas administradores movimentam estoque'; END IF;
IF coalesce(trim(p_nf),'')='' THEN RAISE EXCEPTION 'Informe a nota fiscal'; END IF;
IF coalesce(trim(p_partner),'')='' THEN RAISE EXCEPTION 'Informe o fornecedor'; END IF;
IF jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items)=0 OR jsonb_array_length(p_items)>50 THEN RAISE EXCEPTION 'Informe ao menos um fio'; END IF;
FOR it IN SELECT * FROM jsonb_array_elements(p_items) LOOP
  amount:=(it->>'weight')::numeric; fab:=trim(it->>'fabric');
  IF amount IS NULL OR amount<=0 OR amount>99999999999.999 THEN RAISE EXCEPTION 'Informe um peso válido'; END IF;
  IF fab IS NULL OR length(fab)<2 OR length(fab)>80 THEN RAISE EXCEPTION 'Informe o nome do fio (2 a 80 letras)'; END IF;
  INSERT INTO public.production_batches(workspace_id,code,fabric,partner,stage,status,input,balance,nf,movement_date)
  VALUES(w,'LT-'||substr(gen_random_uuid()::text,1,8),fab,trim(p_partner),'Fio','Saldo disponível',amount,amount,trim(p_nf),coalesce(p_date,CURRENT_DATE)) RETURNING id INTO new_id;
  INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data)
  SELECT w,new_id,auth.uid(),'entry',trim(p_nf),NULL,to_jsonb(t) FROM public.production_batches t WHERE t.id=new_id;
END LOOP;
END $function$;

CREATE OR REPLACE FUNCTION public.set_readable_lot_code()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE base text; pre text; n int := 1; candidate text;
BEGIN
pre := CASE NEW.fabric
  WHEN 'Mistura de fios' THEN 'MX' WHEN 'Suedine' THEN 'SU' WHEN 'Moletom' THEN 'ML' WHEN 'Peruana' THEN 'PR' ELSE NULL END;
IF pre IS NULL THEN
  pre := CASE WHEN NEW.fabric ILIKE '%algod%' THEN 'AL' WHEN NEW.fabric ILIKE '%elast%' THEN 'EL' WHEN NEW.fabric ILIKE '%poli%' THEN 'PO' WHEN NEW.fabric ILIKE '%viscos%' THEN 'VI'
    ELSE coalesce(nullif(upper(left(regexp_replace(translate(NEW.fabric,'áàãâéêíóõôúçÁÀÃÂÉÊÍÓÕÔÚÇ','aaaaeeioooucAAAAEEIOOOUC'),'[^A-Za-z]','','g'),2)),''),'XX') END;
END IF;
base := 'LT-' || to_char(coalesce(NEW.movement_date, CURRENT_DATE), 'YYYY-MM-DD') || '-' || pre;
PERFORM pg_advisory_xact_lock(hashtext(NEW.workspace_id::text || base));
candidate := base;
WHILE EXISTS (SELECT 1 FROM public.production_batches WHERE workspace_id = NEW.workspace_id AND code = candidate) LOOP
  n := n + 1; candidate := base || '-' || n;
END LOOP;
NEW.code := candidate;
RETURN NEW;
END $function$;

ALTER TABLE public.production_batches DISABLE TRIGGER USER;
DELETE FROM public.production_movements WHERE id IS NOT NULL;
DELETE FROM public.production_batches WHERE id IS NOT NULL;
ALTER TABLE public.production_batches ENABLE TRIGGER USER;