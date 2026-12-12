# TexFlow Admin — implantação independente

Guia para hospedar o código do GitHub na Vercel e usar um projeto **Supabase próprio**, separado do Lovable Cloud.

## 1. O que esta entrega faz

- `supabase-complete-setup.sql`: instala as **7 tabelas**, restrições, **23 funções**, políticas RLS, permissões e gatilhos atuais em um projeto novo.
- Este manual: configuração da Vercel, autenticação, Super Admin e troca de logo/favicon.
- Nenhum dos arquivos muda automaticamente a hospedagem ou o banco do app atual.

O SQL cria a estrutura **vazia**: não transfere empresas, estoque, histórico, logotipos, usuários ou senhas. Contas precisam ser cadastradas novamente. Uma transferência de dados existentes é um trabalho separado; não misture os IDs de contas antigas com contas novas.

**Não rode todos os arquivos de `drizzle/migrations/` para esta instalação.** O histórico contém uma limpeza de estoque antiga e não reúne sozinho todos os ajustes atuais do logotipo. Use exclusivamente o instalador consolidado em um banco novo. `docs/schema.sql` é a modelagem inicial, não este instalador.

## 2. Confira o GitHub

1. No painel Git deste projeto, confira a conexão e a branch sincronizada. A conexão não foi confirmada por esta entrega.
2. Abra o repositório no GitHub e confirme que `DEPLOY.md`, `supabase-complete-setup.sql`, `package.json`, `bun.lock`, `src/` e `public/` estão presentes na branch que será implantada.
3. Faça a preparação externa em uma cópia local ou em uma branch própria. Alterações na branch sincronizada também podem voltar para o Lovable.
4. Não envie senhas, chaves privadas nem arquivos locais com segredos para o GitHub.

## 3. Crie o banco próprio

No painel da sua conta **Supabase independente**:

1. Crie um projeto novo, preferencialmente na região mais próxima de quem usa o app. Guarde a senha do banco em um gerenciador de senhas.
2. Aguarde o projeto ficar disponível.
3. Abra o **SQL Editor**, crie uma consulta e cole **todo** o conteúdo de `supabase-complete-setup.sql`.
4. Execute uma vez. A consulta final deve listar 7 tabelas, todas com `rls_ativa = true`.
5. Confira que `production_workspaces`, `production_batches` e `production_movements` estão vazias. É esperado: você vai criar as empresas pelo app.

O arquivo usa uma transação e interrompe a instalação se encontrar tabelas do TexFlow já existentes, sem apagá-las. Não é um atualizador para banco em uso. Se houver um erro, corrija a causa e execute o arquivo completo novamente; se o editor mantiver uma transação abortada, execute `ROLLBACK;` primeiro. Não continue copiando apenas os trechos seguintes.

O serviço de autenticação, `auth.users`, os papéis `anon`, `authenticated` e `service_role` são fornecidos pelo Supabase. O instalador não recria essas estruturas. Os logotipos atuais são guardados na própria empresa como imagem codificada; não é necessário criar um bucket para eles.

### Segurança preservada

- Leitura de produção restrita à empresa vinculada à conta.
- Visualizadores não podem lançar, editar, dar baixa ou estornar.
- Escritas de produção passam por funções autenticadas, com validação de administrador e bloqueio das linhas nas operações de estoque.
- Não há função `claim_platform_owner` nem botão para assumir a plataforma.
- Apenas quem tem acesso administrativo ao SQL do projeto pode provisionar o Super Admin.

## 4. Configure a autenticação

Em **Authentication**, no seu projeto independente:

1. Mantenha o provedor de **e-mail/senha** habilitado.
2. Para produção, mantenha a confirmação de e-mail e configure um serviço SMTP adequado para confirmações e recuperação de senha. O envio padrão tem limites: confira os limites do seu plano antes de convidar a equipe.
3. A opção de cadastro público pode ficar habilitada: criar uma conta **não** dá acesso a nenhuma empresa. O responsável cria as empresas, e os administradores vinculam os membros.
4. Em **URL Configuration**, defina **Site URL** como a URL pública final do app.
5. Em **Redirect URLs**, adicione os endereços exatos abaixo, trocando o domínio de exemplo pelo seu:

