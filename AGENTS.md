# Orca worktree collaboration

- In every fresh Git worktree, check for `node_modules` first. If missing, run `npm install` before any other work.
- Keep all pure logic in `src/lib/`, completely decoupled from React and the DOM. BibTeX logic belongs in `src/lib/bibtex/`.
- Every logic change must add or update Vitest unit tests.
- Run `npm test` and `npm run build` before every commit. Both must pass.
- Use Conventional Commits with `feat:`, `fix:`, `chore:`, or `test:` prefixes.
