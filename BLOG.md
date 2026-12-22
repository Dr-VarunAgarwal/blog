# Blog - Front Door
Updated 2026-12-22. Single owner of current state.

## 1. Where we are
- Live at blog.varunagarwal.com since 2026-12-15: one repo holds the hub, books/, notes/, wander/, projects/ and paws/.
- Remote `origin` (github.com/Dr-VarunAgarwal/blog), branch `main`; this local copy was 19 commits behind `origin/main` at last check, so pull before editing.
- `dark-mode` branch holds dark mode, not live.
- Next (from about 29 Dec): HTTPS enforcement, old subdomain redirects, then archive the old repos.

## 2. Left half-done
- Cutover step 5: redirect books./notes./wander. and archive field-notes, books, notes (see docs/REORG_CUTOVER.md).
- First real GitHub write through the editors and dashboard is untested.
- Hub console and draft-desk patches are in source only; Hub not redeployed.

## 3. How to work
- Plain static site, no framework.
- Deploy: push `main` (GitHub Pages; CNAME keeps the domain).
- Feed and "Recently filed": `node tools/build-index.mjs` (reads pushed state); a GitHub workflow also runs it every 3 hours.
- Site list: update `sites.json` first when a section or URL changes.
- Read `SITE_DIRECTION.md` before design or structural changes.
- `_redirects` is ignored by GitHub Pages; use HTML redirect pages.

## 4. Links
- [ROADMAP.md](ROADMAP.md)
- [SITE_DIRECTION.md](SITE_DIRECTION.md)
- [CLAUDE.md](CLAUDE.md)
- [docs/REORG_CUTOVER.md](docs/REORG_CUTOVER.md)
- [docs/history/ROADMAP.md](docs/history/ROADMAP.md) (previous roadmap)