```text
https://seu-dominio.example/auth
https://seu-dominio.example/reset-password
```

Se também usar o endereço `*.vercel.app` do projeto, inclua os dois caminhos nesse endereço. Para testar localmente, inclua `http://localhost:8080/auth` e `http://localhost:8080/reset-password`. Não libere um curinga para todos os projetos Vercel; prefira os endereços que você controla.

O app já usa `/auth` para confirmação/login e `/reset-password` para recuperação. Quando mudar de domínio, atualize essas configurações novamente. Os domínios `.example` deste manual são exemplos, não endereços reais.

### Atenção ao botão Google

**Hoje o botão “Continuar com Google” usa a integração de autenticação do Lovable.** Trocar apenas as variáveis do banco não torna esse botão independente.

Na sua cópia externa, escolha uma das opções antes de entregar o app:

**Opção simples — apenas e-mail/senha:** em `src/components/production/auth-panel.tsx`, remova o botão “Continuar com Google”, a função `social` e o import de `lovable`. O restante do login usa o cliente do seu Supabase.

**Opção com Google próprio:** configure o provedor Google no Supabase, com credenciais da sua conta Google Cloud e o endereço de callback informado pelo seu projeto. Substitua a função `social` por:

```tsx
async function social(provider: 'google') {
  setBusy(true);
  setMessage('');
  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin + '/auth' },
    });
    if (error) throw error;
  } catch {
    setMessage('Não foi possível entrar. Tente novamente.');
  } finally {
    setBusy(false);
  }
}
```

Remova o import de `lovable` desse formulário. Faça um login Google real no endereço externo antes de considerar essa opção pronta. Essa troca está documentada, **não aplicada ao app atual**.

## 5. Variáveis de ambiente obrigatórias

Copie a **Project URL** e a **publishable key** do seu novo projeto Supabase. A URL é o endereço da API, não a conexão PostgreSQL.

Cadastre na Vercel estas quatro variáveis:

| Nome exato | Valor | Onde é usado |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Project URL do seu novo projeto | Navegador, incorporada na compilação |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key do seu novo projeto | Navegador, incorporada na compilação |
| `SUPABASE_URL` | A mesma Project URL | Funções do servidor |
| `SUPABASE_PUBLISHABLE_KEY` | A mesma publishable key | Verificação do login no servidor |

**As quatro são necessárias.** Configurar apenas as duas com `VITE_` pode permitir o login no navegador, mas fazer a leitura/gravação autenticada falhar no servidor.

Uma chave pública legada `anon` também pode ser usada, mantendo os **nomes de variáveis acima**. Nunca coloque uma chave `service_role`, `sb_secret_...` ou senha do banco em uma variável `VITE_`.

O fluxo atual de produção/equipe **não usa o cliente administrativo** de `client.server.ts`; não precisa de `SUPABASE_SERVICE_ROLE_KEY`, senha do banco ou `DATABASE_URL` na Vercel. Também não precisa copiar `LOVABLE_API_KEY`, `LOVABLE_CRON_SECRET` ou outras credenciais do Cloud.

Marque **Production** para a implantação principal. Para Preview, prefira outro projeto de testes, pois um Preview configurado com o banco de produção altera os mesmos dados. Variáveis públicas são incorporadas no build: depois de alterá-las, faça um novo deploy completo, sem reaproveitar uma compilação antiga.

Para desenvolvimento local, use `.env.local` com seus valores. O repositório pode conter `.env` com configuração pública do Cloud: não a reutilize como configuração do banco próprio. Na Vercel, os valores cadastrados para o ambiente devem substituir os antigos. Não versione `.env.local` nem seus segredos.

## 6. Configure o destino Vercel

O projeto é **TanStack Start com SSR e funções do servidor**, não um site Vite somente estático. Ele utiliza `@lovable.dev/vite-tanstack-config` e Nitro. O pacote de configuração pode ser usado fora do Lovable; não precisa reescrever o app para Next.js.

Na sua cópia externa, acrescente `nitro: { preset: 'vercel' }` ao `vite.config.ts`, preservando a entrada do servidor:

