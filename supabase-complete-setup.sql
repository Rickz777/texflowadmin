-- TexFlow Admin — instalação em um projeto Supabase NOVO e vazio.
-- Esquema e funções conferidos no Lovable Cloud em 12/12/2026.
-- NÃO é uma migração do Cloud nem um backup de dados/contas.
-- Execute uma vez no SQL Editor do SEU projeto independente.
-- Não execute os SQL históricos em seguida: eles incluem um reset de estoque.
-- O Super Admin é provisionado separadamente, conforme DEPLOY.md.

BEGIN;
SET LOCAL search_path = public, pg_catalog;

DO $setup$
BEGIN
  IF to_regclass('auth.users') IS NULL THEN
    RAISE EXCEPTION 'Este instalador exige um projeto Supabase com Auth disponível.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename IN
    ('profiles','production_workspaces','user_roles','platform_admins',
     'workspace_invites','production_batches','production_movements')) THEN
    RAISE EXCEPTION 'Instalação interrompida: já existem tabelas do TexFlow. Use um projeto novo; nenhum dado foi apagado.';
  END IF;
END $setup$;

-- 1. Tabelas e restrições atuais (sem empresas, usuários ou lotes de exemplo).
CREATE TABLE public.profiles (
  id uuid NOT NULL,
  display_name text DEFAULT ''::text NOT NULL,
  avatar_url text DEFAULT ''::text NOT NULL,
  CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT profiles_pkey PRIMARY KEY (id)
);

CREATE TABLE public.production_workspaces (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  name text DEFAULT 'Minha malharia'::text NOT NULL,
  logo text,
  loss_limit numeric(5,2) DEFAULT 4 NOT NULL,
  logo_scale numeric(4,2) DEFAULT 1 NOT NULL,
  logo_align text DEFAULT 'center'::text NOT NULL,
  CONSTRAINT production_workspaces_logo_align_check CHECK ((logo_align = ANY (ARRAY['left'::text, 'center'::text, 'right'::text]))),
  CONSTRAINT production_workspaces_logo_check CHECK (((logo IS NULL) OR ((length(logo) <= 400000) AND (logo ~ '^data:image/(png|jpeg|webp|svg\+xml);base64,'::text)))),
  CONSTRAINT production_workspaces_loss_limit_range CHECK (((loss_limit > (0)::numeric) AND (loss_limit <= (100)::numeric))),
  CONSTRAINT production_workspaces_pkey PRIMARY KEY (id),
  CONSTRAINT workspaces_logo_scale_check CHECK (((logo_scale >= 0.5) AND (logo_scale <= (2)::numeric)))
);

CREATE TABLE public.user_roles (
  user_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  role text NOT NULL,
  email text DEFAULT ''::text NOT NULL,
  CONSTRAINT user_roles_pkey PRIMARY KEY (user_id, workspace_id),
  CONSTRAINT user_roles_role_check CHECK ((role = ANY (ARRAY['admin'::text, 'viewer'::text]))),
  CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT user_roles_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES production_workspaces(id)
);

