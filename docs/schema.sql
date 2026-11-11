-- Trama: proposta de schema PostgreSQL / Lovable Cloud. NÃO aplicada.
-- Auth é gerenciado pelo provedor; nenhuma senha é armazenada neste schema.
CREATE TYPE public.app_role AS ENUM ('admin', 'viewer');
CREATE TYPE public.fabric_type AS ENUM ('algodao_fio_26', 'algodao_fio_30', 'suedine', 'peruana', 'moletom');
CREATE TYPE public.order_status AS ENUM ('sent', 'returned', 'cancelled');
CREATE TYPE public.movement_kind AS ENUM ('yarn_receipt', 'weaving_dispatch', 'weaving_return', 'dyeing_return', 'warehouse_receipt', 'correction', 'cancellation');

CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  loss_limit_percent numeric(7,3) NOT NULL DEFAULT 4 CHECK (loss_limit_percent >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.organizations TO authenticated;
GRANT ALL ON public.organizations TO service_role;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

-- Users / perfis: papel separado para prevenir escalada de privilégios.
CREATE TABLE public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.users TO authenticated;
GRANT ALL ON public.users TO service_role;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_profile_read ON public.users FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY own_profile_update ON public.users FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE TABLE public.user_roles (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  PRIMARY KEY (organization_id, user_id)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_membership ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE FUNCTION public.has_org_role(org uuid, required_role public.app_role DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.organization_id = org AND r.user_id = auth.uid() AND (required_role IS NULL OR r.role = required_role));
$$;
REVOKE ALL ON FUNCTION public.has_org_role(uuid, public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_org_role(uuid, public.app_role) TO authenticated;
CREATE POLICY org_read ON public.organizations FOR SELECT TO authenticated USING (public.has_org_role(id));
CREATE POLICY org_admin_update ON public.organizations FOR UPDATE TO authenticated USING (public.has_org_role(id, 'admin')) WITH CHECK (public.has_org_role(id, 'admin'));

-- Materials
CREATE TABLE public.materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  name text NOT NULL,
  fabric_type public.fabric_type NOT NULL,
  active boolean NOT NULL DEFAULT true,
  UNIQUE (organization_id, id), UNIQUE (organization_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.materials TO authenticated;
GRANT ALL ON public.materials TO service_role;
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
CREATE POLICY materials_read ON public.materials FOR SELECT TO authenticated USING (public.has_org_role(organization_id));
CREATE POLICY materials_write ON public.materials FOR ALL TO authenticated USING (public.has_org_role(organization_id, 'admin')) WITH CHECK (public.has_org_role(organization_id, 'admin'));

-- YarnStock: entrada de fio; o saldo é calculado, nunca duplicado no cadastro.
CREATE TABLE public.yarn_stock (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  material_id uuid NOT NULL,
  lot_code text NOT NULL,
  received_kg numeric(14,3) NOT NULL CHECK (received_kg > 0),
  entry_nf text NOT NULL CHECK (length(trim(entry_nf)) > 0),
  supplier text NOT NULL CHECK (length(trim(supplier)) > 0),
  received_on date NOT NULL,
  created_by uuid NOT NULL REFERENCES public.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id), UNIQUE (organization_id, lot_code),
  FOREIGN KEY (organization_id, material_id) REFERENCES public.materials(organization_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.yarn_stock TO authenticated;
GRANT ALL ON public.yarn_stock TO service_role;
ALTER TABLE public.yarn_stock ENABLE ROW LEVEL SECURITY;
CREATE POLICY yarn_read ON public.yarn_stock FOR SELECT TO authenticated USING (public.has_org_role(organization_id));
CREATE POLICY yarn_write ON public.yarn_stock FOR ALL TO authenticated USING (public.has_org_role(organization_id, 'admin')) WITH CHECK (public.has_org_role(organization_id, 'admin'));

-- WeavingOrders: um lote de fio pode ser enviado em diversas remessas.
CREATE TABLE public.weaving_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  yarn_stock_id uuid NOT NULL,
  sent_kg numeric(14,3) NOT NULL CHECK (sent_kg > 0),
  dispatch_nf text NOT NULL CHECK (length(trim(dispatch_nf)) > 0),
  weaving_partner text NOT NULL CHECK (length(trim(weaving_partner)) > 0),
  sent_on date NOT NULL,
  status public.order_status NOT NULL DEFAULT 'sent',
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, yarn_stock_id) REFERENCES public.yarn_stock(organization_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weaving_orders TO authenticated;
GRANT ALL ON public.weaving_orders TO service_role;
ALTER TABLE public.weaving_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY weaving_read ON public.weaving_orders FOR SELECT TO authenticated USING (public.has_org_role(organization_id));
CREATE POLICY weaving_write ON public.weaving_orders FOR ALL TO authenticated USING (public.has_org_role(organization_id, 'admin')) WITH CHECK (public.has_org_role(organization_id, 'admin'));

-- DyeingOrders: cada retorno parcial da tecelagem gera uma remessa distinta.
CREATE TABLE public.dyeing_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  weaving_order_id uuid NOT NULL,
  weaving_return_nf text NOT NULL CHECK (length(trim(weaving_return_nf)) > 0),
  dyeing_dispatch_nf text NOT NULL CHECK (length(trim(dyeing_dispatch_nf)) > 0),
  raw_rolls integer NOT NULL CHECK (raw_rolls > 0),
  raw_kg numeric(14,3) NOT NULL CHECK (raw_kg > 0),
  fabric_type public.fabric_type NOT NULL,
  dyeing_partner text NOT NULL CHECK (length(trim(dyeing_partner)) > 0),
  dispatched_on date NOT NULL,
  status public.order_status NOT NULL DEFAULT 'sent',
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, weaving_order_id) REFERENCES public.weaving_orders(organization_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dyeing_orders TO authenticated;
GRANT ALL ON public.dyeing_orders TO service_role;
ALTER TABLE public.dyeing_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY dyeing_read ON public.dyeing_orders FOR SELECT TO authenticated USING (public.has_org_role(organization_id));
CREATE POLICY dyeing_write ON public.dyeing_orders FOR ALL TO authenticated USING (public.has_org_role(organization_id, 'admin')) WITH CHECK (public.has_org_role(organization_id, 'admin'));

-- Retorno parcial: um beneficiamento pode gerar vários recebimentos / cores.
CREATE TABLE public.dyeing_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  dyeing_order_id uuid NOT NULL,
  return_nf text NOT NULL CHECK (length(trim(return_nf)) > 0),
  returned_rolls integer NOT NULL CHECK (returned_rolls > 0),
  returned_kg numeric(14,3) NOT NULL CHECK (returned_kg > 0),
  color text NOT NULL CHECK (length(trim(color)) > 0),
  article text NOT NULL CHECK (length(trim(article)) > 0),
  released_on date NOT NULL,
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, dyeing_order_id) REFERENCES public.dyeing_orders(organization_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dyeing_returns TO authenticated;
GRANT ALL ON public.dyeing_returns TO service_role;
ALTER TABLE public.dyeing_returns ENABLE ROW LEVEL SECURITY;
CREATE POLICY returns_read ON public.dyeing_returns FOR SELECT TO authenticated USING (public.has_org_role(organization_id));
CREATE POLICY returns_write ON public.dyeing_returns FOR ALL TO authenticated USING (public.has_org_role(organization_id, 'admin')) WITH CHECK (public.has_org_role(organization_id, 'admin'));

-- FabricStockRolls: recebimento físico agregado por lote / cor / artigo.
-- A contagem de rolos atende ao MVP; etiquetas individuais seriam uma tabela filha.
CREATE TABLE public.fabric_stock_rolls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  dyeing_return_id uuid NOT NULL,
  entry_nf text NOT NULL CHECK (length(trim(entry_nf)) > 0),
  fabric_type public.fabric_type NOT NULL,
  total_rolls integer NOT NULL CHECK (total_rolls > 0),
  scale_kg numeric(14,3) NOT NULL CHECK (scale_kg > 0),
  received_on date NOT NULL,
  UNIQUE (organization_id, id), UNIQUE (organization_id, dyeing_return_id),
  FOREIGN KEY (organization_id, dyeing_return_id) REFERENCES public.dyeing_returns(organization_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fabric_stock_rolls TO authenticated;
GRANT ALL ON public.fabric_stock_rolls TO service_role;
ALTER TABLE public.fabric_stock_rolls ENABLE ROW LEVEL SECURITY;
CREATE POLICY fabric_read ON public.fabric_stock_rolls FOR SELECT TO authenticated USING (public.has_org_role(organization_id));
CREATE POLICY fabric_write ON public.fabric_stock_rolls FOR ALL TO authenticated USING (public.has_org_role(organization_id, 'admin')) WITH CHECK (public.has_org_role(organization_id, 'admin'));

-- MovementAudit: apenas leitura para clientes; escrita por trigger transacional.
CREATE TABLE public.movement_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  actor_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  kind public.movement_kind NOT NULL,
  entity_table text NOT NULL,
  entity_id uuid NOT NULL,
  nf_number text NOT NULL CHECK (length(trim(nf_number)) > 0),
  before_data jsonb,
  after_data jsonb,
  reason text,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.movement_audit TO authenticated;
GRANT ALL ON public.movement_audit TO service_role;
ALTER TABLE public.movement_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY audit_read ON public.movement_audit FOR SELECT TO authenticated USING (public.has_org_role(organization_id));

CREATE INDEX yarn_org_material ON public.yarn_stock(organization_id, material_id);
CREATE INDEX weaving_org_origin ON public.weaving_orders(organization_id, yarn_stock_id);
CREATE INDEX dyeing_org_origin ON public.dyeing_orders(organization_id, weaving_order_id);
CREATE INDEX returns_org_origin ON public.dyeing_returns(organization_id, dyeing_order_id);
CREATE INDEX fabric_org_type ON public.fabric_stock_rolls(organization_id, fabric_type);
CREATE INDEX audit_org_time ON public.movement_audit(organization_id, occurred_at DESC);

-- Próxima implementação: funções transacionais / triggers para bloquear saldo,
-- validar sequência, computar retornos parciais e gravar auditoria automaticamente.
-- Este DDL é uma proposta, não uma migração pronta para operação de estoque.