```ts
import { defineConfig } from '@lovable.dev/vite-tanstack-config';

export default defineConfig({
  nitro: { preset: 'vercel' },
  tanstackStart: {
    server: { entry: 'server' },
  },
});
```

Não acrescente outro plugin Nitro ou TanStack: o pacote já fornece ambos. Não configure `vercel-static`, não publique somente `dist/client` e não adicione um redirecionamento geral para `index.html`: isso quebra as funções do servidor.

Recomendação para uma compilação/runtime previsível: use **Node.js 24.x** na Vercel e declare em `package.json`, preservando os demais campos:

```json
"engines": { "node": "24.x" }
```

O preset também pode ser selecionado por `NITRO_PRESET=vercel` fora do Lovable. A configuração explícita acima evita depender da autodetecção. Não copie `LOVABLE_SANDBOX` ou `DEV_SERVER__PROJECT_PATH` para a Vercel: são variáveis do ambiente de edição. Dentro do Lovable, a plataforma mantém seu próprio destino de hospedagem.

### Importação na Vercel

1. Entre na sua conta Vercel e importe o repositório do GitHub.
2. Selecione a branch preparada para a implantação externa.
3. Confira:

| Configuração | Valor |
| --- | --- |
| Framework Preset | `Other`, caso não reconheça Nitro/TanStack automaticamente |
| Root Directory | Raiz do repositório |
| Install Command | `bun install --frozen-lockfile` |
| Build Command | `npm run build` |
| Output Directory | Não force `dist` nem `dist/client`; mantenha o override desativado |
| Node.js | `24.x` |

4. Cadastre as quatro variáveis da seção anterior antes da primeira compilação.
5. Inicie o deploy e confira os logs: devem indicar **`preset: vercel`**.
6. O Nitro gera a **Build Output API da Vercel**, incluindo:

```text
.vercel/output/
  config.json
  static/
  functions/
    __server.func/
```

A Vercel usa essa saída para publicar os arquivos estáticos **e** o servidor. Ela é gerada durante a compilação; não precisa ser adicionada ao GitHub. Se uma configuração antiga da Vercel estiver forçando saída estática, remova-a em vez de criar um fallback para `index.html`.

7. Abra o endereço fornecido pela Vercel e atualize Site URL/Redirect URLs no Supabase.
8. Configure o domínio próprio na Vercel e o DNS conforme as instruções que ela apresentar. Só troque o DNS do domínio atualmente em uso depois de testar o novo endereço.

O GitHub guarda o código; cada deploy publica uma versão. O SQL não é aplicado automaticamente pelo GitHub ou pela Vercel. Alterações futuras do banco precisam de scripts próprios, revisados e aplicados separadamente — não rode novamente o instalador inicial.

## 7. Cadastre sua conta e provisione o Super Admin

1. Na nova instalação, crie sua conta pelo app e confirme o e-mail. Também é possível criar a conta pelos controles de usuários do seu projeto Supabase próprio.
2. No **SQL Editor do seu projeto próprio**, execute o bloco abaixo. O e-mail usa o endereço que você informou anteriormente; troque-o se sua nova conta usar outro.

```sql
DO $owner$
DECLARE
  owner_email text := 'rikcristiano@gmail.com';
  owner_id uuid;
BEGIN
  SELECT id INTO owner_id
  FROM auth.users
  WHERE lower(email) = lower(trim(owner_email))
    AND email_confirmed_at IS NOT NULL;

  IF owner_id IS NULL THEN
    RAISE EXCEPTION 'Crie e confirme a conta informada antes de provisionar o Super Admin.';
  END IF;

  LOCK TABLE public.platform_admins IN EXCLUSIVE MODE;
  IF EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id <> owner_id) THEN
    RAISE EXCEPTION 'Já existe outro responsável. Revise os acessos antes de continuar.';
  END IF;

  INSERT INTO public.platform_admins(user_id)
  VALUES (owner_id)
  ON CONFLICT (user_id) DO NOTHING;
END $owner$;

SELECT u.email, p.created_at
FROM public.platform_admins p
JOIN auth.users u ON u.id=p.user_id;
```

Esse bloco apenas vincula uma conta **já existente e confirmada**. Não cria contas, não grava senhas e não confirma e-mails por SQL.