CREATE TABLE public.platform_admins (
  user_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT platform_admins_pkey PRIMARY KEY (user_id),
  CONSTRAINT platform_admins_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE TABLE public.workspace_invites (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  workspace_id uuid NOT NULL,
  email text NOT NULL,
  role text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT workspace_invites_email_check CHECK (((email = lower(TRIM(BOTH FROM email))) AND (POSITION(('@'::text) IN (email)) > 1))),
  CONSTRAINT workspace_invites_pkey PRIMARY KEY (id),
  CONSTRAINT workspace_invites_role_check CHECK ((role = ANY (ARRAY['admin'::text, 'viewer'::text]))),
  CONSTRAINT workspace_invites_workspace_id_email_key UNIQUE (workspace_id, email),
  CONSTRAINT workspace_invites_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES production_workspaces(id) ON DELETE CASCADE
);

CREATE TABLE public.production_batches (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  workspace_id uuid NOT NULL,
  code text NOT NULL,
  parent_id uuid,
  fabric text NOT NULL,
  partner text NOT NULL,
  stage text NOT NULL,
  status text NOT NULL,
  input numeric(14,3) NOT NULL,
  raw numeric(14,3) DEFAULT 0 NOT NULL,
  final numeric(14,3) DEFAULT 0 NOT NULL,
  balance numeric(14,3) DEFAULT 0 NOT NULL,
  nf_weight numeric(14,3) DEFAULT 0 NOT NULL,
  rolls integer DEFAULT 0 NOT NULL,
  color text DEFAULT 'Não informado'::text NOT NULL,
  nf text NOT NULL,
  movement_date date DEFAULT CURRENT_DATE NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  yarn_mix jsonb DEFAULT '[]'::jsonb NOT NULL,
  dispatched_rolls integer DEFAULT 0 NOT NULL,
  dispatched_kg numeric(14,3) DEFAULT 0 NOT NULL,
  rib_rolls integer DEFAULT 0 NOT NULL,
  rib_kg numeric(14,3) DEFAULT 0 NOT NULL,
  rib_dispatched_rolls integer DEFAULT 0 NOT NULL,
  rib_dispatched_kg numeric(14,3) DEFAULT 0 NOT NULL,
  CONSTRAINT production_batches_balance_check CHECK ((balance >= (0)::numeric)),
  CONSTRAINT production_batches_fabric_check CHECK (((length(TRIM(BOTH FROM fabric)) >= 2) AND (length(TRIM(BOTH FROM fabric)) <= 120))),
  CONSTRAINT production_batches_final_check CHECK ((final >= (0)::numeric)),
  CONSTRAINT production_batches_input_check CHECK ((input > (0)::numeric)),
  CONSTRAINT production_batches_nf_check CHECK ((length(TRIM(BOTH FROM nf)) > 0)),
  CONSTRAINT production_batches_nf_weight_check CHECK ((nf_weight >= (0)::numeric)),
  CONSTRAINT production_batches_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES production_batches(id),
  CONSTRAINT production_batches_pkey PRIMARY KEY (id),
  CONSTRAINT production_batches_raw_check CHECK ((raw >= (0)::numeric)),
  CONSTRAINT production_batches_rolls_check CHECK ((rolls >= 0)),
  CONSTRAINT production_batches_stage_check CHECK ((stage = ANY (ARRAY['Fio'::text, 'Tecelagem'::text, 'Tinturaria'::text, 'Estoque final'::text]))),
  CONSTRAINT production_batches_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES production_workspaces(id)
);

CREATE TABLE public.production_movements (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  workspace_id uuid NOT NULL,
  batch_id uuid NOT NULL,
  actor uuid NOT NULL,
  action text NOT NULL,
  nf text NOT NULL,
  before_data jsonb,
  after_data jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT production_movements_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES production_batches(id),
  CONSTRAINT production_movements_pkey PRIMARY KEY (id),
  CONSTRAINT production_movements_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES production_workspaces(id)
);

-- 2. Funções atuais. Não inclui claim_platform_owner.

CREATE OR REPLACE FUNCTION public.is_platform_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT EXISTS(SELECT 1 FROM public.platform_admins WHERE user_id=auth.uid()) $function$;

CREATE OR REPLACE FUNCTION public.is_workspace_admin(w uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND workspace_id=w AND role='admin') $function$;

CREATE OR REPLACE FUNCTION public.create_company(p_name text, p_admin_email text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE w uuid; BEGIN
IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Apenas o responsável pela plataforma cria empresas'; END IF;
IF length(trim(coalesce(p_name,''))) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'Informe o nome da empresa'; END IF;
INSERT INTO public.production_workspaces(name) VALUES (trim(p_name)) RETURNING id INTO w;
PERFORM public.invite_workspace_member(w, p_admin_email, 'admin');
RETURN w; END $function$;

CREATE OR REPLACE FUNCTION public.create_production_profile()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ BEGIN INSERT INTO public.profiles(id,display_name) VALUES(NEW.id,coalesce(NEW.raw_user_meta_data->>'display_name','')); RETURN NEW; END $function$;

CREATE OR REPLACE FUNCTION public.dispatch_rolls_to_cut(p_batch_id uuid, p_rolls integer, p_cut text, p_date date)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE b public.production_batches; left_rolls int; left_kg numeric; amount numeric; before jsonb;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT * INTO b FROM public.production_batches WHERE id=p_batch_id FOR UPDATE;
IF b.id IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND workspace_id=b.workspace_id AND role='admin') THEN RAISE EXCEPTION 'Apenas administradores movimentam estoque'; END IF;
IF b.stage<>'Estoque final' OR b.status<>'Disponível no Estoque' THEN RAISE EXCEPTION 'Este lote não está disponível no estoque.'; END IF;
IF coalesce(trim(p_cut),'')='' OR length(p_cut)>200 THEN RAISE EXCEPTION 'Informe o corte de destino.'; END IF;
IF p_date IS NULL OR p_date<b.movement_date THEN RAISE EXCEPTION 'A data não pode anteceder a entrada no estoque.'; END IF;
left_rolls:=b.rolls-b.dispatched_rolls; left_kg:=b.final-b.dispatched_kg;
IF p_rolls IS NULL OR p_rolls<=0 OR p_rolls>left_rolls THEN RAISE EXCEPTION 'Restam apenas % rolos neste lote.', left_rolls; END IF;
amount:=CASE WHEN p_rolls=left_rolls THEN left_kg ELSE round(left_kg*p_rolls/left_rolls,3) END;
before:=to_jsonb(b);
UPDATE public.production_batches SET dispatched_rolls=dispatched_rolls+p_rolls, dispatched_kg=dispatched_kg+amount WHERE id=b.id;
INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data)
VALUES(b.workspace_id,b.id,auth.uid(),'cut',trim(p_cut),before,jsonb_build_object('rolls',p_rolls,'weight',amount,'cut',trim(p_cut),'date',p_date));
RETURN amount;
END $function$;

