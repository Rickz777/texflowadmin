CREATE TABLE public.profiles (id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, display_name text NOT NULL DEFAULT '', avatar_url text NOT NULL DEFAULT '');
GRANT SELECT, UPDATE ON public.profiles TO authenticated; GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_profile_read ON public.profiles FOR SELECT TO authenticated USING (id=auth.uid());
CREATE POLICY own_profile_update ON public.profiles FOR UPDATE TO authenticated USING (id=auth.uid()) WITH CHECK (id=auth.uid());
CREATE FUNCTION public.create_production_profile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN INSERT INTO public.profiles(id,display_name) VALUES(NEW.id,coalesce(NEW.raw_user_meta_data->>'display_name','')); RETURN NEW; END $$;
CREATE TRIGGER production_profile_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.create_production_profile();
CREATE TABLE public.production_workspaces (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL DEFAULT 'Minha malharia');
GRANT SELECT ON public.production_workspaces TO authenticated; GRANT ALL ON public.production_workspaces TO service_role;
ALTER TABLE public.production_workspaces ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.user_roles (user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE, workspace_id uuid REFERENCES public.production_workspaces(id), role text NOT NULL CHECK(role IN ('admin','viewer')), PRIMARY KEY(user_id,workspace_id));
GRANT SELECT ON public.user_roles TO authenticated; GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_membership ON public.user_roles FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY workspace_read ON public.production_workspaces FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.workspace_id=id));
CREATE TABLE public.production_batches (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES public.production_workspaces(id), code text NOT NULL, parent_id uuid REFERENCES public.production_batches(id), fabric text NOT NULL CHECK(fabric IN ('Algodão fio 26','Algodão fio 30','Suedine','Peruana','Moletom')), partner text NOT NULL, stage text NOT NULL CHECK(stage IN ('Fio','Tecelagem','Tinturaria','Estoque final')), status text NOT NULL, input numeric(14,3) NOT NULL CHECK(input>0), raw numeric(14,3) NOT NULL DEFAULT 0 CHECK(raw>=0), final numeric(14,3) NOT NULL DEFAULT 0 CHECK(final>=0), balance numeric(14,3) NOT NULL DEFAULT 0 CHECK(balance>=0), nf_weight numeric(14,3) NOT NULL DEFAULT 0 CHECK(nf_weight>=0), rolls integer NOT NULL DEFAULT 0 CHECK(rolls>=0), color text NOT NULL DEFAULT 'Não informado', nf text NOT NULL CHECK(length(trim(nf))>0), movement_date date NOT NULL DEFAULT CURRENT_DATE, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.production_batches TO authenticated; GRANT ALL ON public.production_batches TO service_role;
ALTER TABLE public.production_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY batch_read ON public.production_batches FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.workspace_id=production_batches.workspace_id));
CREATE TABLE public.production_movements (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES public.production_workspaces(id), batch_id uuid NOT NULL REFERENCES public.production_batches(id), actor uuid NOT NULL, action text NOT NULL, nf text NOT NULL, before_data jsonb, after_data jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.production_movements TO authenticated; GRANT ALL ON public.production_movements TO service_role;
ALTER TABLE public.production_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY movement_read ON public.production_movements FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.workspace_id=production_movements.workspace_id));
CREATE FUNCTION public.initialize_production_workspace() RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE w uuid; BEGIN IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF; PERFORM pg_advisory_xact_lock(hashtext(auth.uid()::text)); SELECT workspace_id INTO w FROM public.user_roles WHERE user_id=auth.uid() LIMIT 1; IF w IS NULL THEN INSERT INTO public.production_workspaces DEFAULT VALUES RETURNING id INTO w; INSERT INTO public.user_roles VALUES(auth.uid(),w,'admin'); END IF; RETURN w; END $$;
REVOKE ALL ON FUNCTION public.initialize_production_workspace() FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.initialize_production_workspace() TO authenticated;
CREATE FUNCTION public.move_production_batch(p_action text,p_batch_id uuid,p_data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE b public.production_batches; old_b jsonb; w uuid; result_id uuid; amount numeric; raw_weight numeric; roll_count integer; mdate date; invoice text; BEGIN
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
UPDATE public.production_batches SET stage='Tinturaria',status='Em Tingimento',raw=amount,rolls=roll_count,fabric=p_data->>'fabric',partner=trim(p_data->>'partner'),nf=invoice,movement_date=mdate WHERE id=b.id;
ELSIF p_action='warehouse' THEN
IF b.stage<>'Tinturaria' THEN RAISE EXCEPTION 'Etapa inválida'; END IF;
UPDATE public.production_batches SET stage='Estoque final',status='Aguardando Pesagem',nf_weight=amount,final=0,rolls=roll_count,nf=invoice,movement_date=mdate WHERE id=b.id;
ELSE
IF b.stage<>'Estoque final' OR b.status<>'Aguardando Pesagem' THEN RAISE EXCEPTION 'Lote já conferido ou etapa inválida'; END IF;
UPDATE public.production_batches SET status='Disponível no Estoque',final=amount,rolls=roll_count,nf=invoice,movement_date=mdate WHERE id=b.id;
END IF; result_id:=b.id;
ELSE RAISE EXCEPTION 'Operação inválida'; END IF;
END IF;
INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data) SELECT w,result_id,auth.uid(),p_action,invoice,old_b,to_jsonb(t) FROM public.production_batches t WHERE t.id=result_id;
RETURN result_id; END $$;
REVOKE ALL ON FUNCTION public.move_production_batch(text,uuid,jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.move_production_batch(text,uuid,jsonb) TO authenticated;