3. Saia e entre novamente no app. Abra **Administração** e crie a empresa, informando o e-mail do administrador.
4. Para operar a produção você mesmo, use sua própria conta como administrador da sua empresa. Ser Super Admin permite gerenciar empresas, mas não substitui a associação à empresa necessária para movimentar estoque.
5. O administrador da empresa adiciona os membros por e-mail como Administrador ou Visualizador. Quem ainda não tem conta entra após cadastrar e confirmar esse mesmo e-mail.

Não recrie um botão de “assumir como responsável” e não publique esse provisionamento como uma função acessível ao navegador.

## 8. Como trocar logo, favicon e ícones do app

### Logotipo de cada empresa — sem editar código

1. Entre como administrador da empresa ou Super Admin.
2. Abra **Administração** e localize a empresa.
3. Clique em **Enviar logotipo** ou **Trocar logotipo**.
4. Escolha PNG, JPG, WEBP ou SVG de até **5 MB**. O formulário prepara uma versão reduzida para salvar.
5. Confira a prévia da barra lateral e do topo. Ajuste a escala de **50% a 200%** e o alinhamento.
6. Clique em **Salvar logotipo**. Há também a opção **Remover**.

Essa imagem pertence à empresa e aparece junto ao nome após o login. Não altera o favicon nem os ícones globais de instalação.

### Favicon e ícones globais — pelo repositório

Substitua estes arquivos em `public/`, mantendo os nomes:

| Arquivo | Tamanho recomendado | Uso |
| --- | --- | --- |
| `favicon.png` | 64 × 64 px | Aba do navegador |
| `apple-touch-icon.png` | 180 × 180 px | Atalho no iPhone/iPad |
| `icon-192.png` | 192 × 192 px | Manifesto de instalação |
| `icon-512.png` | 512 × 512 px | Ícone maior de instalação |
| `icon-maskable-512.png` | 512 × 512 px | Ícone adaptável do Android |

Use uma marca curta ou símbolo no favicon: o texto “TexFlow” inteiro fica pouco legível em uma aba. Preserve as proporções e centralize a imagem numa tela quadrada; não estique uma logo retangular. Para o ícone maskable, use fundo sólido e mantenha todo o conteúdo essencial dentro do círculo central de raio 40% da largura: as bordas podem ser recortadas pelo sistema.

As referências ficam em:

- `src/routes/__root.tsx`: `/favicon.png`, `/apple-touch-icon.png` e `/manifest.webmanifest`.
- `public/manifest.webmanifest`: nomes, cores e três ícones de instalação.
- `src/components/production/install-prompt.tsx`: apresentação do convite de instalação.

Mantendo os nomes, não é necessário alterar os caminhos. Se mudar os nomes, atualize também as referências. Não adicione um `favicon.ico` antigo que possa fazer o navegador mostrar outra marca.

Após enviar as mudanças para o GitHub, faça novo deploy. O navegador e atalhos já instalados podem manter ícones em cache; teste em uma janela privada e, se necessário, reinstale o atalho. Para forçar atualização do favicon, é possível versionar seu caminho no link, por exemplo `/favicon.png?v=2`.

### Marca global “TexFlow Admin”

Ela é diferente do logotipo da empresa. Para mudar o nome global, revise `shell.tsx` (nome no menu e títulos), `__root.tsx` (título/metadados), `manifest.webmanifest` (`name`, `short_name`) e `install-prompt.tsx` (convite de instalação). O símbolo atual no topo da barra lateral é `Layers3` em `shell.tsx`; trocar os PNG de instalação não troca esse símbolo. Se quiser colocar ali uma imagem global, use uma imagem própria e atualize também a prévia em `team-admin.tsx` para manter a identidade consistente.

O manifesto e o convite de instalação não significam que o app funciona offline. A produção autenticada precisa de conexão ao banco; este guia não adiciona operação offline.

## 9. Checklist antes de entregar à equipe

