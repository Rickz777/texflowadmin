<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Keep signed-out movements explicitly session-only simulations; real movements require authenticated Cloud RPC transactions with row locks and server-checked workspace membership.
- Keep production calculations in a browser-safe domain module with tests so previews and future server operations share the same formulas.
- Use one shared production shell and table across separate TanStack content routes to keep navigation and filtering consistent.
- Keep the proposed SQL and architecture in docs, explicitly unapplied; tenant-scoped roles belong in a separate membership table to prevent privilege escalation.
- Share production state through a root provider; signed-in reads and writes use authenticated server functions, while signed-out simulations never enter Cloud.
- Three-level access: a single platform owner (first claim only) creates companies and their admins; company admins add members by email (invites accepted on first verified sign-in); accounts never self-create companies or self-assign roles.
- Yarn enters production directly at weaving: one atomic RPC records the yarn lots of an NF (status "Entrada direta", zero balance) and creates one weaving lot whose input (total sent) is the base for the final loss; cancelling it removes those yarn lots too.
- Roll dispatches to cutting are tracked as cumulative dispatched rolls/kg on the stock lot (average kg per roll, last dispatch takes the exact remainder), so the final loss stays based on the original weighed total; dispatched lots cannot be edited or undone.
- Keep standalone deployment SQL separate from managed migrations and build it from the current application schema/functions without data or historical resets; self-hosting must not modify the active Cloud instance.

- Keep the app login email/password-only; do not import the Lovable OAuth broker in the auth form, so standalone deployment needs no social-login integration.