CREATE OR REPLACE FUNCTION public.dispatch_rolls_with_rib(p_batch_id uuid, p_rolls integer, p_rib_rolls integer, p_cut text, p_date date)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE b public.production_batches; mr int; mk numeric; rr int; rk numeric; a numeric := 0; ra numeric := 0; before jsonb;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT * INTO b FROM public.production_batches WHERE id=p_batch_id FOR UPDATE;
IF b.id IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND workspace_id=b.workspace_id AND role='admin') THEN RAISE EXCEPTION 'Apenas administradores movimentam estoque'; END IF;
IF b.stage<>'Estoque final' OR b.status<>'Disponível no Estoque' THEN RAISE EXCEPTION 'Este lote não está disponível no estoque.'; END IF;
IF coalesce(trim(p_cut),'')='' OR length(p_cut)>200 THEN RAISE EXCEPTION 'Informe o corte de destino.'; END IF;
IF p_date IS NULL OR p_date<b.movement_date THEN RAISE EXCEPTION 'A data não pode anteceder a entrada no estoque.'; END IF;
p_rolls:=coalesce(p_rolls,0); p_rib_rolls:=coalesce(p_rib_rolls,0);
mr:=b.rolls-b.dispatched_rolls; rr:=b.rib_rolls-b.rib_dispatched_rolls;
rk:=b.rib_kg-b.rib_dispatched_kg; mk:=(b.final-b.dispatched_kg)-rk;
IF p_rolls<0 OR p_rib_rolls<0 OR p_rolls+p_rib_rolls=0 THEN RAISE EXCEPTION 'Informe a quantidade de rolos.'; END IF;
IF p_rolls>mr THEN RAISE EXCEPTION 'Restam apenas % rolos de malha neste lote.', mr; END IF;
IF p_rib_rolls>rr THEN RAISE EXCEPTION 'Restam apenas % rolos de ribana neste lote.', rr; END IF;
IF p_rolls>0 THEN a:=CASE WHEN p_rolls=mr THEN mk ELSE round(mk*p_rolls/mr,3) END; END IF;
IF p_rib_rolls>0 THEN ra:=CASE WHEN p_rib_rolls=rr THEN rk ELSE round(rk*p_rib_rolls/rr,3) END; END IF;
before:=to_jsonb(b);
UPDATE public.production_batches SET dispatched_rolls=dispatched_rolls+p_rolls, dispatched_kg=dispatched_kg+a+ra, rib_dispatched_rolls=rib_dispatched_rolls+p_rib_rolls, rib_dispatched_kg=rib_dispatched_kg+ra WHERE id=b.id;
INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data)
VALUES(b.workspace_id,b.id,auth.uid(),'cut',trim(p_cut),before,jsonb_build_object('rolls',p_rolls,'ribRolls',p_rib_rolls,'weight',a+ra,'dispatched_kg',b.dispatched_kg+a+ra,'cut',trim(p_cut),'date',p_date));
RETURN a+ra;
END $function$;