- [ ] Deploy gerado com `preset: vercel`, sem fallback estático geral.
- [ ] As quatro variáveis apontam para o **mesmo projeto novo**.
- [ ] Cadastro, confirmação de e-mail, login e recuperação de senha testados no endereço final.
- [ ] Google removido na cópia externa ou substituído/configurado e testado com o provedor próprio.
- [ ] Super Admin provisionado por SQL; empresa e administrador cadastrados pelo app.
- [ ] Administrador faz entrada direta na tecelagem, envio à tinturaria e recebimento no barracão.
- [ ] Recebimento com malha/ribana mostra quebra sobre o peso final total.
- [ ] Baixa manual por NF, limite de saldo, histórico e estorno conferidos.
- [ ] Visualizador vê a empresa, mas não consegue movimentar ou alterar permissões.
- [ ] Conta sem empresa não acessa dados reais; contas de empresas diferentes não veem o estoque uma da outra.
- [ ] Recarregar `/tecelagem`, `/historico` e `/admin` funciona.
- [ ] Logo da empresa, favicon e ícones de instalação conferidos em computador e celular.
- [ ] Backup, limites de uso e acompanhamento de erros configurados nos serviços próprios.

Na instalação externa, os ganchos opcionais de diagnóstico do editor Lovable não substituem monitoramento de produção. Use os logs da Vercel e os registros de autenticação/banco do seu Supabase; configure monitoramento adicional se necessário.

### Problemas comuns

| Sintoma | O que conferir |
| --- | --- |
| Login funciona, mas estoque/equipe falham | `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` no servidor, além das duas `VITE_` |
| Aparecem dados do app antigo | Variáveis de build antigas, `.env` local ou deploy reaproveitado; refaça a compilação com as quatro variáveis novas |
| Página abre, mas salvar retorna 404 | Saída publicada somente estática; confira `.vercel/output/functions` e o preset |
| Login Google falha | Botão ainda usa a integração Lovable, ou provedor/callback/Redirect URLs próprios não estão configurados |
| Link de e-mail volta ao endereço errado | Site URL e Redirect URLs do projeto novo |
| Conta entra, mas não tem acesso à empresa | Vínculo/convite, e-mail confirmado e novo login; não desative RLS |
| SQL informa que tabelas já existem | Instalador inicial usado em banco já preparado; não apague tabelas para contornar isso |
| Ícone antigo continua aparecendo | Cache do navegador/atalho; confira os arquivos publicados e reinstale o atalho se necessário |

## 10. O que foi verificado nesta entrega

- Estrutura, restrições, políticas, gatilhos e funções atuais conferidos por consultas de leitura no Lovable Cloud; nenhum dado do Cloud foi alterado.
- Instalador executado em PostgreSQL isolado via PGlite: 7 tabelas com RLS, 23 funções e ausência de `claim_platform_owner`.
- Fluxo SQL testado: entrada direta, tecido livre, tinturaria, recebimento com ribana, quebra de 4% para 500 kg enviados e 480 kg recebidos, baixa, bloqueio de excesso de malha/ribana e estorno único.
- Permissões testadas: visualizador sem escrita, conta não vinculada sem leitura de produção e repetição do instalador bloqueada sem perda dos lotes.
- Bloco de Super Admin testado: exige conta confirmada, pode ser repetido sem duplicação e interrompe se existir outro responsável.
- Compilação de uma cópia isolada com preset Vercel concluída, gerando `config.json`, `static/` e `functions/__server.func/`.
- Servidor gerado para Vercel executado localmente: `/tecelagem`, `/historico` e `/admin` retornaram HTML com status 200. Isso não substitui testar login e gravação na hospedagem real.

**Ainda não verificado:** implantação na sua conta Vercel, instalação no seu novo Supabase, DNS, SMTP e login real no domínio externo. Eles dependem das suas contas e configurações. A alteração Google documentada não foi aplicada nem testada como login real.

### Referências

- [Nitro — Vercel](https://nitro.build/deploy/providers/vercel)
- [Supabase — Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
- [Supabase — Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- [Supabase — signInWithOAuth](https://supabase.com/docs/reference/javascript/auth-signinwithoauth)
- Configuração verificada no pacote instalado `@lovable.dev/vite-tanstack-config` 2.28.0 e Nitro 3.0.260603-beta. Revalide o guia se atualizar essas versões.