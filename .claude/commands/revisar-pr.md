---
description: Revisa a branch atual antes de abrir o PR para a main (type check, build e frontend-reviewer)
argument-hint: "[branch base, padrão: main]"
---

Review the current branch of the FoodiHub **frontend** before a pull request is opened. The base branch is
`$ARGUMENTS`, or `main` when nothing was given. Answer the user in Brazilian Portuguese.

Do not edit, commit, push or open a PR. This command only checks and reports. The user decides what to fix.

## 1. Branch and diff

- Run `git rev-parse --abbrev-ref HEAD`. If the current branch is the base branch, stop and tell the user to create a
  branch (`git switch -c feature/<nome>`). Explain that the review compares a branch against the base.
- Run `git fetch origin <base>` (if it fails, e.g. offline, continue against the local `<base>` and say so).
- Find what the branch changes: `git log --oneline origin/<base>..HEAD` and `git diff --stat origin/<base>...HEAD`.
  If there are no commits, stop and say so.
- Run `git status --short`. Uncommitted changes are **not** part of the PR: list them and warn that they will not be
  reviewed unless committed.

## 2. Automatic checks

Run them and keep the real output (do not summarise a failure as a success):
- `npx tsc --noEmit` (type check).
- `npm run build` (web export). It is slower: run it when the diff touches `app/`, `app.json`, `metro.config.js`,
  `babel.config.js` or dependencies in `package.json`. Otherwise say it was skipped and why.
- If `package.json` or `package-lock.json` changed, run `npm audit --omit=dev` and report high and critical issues only.

## 3. Review

Use the **frontend-reviewer** agent. Give it the base (`origin/<base>`), the list of commits, and the instruction to
review `git diff origin/<base>...HEAD` (the whole branch, not only the last commit), including the API contract
against `../backend`. Also give it the failures from step 2, if any.

The reviewer already covers the API contract (types, endpoints, bodies), role gating in the sidebar and UX. Then check
these yourself in the diff:
- If the screen depends on a backend change, say whether that change is already on the backend's `main`
  (`git -C ../backend log origin/main --oneline -20`) or still needs its own PR, which must be merged first.
- No secrets, `.env` files, hard-coded API URLs or `console.log` debugging left in the diff.

## 4. Report

In Portuguese, in this order:

1. **Veredito**: one line. Either "Pronto para abrir o PR", "Pode abrir o PR, com ressalvas", or "Corrigir antes de abrir o PR".
2. **Checagens**: type check, build, audit. Each is ✅, ❌ (with the relevant error lines) or "não rodado" (with the reason).
3. **Problemas** grouped as *Bloqueia o merge* (broken type check or build, calls to missing endpoints, data the API
   ignores, double submit on sales or purchases, secrets) and *Vale corrigir* (copy, layout, accessibility). Each with
   `arquivo:linha`, what is wrong and how to fix it.
4. **Dependências do backend**, if any, and in which order the PRs should be merged.
5. Only if the verdict is not "Corrigir antes": a **PR draft**, with a title in the repo's commit style
   (`feat: ...`, `fix: ...`) and a short description: what changed, which screens, how it was tested, and backend
   changes it depends on. End the description with the line `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
   Put it in a code block so it can be pasted into GitHub.