CREATE OR REPLACE FUNCTION public.edit_production_batch(p_batch_id uuid, p_data jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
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

CREATE OR REPLACE FUNCTION public.guard_dispatched_batch()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
IF TG_OP='DELETE' THEN
  IF OLD.dispatched_rolls>0 OR OLD.rib_dispatched_rolls>0 THEN RAISE EXCEPTION 'Este lote já teve rolos baixados para corte e não pode ser excluído.'; END IF;
  RETURN OLD;
END IF;
IF (OLD.dispatched_rolls>0 OR OLD.rib_dispatched_rolls>0) AND (NEW.stage<>OLD.stage OR NEW.final<>OLD.final OR NEW.rolls<>OLD.rolls OR NEW.rib_rolls<>OLD.rib_rolls OR NEW.rib_kg<>OLD.rib_kg) THEN
  RAISE EXCEPTION 'Este lote já teve rolos baixados para corte; peso, rolos e etapa não podem mudar.';
END IF;
RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.initialize_production_workspace()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE e text; w uuid; BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT lower(email) INTO e FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL;
IF e IS NOT NULL THEN
  INSERT INTO public.user_roles(user_id,workspace_id,role,email) SELECT auth.uid(),i.workspace_id,i.role,e FROM public.workspace_invites i WHERE i.email=e ON CONFLICT (user_id,workspace_id) DO NOTHING;
  DELETE FROM public.workspace_invites WHERE email=e;
  UPDATE public.user_roles SET email=e WHERE user_id=auth.uid() AND email='';
END IF;
SELECT workspace_id INTO w FROM public.user_roles WHERE user_id=auth.uid() ORDER BY (role='admin') DESC LIMIT 1;
RETURN w; END $function$;

CREATE OR REPLACE FUNCTION public.invite_workspace_member(p_workspace uuid, p_email text, p_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE e text := lower(trim(p_email)); u uuid; BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
IF NOT (public.is_platform_admin() OR public.is_workspace_admin(p_workspace)) THEN RAISE EXCEPTION 'Sem permissão para gerenciar esta empresa'; END IF;
IF p_role NOT IN ('admin','viewer') THEN RAISE EXCEPTION 'Perfil inválido'; END IF;
IF e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'E-mail inválido'; END IF;
SELECT id INTO u FROM auth.users WHERE lower(email)=e AND email_confirmed_at IS NOT NULL;
IF u IS NOT NULL THEN
  INSERT INTO public.user_roles(user_id,workspace_id,role,email) VALUES (u,p_workspace,p_role,e) ON CONFLICT (user_id,workspace_id) DO UPDATE SET role=EXCLUDED.role, email=EXCLUDED.email;
  DELETE FROM public.workspace_invites WHERE workspace_id=p_workspace AND email=e;
ELSE
  INSERT INTO public.workspace_invites(workspace_id,email,role) VALUES (p_workspace,e,p_role) ON CONFLICT (workspace_id,email) DO UPDATE SET role=EXCLUDED.role;
END IF; END $function$;

CREATE OR REPLACE FUNCTION public.move_production_batch(p_action text, p_batch_id uuid, p_data jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE b public.production_batches; old_b jsonb; w uuid; result_id uuid; amount numeric; raw_weight numeric; roll_count integer; real_weight numeric; mdate date; invoice text; BEGIN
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
RETURN result_id; END $function$;

CREATE OR REPLACE FUNCTION public.move_production_batch_rib(p_action text, p_batch_id uuid, p_data jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE id uuid; rr int := coalesce((p_data->>'ribRolls')::int,0); rk numeric := coalesce((p_data->>'ribKg')::numeric,0); fin numeric;
BEGIN
IF rr<0 OR rk<0 OR (rr>0)<>(rk>0) THEN RAISE EXCEPTION 'Informe rolos e kg da ribana.'; END IF;
IF (rr>0) AND p_action<>'warehouse' THEN RAISE EXCEPTION 'Ribana só é registrada no recebimento do barracão.'; END IF;
id := public.move_production_batch(p_action,p_batch_id,p_data);
IF rr>0 THEN
  SELECT final INTO fin FROM public.production_batches WHERE production_batches.id=p_batch_id;
  IF rk>=fin THEN RAISE EXCEPTION 'O peso da ribana deve ser menor que o peso total.'; END IF;
  UPDATE public.production_batches SET rib_rolls=rr, rib_kg=round(rk,3) WHERE production_batches.id=p_batch_id;
END IF;
RETURN id;
END $function$;

CREATE OR REPLACE FUNCTION public.platform_has_owner()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT EXISTS(SELECT 1 FROM public.platform_admins) $function$;

CREATE OR REPLACE FUNCTION public.receive_yarn_entries(p_items jsonb, p_partner text, p_nf text, p_date date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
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

CREATE OR REPLACE FUNCTION public.receive_yarn_into_weaving(p_items jsonb, p_supplier text, p_nf text, p_date date, p_partner text, p_fabric text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE w uuid; it jsonb; amount numeric; fab text; new_id uuid; total numeric := 0; mix jsonb := '[]'::jsonb; result_id uuid; c text;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT workspace_id INTO w FROM public.user_roles WHERE user_id=auth.uid() AND role='admin' LIMIT 1;
IF w IS NULL THEN RAISE EXCEPTION 'Apenas administradores movimentam estoque'; END IF;
IF coalesce(trim(p_nf),'')='' THEN RAISE EXCEPTION 'Informe a nota fiscal'; END IF;
IF coalesce(trim(p_supplier),'')='' THEN RAISE EXCEPTION 'Informe o fornecedor do fio'; END IF;
IF coalesce(trim(p_partner),'')='' THEN RAISE EXCEPTION 'Informe a tecelagem'; END IF;
IF p_fabric IS NULL OR length(trim(p_fabric)) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'Informe o tecido (2 a 80 letras)'; END IF;
IF p_date IS NULL THEN RAISE EXCEPTION 'Informe a data'; END IF;
IF jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Adicione de 1 a 20 fios'; END IF;
FOR it IN SELECT * FROM jsonb_array_elements(p_items) LOOP
  amount:=(it->>'weight')::numeric; fab:=trim(it->>'fabric');
  IF amount IS NULL OR amount<=0 OR amount>99999999999.999 THEN RAISE EXCEPTION 'Informe um peso válido'; END IF;
  IF fab IS NULL OR length(fab)<2 OR length(fab)>80 THEN RAISE EXCEPTION 'Informe o nome do fio (2 a 80 letras)'; END IF;
  INSERT INTO public.production_batches(workspace_id,code,fabric,partner,stage,status,input,balance,nf,movement_date)
  VALUES(w,'LT-'||substr(gen_random_uuid()::text,1,8),fab,trim(p_supplier),'Fio','Entrada direta',amount,0,trim(p_nf),p_date) RETURNING id, code INTO new_id, c;
  INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data)
  SELECT w,new_id,auth.uid(),'entry',trim(p_nf),NULL,to_jsonb(t) FROM public.production_batches t WHERE t.id=new_id;
  total:=total+amount;
  mix:=mix||jsonb_build_object('batchId',new_id,'code',c,'yarn',fab,'nf',trim(p_nf),'weight',amount);
END LOOP;
INSERT INTO public.production_batches(workspace_id,code,fabric,partner,stage,status,input,nf,movement_date,yarn_mix)
VALUES(w,'TC',trim(p_fabric),trim(p_partner),'Tecelagem','Em Produção',total,trim(p_nf),p_date,mix) RETURNING id INTO result_id;
INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data)
SELECT w,result_id,auth.uid(),'weaving',t.nf,mix,to_jsonb(t) FROM public.production_batches t WHERE t.id=result_id;
RETURN result_id; END $function$;

CREATE OR REPLACE FUNCTION public.remove_workspace_member(p_workspace uuid, p_email text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE e text := lower(trim(p_email)); BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
IF NOT (public.is_platform_admin() OR public.is_workspace_admin(p_workspace)) THEN RAISE EXCEPTION 'Sem permissão para gerenciar esta empresa'; END IF;
IF EXISTS(SELECT 1 FROM public.user_roles WHERE workspace_id=p_workspace AND email=e AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Você não pode remover o próprio acesso'; END IF;
DELETE FROM public.workspace_invites WHERE workspace_id=p_workspace AND email=e;
DELETE FROM public.user_roles WHERE workspace_id=p_workspace AND email=e; END $function$;

CREATE OR REPLACE FUNCTION public.reverse_cut_dispatch(p_movement_id uuid)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE m public.production_movements; b public.production_batches; pr int; prr int; ra numeric := 0; w numeric; bd jsonb; avail_rr int; avail_rk numeric;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT * INTO m FROM public.production_movements WHERE id=p_movement_id;
IF m.id IS NULL OR m.action<>'cut' THEN RAISE EXCEPTION 'Saída para corte não encontrada.'; END IF;
SELECT * INTO b FROM public.production_batches WHERE id=m.batch_id FOR UPDATE;
IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND workspace_id=b.workspace_id AND role='admin') THEN RAISE EXCEPTION 'Apenas administradores podem estornar'; END IF;
IF EXISTS (SELECT 1 FROM public.production_movements WHERE action='cut_undo' AND after_data->>'reverses'=m.id::text) THEN RAISE EXCEPTION 'Esta saída já foi estornada.'; END IF;
bd := m.before_data;
pr := coalesce((m.after_data->>'rolls')::int,0); prr := coalesce((m.after_data->>'ribRolls')::int,0);
w := round(coalesce((m.after_data->'dispatched_kg')::numeric,0) - coalesce((bd->>'dispatched_kg')::numeric,0),3);
IF prr>0 THEN
  avail_rr := coalesce((bd->>'rib_rolls')::int,0)-coalesce((bd->>'rib_dispatched_rolls')::int,0);
  avail_rk := coalesce((bd->>'rib_kg')::numeric,0)-coalesce((bd->>'rib_dispatched_kg')::numeric,0);
  ra := CASE WHEN prr=avail_rr THEN avail_rk ELSE round(avail_rk*prr/avail_rr,3) END;
END IF;
IF pr>b.dispatched_rolls OR prr>b.rib_dispatched_rolls OR w>b.dispatched_kg THEN RAISE EXCEPTION 'Não foi possível estornar: saldo inconsistente.'; END IF;
UPDATE public.production_batches SET dispatched_rolls=dispatched_rolls-pr, dispatched_kg=greatest(dispatched_kg-w,0), rib_dispatched_rolls=rib_dispatched_rolls-prr, rib_dispatched_kg=greatest(rib_dispatched_kg-ra,0) WHERE id=b.id;
INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data)
VALUES(b.workspace_id,b.id,auth.uid(),'cut_undo',m.nf,to_jsonb(b),jsonb_build_object('reverses',m.id,'rolls',pr,'ribRolls',prr,'weight',w));
RETURN w;
END $function$;

CREATE OR REPLACE FUNCTION public.send_yarn_mix_to_weaving(p_items jsonb, p_partner text, p_date date, p_fabric text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE w uuid; item jsonb; b public.production_batches; amount numeric; total numeric := 0; mix jsonb := '[]'::jsonb; nfs text[] := '{}'; result_id uuid;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT workspace_id INTO w FROM public.user_roles WHERE user_id=auth.uid() AND role='admin' LIMIT 1;
IF w IS NULL THEN RAISE EXCEPTION 'Apenas administradores movimentam estoque'; END IF;
IF coalesce(trim(p_partner),'')='' THEN RAISE EXCEPTION 'Informe a tecelagem'; END IF;
IF p_fabric IS NULL OR length(trim(p_fabric)) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'Informe o tecido (2 a 80 letras)'; END IF;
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
VALUES(w,'TC',trim(p_fabric),trim(p_partner),'Tecelagem','Em Produção',total,array_to_string(ARRAY(SELECT DISTINCT unnest(nfs)),' + '),p_date,mix) RETURNING id INTO result_id;
INSERT INTO public.production_movements(workspace_id,batch_id,actor,action,nf,before_data,after_data) SELECT w,result_id,auth.uid(),'weaving',t.nf,mix,to_jsonb(t) FROM public.production_batches t WHERE t.id=result_id;
RETURN result_id; END $function$;

CREATE OR REPLACE FUNCTION public.set_company_logo(p_workspace uuid, p_logo text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT (public.is_workspace_admin(p_workspace) OR public.is_platform_admin()) THEN RAISE EXCEPTION 'Apenas administradores podem alterar o logotipo.'; END IF;
  UPDATE public.production_workspaces SET logo = NULLIF(p_logo,'') WHERE id = p_workspace;
END $function$;

CREATE OR REPLACE FUNCTION public.set_company_logo(p_workspace uuid, p_logo text, p_scale numeric DEFAULT 1, p_align text DEFAULT 'center'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not (public.is_workspace_admin(p_workspace) or public.is_platform_admin()) then
    raise exception 'Sem permissão para alterar o logotipo.';
  end if;
  if p_scale < 0.5 or p_scale > 2 then
    raise exception 'Escala deve ficar entre 0.5 e 2.';
  end if;
  if p_align not in ('left','center','right') then
    raise exception 'Alinhamento inválido.';
  end if;
  update public.production_workspaces
     set logo = p_logo, logo_scale = p_scale, logo_align = p_align
   where id = p_workspace;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_company_loss_limit(p_workspace uuid, p_limit numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
  IF NOT (public.is_workspace_admin(p_workspace) OR public.is_platform_admin()) THEN RAISE EXCEPTION 'Apenas administradores alteram a tolerância'; END IF;
  IF p_limit IS NULL OR p_limit <= 0 OR p_limit > 100 THEN RAISE EXCEPTION 'Informe uma tolerância entre 0,01%% e 100%%'; END IF;
  UPDATE public.production_workspaces SET loss_limit = round(p_limit, 2) WHERE id = p_workspace;
END $function$;

CREATE OR REPLACE FUNCTION public.set_readable_lot_code()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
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

CREATE OR REPLACE FUNCTION public.undo_production_batch(p_batch_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE w uuid; b public.production_batches; it jsonb; m public.production_movements; p jsonb;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT workspace_id INTO w FROM public.user_roles WHERE user_id=auth.uid() AND role='admin' LIMIT 1;
IF w IS NULL THEN RAISE EXCEPTION 'Apenas administradores alteram lotes'; END IF;
SELECT * INTO b FROM public.production_batches WHERE id=p_batch_id AND workspace_id=w FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Lote não encontrado'; END IF;
IF b.stage='Fio' THEN
  IF b.balance<>b.input OR EXISTS (SELECT 1 FROM public.production_batches c WHERE c.workspace_id=w AND (c.parent_id=b.id OR c.yarn_mix @> jsonb_build_array(jsonb_build_object('batchId',b.id)))) THEN
    RAISE EXCEPTION 'Este fio já foi usado em uma remessa para a tecelagem. Desfaça a remessa antes de excluir.';
  END IF;
  DELETE FROM public.production_movements WHERE batch_id=b.id;
  DELETE FROM public.production_batches WHERE id=b.id;
ELSIF b.stage='Tecelagem' THEN
  IF jsonb_array_length(b.yarn_mix)>0 THEN
    FOR it IN SELECT * FROM jsonb_array_elements(b.yarn_mix) ORDER BY value->>'batchId' LOOP
      UPDATE public.production_batches SET balance=balance+(it->>'weight')::numeric WHERE id=(it->>'batchId')::uuid AND workspace_id=w AND stage='Fio' AND status<>'Entrada direta';
    END LOOP;
  ELSIF b.parent_id IS NOT NULL THEN
    UPDATE public.production_batches SET balance=balance+b.input WHERE id=b.parent_id AND workspace_id=w AND stage='Fio';
  END IF;
  DELETE FROM public.production_movements WHERE batch_id=b.id;
  DELETE FROM public.production_batches WHERE id=b.id;
  DELETE FROM public.production_movements WHERE batch_id IN (SELECT id FROM public.production_batches WHERE workspace_id=w AND stage='Fio' AND status='Entrada direta' AND id IN (SELECT (x->>'batchId')::uuid FROM jsonb_array_elements(b.yarn_mix) x));
  DELETE FROM public.production_batches WHERE workspace_id=w AND stage='Fio' AND status='Entrada direta' AND id IN (SELECT (x->>'batchId')::uuid FROM jsonb_array_elements(b.yarn_mix) x);
ELSE
  SELECT * INTO m FROM public.production_movements WHERE batch_id=b.id AND action IN ('dyeing','warehouse','weigh') AND before_data IS NOT NULL ORDER BY created_at DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não há etapa anterior registrada para desfazer'; END IF;
  p:=m.before_data;
  UPDATE public.production_batches SET stage=p->>'stage',status=p->>'status',raw=(p->>'raw')::numeric,final=(p->>'final')::numeric,nf_weight=(p->>'nf_weight')::numeric,rolls=(p->>'rolls')::integer,fabric=p->>'fabric',partner=p->>'partner',color=p->>'color',nf=p->>'nf',movement_date=(p->>'movement_date')::date WHERE id=b.id;
  DELETE FROM public.production_movements WHERE batch_id=b.id AND (id=m.id OR (action='edit' AND created_at>m.created_at));
END IF;
END $function$;

-- 3. Privilégios mínimos. Escritas de produção passam pelas funções autenticadas.
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;
ALTER TABLE public.production_workspaces ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.production_workspaces FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.production_workspaces TO authenticated;
GRANT ALL ON TABLE public.production_workspaces TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.user_roles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.user_roles TO authenticated;
GRANT ALL ON TABLE public.user_roles TO service_role;
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_admins FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.platform_admins TO authenticated;
GRANT ALL ON TABLE public.platform_admins TO service_role;
ALTER TABLE public.workspace_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.workspace_invites FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.workspace_invites TO authenticated;
GRANT ALL ON TABLE public.workspace_invites TO service_role;
ALTER TABLE public.production_batches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.production_batches FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.production_batches TO authenticated;
GRANT ALL ON TABLE public.production_batches TO service_role;
ALTER TABLE public.production_movements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.production_movements FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.production_movements TO authenticated;
GRANT ALL ON TABLE public.production_movements TO service_role;
GRANT UPDATE ON TABLE public.profiles TO authenticated;

REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_workspace_admin(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_workspace_admin(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_company(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_company(text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_production_profile() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_production_profile() TO service_role;
REVOKE ALL ON FUNCTION public.dispatch_rolls_to_cut(uuid, integer, text, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_rolls_to_cut(uuid, integer, text, date) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.dispatch_rolls_with_rib(uuid, integer, integer, text, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_rolls_with_rib(uuid, integer, integer, text, date) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.edit_production_batch(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.edit_production_batch(uuid, jsonb) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.guard_dispatched_batch() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guard_dispatched_batch() TO service_role;
REVOKE ALL ON FUNCTION public.initialize_production_workspace() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.initialize_production_workspace() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.invite_workspace_member(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.invite_workspace_member(uuid, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.move_production_batch(text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.move_production_batch(text, uuid, jsonb) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.move_production_batch_rib(text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.move_production_batch_rib(text, uuid, jsonb) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.platform_has_owner() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.platform_has_owner() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.receive_yarn_entries(jsonb, text, text, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.receive_yarn_entries(jsonb, text, text, date) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.receive_yarn_into_weaving(jsonb, text, text, date, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.receive_yarn_into_weaving(jsonb, text, text, date, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.remove_workspace_member(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remove_workspace_member(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.reverse_cut_dispatch(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_cut_dispatch(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.send_yarn_mix_to_weaving(jsonb, text, date, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_yarn_mix_to_weaving(jsonb, text, date, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_company_logo(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_company_logo(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_company_logo(uuid, text, numeric, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_company_logo(uuid, text, numeric, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_company_loss_limit(uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_company_loss_limit(uuid, numeric) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_readable_lot_code() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_readable_lot_code() TO service_role;
REVOKE ALL ON FUNCTION public.undo_production_batch(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.undo_production_batch(uuid) TO authenticated, service_role;

-- 4. Políticas de leitura/edição equivalentes às atuais, isoladas por empresa.
CREATE POLICY own_profile_read ON public.profiles FOR SELECT TO authenticated USING (id=auth.uid());
CREATE POLICY own_profile_update ON public.profiles FOR UPDATE TO authenticated USING (id=auth.uid()) WITH CHECK (id=auth.uid());
CREATE POLICY own_platform_admin ON public.platform_admins FOR SELECT TO authenticated USING (user_id=auth.uid());
CREATE POLICY own_membership ON public.user_roles FOR SELECT TO authenticated USING (user_id=auth.uid());
CREATE POLICY workspace_admin_members ON public.user_roles FOR SELECT TO authenticated USING (public.is_workspace_admin(workspace_id) OR public.is_platform_admin());
CREATE POLICY workspace_read ON public.production_workspaces FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.workspace_id=id));
CREATE POLICY platform_workspace_read ON public.production_workspaces FOR SELECT TO authenticated USING (public.is_platform_admin());
CREATE POLICY invite_read ON public.workspace_invites FOR SELECT TO authenticated USING (public.is_workspace_admin(workspace_id) OR public.is_platform_admin());
CREATE POLICY batch_read ON public.production_batches FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.workspace_id=production_batches.workspace_id));
CREATE POLICY movement_read ON public.production_movements FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.workspace_id=production_movements.workspace_id));

-- 5. Gatilhos atuais.
CREATE TRIGGER production_profile_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.create_production_profile();
CREATE TRIGGER production_batches_readable_code BEFORE INSERT ON public.production_batches FOR EACH ROW EXECUTE FUNCTION public.set_readable_lot_code();
CREATE TRIGGER guard_dispatched_batch BEFORE DELETE OR UPDATE ON public.production_batches FOR EACH ROW EXECUTE FUNCTION public.guard_dispatched_batch();

COMMIT;

-- Confirmação de instalação: sete tabelas, todas com RLS habilitada.
SELECT c.relname AS tabela, c.relrowsecurity AS rls_ativa
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname IN
('profiles','production_workspaces','user_roles','platform_admins',
 'workspace_invites','production_batches','production_movements')
ORDER BY c.relname;
