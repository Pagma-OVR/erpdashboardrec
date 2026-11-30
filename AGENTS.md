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
- Dashboard tab "Fiscal" reuses `src/components/painel-fiscal.tsx`; the coordinator KPIs come from `src/services/indicadores.service.ts`.
