# cr4wler

A little spider borrows words from the page. Make it feel alive, let the reader steer it, and leave their page and edits intact on Restore or Esc.

## Protect the reader

- One visitor per document. Only the playground starts automatically. Other sites require a toolbar gesture with `activeTab` and `scripting`. Keep permissions narrow and the runtime local, with no background browsing, remote code, telemetry or saved page content.
- Use plain text in our Shadow DOM overlay. Preserve protected exclusions and `data-cr4wler-ignore`. Stay out of frames and page shadow roots. Never trigger site actions.
- Bound discovery, geometry reads, projections and rendering. Keep marks until restoration or source invalidation. Respect Pause, hidden tabs, reduced motion, keyboard control and manual scrolling.

## Work here

Check `git status` first. Preserve unrelated changes. Read [product behavior](README.md), [contribution rules](CONTRIBUTING.md) and [testing](docs/TESTING.md) as needed. Make the smallest coherent change and format changed files at the end.

The MV3 extension and playground share `src/engine.ts`. Use `src/spider.ts` for motion, `src/targets.ts` for bites, `src/surfaces.ts` for footholds and `src/effects.ts` for marks. The entry points are `src/content.ts`, `src/popup.ts` and `src/playground.ts`. Ship assets from `public/`. Keep local test pages in `tests/fixtures/`. The build generates `dist/`.

Use strict TypeScript, native DOM and Canvas, extensionless ES imports and shared types in `src/types.ts`. Keep Chrome 105 compatibility and zero runtime dependencies.

## Verify

For code, run `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm test`. For docs only, run `npx oxfmt --check <files>`.

Use [Testing](docs/TESTING.md) for installed and manual extension checks, headed popup checks, runtime performance and packaging when those areas change. Add behavior regressions on synthetic fixtures, using `?autostart=off` for controlled activation. Keep evidence in ignored `artifacts/`. Include a short recording for motion changes. Report the visible result, checks run and any failures or limits.
