# Reorg cutover (2026-12-15)

**Status 2026-12-15:** steps 1 and 3 DONE and live (blog `main` = reorg, 852 site files all return 200; dashboard `home` main edits `blog#books|notes|wander`). Old `/brick/` now redirects. Hub console + draft-desk patches applied to source only; Hub NOT redeployed (the Worker also carries MyLife sync; redeploy deliberately). Step 5 (old subdomain redirects, archive old repos) waits about two weeks. First real GitHub write through the editors/dashboard still untested.


Goal: books, notes and wander stop being separate repos/subdomains and live in this repo (`blog`) as folders.
Content check done: every file of `field-notes`, `books`, `notes`, `blog` is present in this branch (only link rewrites differ; CNAMEs intentionally dropped except this repo's).

Prepared on branches (all non-live):
- `blog` branch `reorg-fixes`: wander/edit + wander/log publish to `blog/wander/`; CNAME kept; online `main` merged in (filed.json regenerates on the next scheduled run).
- `home` branch `dashboard-one-site-repo`: dashboard books/notes/wander -> `blog#books|notes|wander`.
- `hub/docs/places.reorg.patch`: console seed (apply with `patch -p1` in hub/, then `wrangler deploy`; check D1 collection `console_places` for overrides of ids books/notes/wander).
- `editor/draft-desk.reorg.patch`: live-check URLs.

Order at cutover (one sitting):
1. Merge `reorg-fixes` into `main` of blog; confirm blog.varunagarwal.com/books, /notes, /wander, /wander/edit load.
2. Create a fine-grained token for `blog` (+ `home`, `contact`) with Contents read/write; paste it in the dashboard and wander/edit once.
3. Merge home `dashboard-one-site-repo`; test one text edit per section (books, notes, wander) with "Check if live".
4. Apply hub patch and redeploy; apply draft-desk patch.
5. Only then turn books./notes./wander. into redirects (per-path, to blog.varunagarwal.com/<section>/<same path>). Do not archive the old repos for two weeks.
Note: `_redirects` is ignored by GitHub Pages; use HTML redirect pages for /brick.
