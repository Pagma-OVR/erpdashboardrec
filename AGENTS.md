<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- The app is a fiscal + receiving control center; the old Troca e Avaria / Paletes module was removed (its tables stay in the DB, unused) — product direction.
- The unit of work is the `carga` (one vehicle/supplier with many notes); all receiving times are derived from timestamps on `cargas`, never typed by users — keeps KPIs trustworthy.
- Pure load rules (status transitions, timestamps per step, time math, motive labels) live in `src/lib/cargas.ts` with tests in `src/test/cargas.test.ts` — testable without the DB.
- Tables not yet in generated types are accessed through `src/services/db.ts` (untyped client) — remove its use once types regenerate.
- One receiving screen `/recebimento` (KPIs + load board + side sheet for load detail/new load); `/dashboard` only redirects there; Pátio/Cargas/Painel pages were merged — avoids redundant screens.
- Product catalog and "Devoluções no ato" were removed (tables kept, unused); a refusal is recorded as a nota de devolução — product direction.
- Return-note lifecycle (status_devolucao + one timestamp per step) rules live in `src/lib/notas-devolucao.ts`, tested in `src/test/notas-devolucao.test.ts` — timestamps are never typed by users.
- The fiscal panel `src/components/painel-fiscal.tsx` is a collapsible section of /recebimento; KPIs come from `src/services/indicadores.service.ts`.
- Visual tokens (Mambo black/red, Barlow fonts, light/dark/"doca" high-contrast modes) live in `src/styles.css`; mode switching is `src/components/visual-theme.tsx` — components use semantic tokens only, never raw palette colors.
- Route titles/descriptions go through `src/lib/page-head.ts` (`pageHead`) so every page carries the MamboDock name consistently.
- The load board (`src/components/carga-quadro.tsx`) moves cards only to statuses allowed by `TRANSICOES` and always asks for confirmation — drag never bypasses load rules.
- "Dados de exemplo / Pior caso" fixtures (`src/lib/recebimento-exemplos.ts`) are display-only and must never be written to the database.
