# Start here — execution checklist

Everything in this folder is the seed of the git repository. `SPEC.md` is the single source of truth.

## 0. Seed the repository (15 minutes, you)

1. Create an empty GitHub repository named `clockwork-garden`.
2. Put the contents of this folder in it (keep the folder structure), then:
   `git init && git add . && git commit -m "chore: seed with SPEC v1.0, credits and Tiko model" && git branch -M main && git remote add origin <url> && git push -u origin main`
3. Import the repository into Vercel (or Netlify). Build command `npm run build`, output `dist`.
   The first deploy will fail because there is no code yet. That is expected.

## 1. First draft — ChatGPT (hard limit: 50 minutes)

- Paste the whole of `prompts/PROMPT_1_CHATGPT.md` (the SPEC is already inside it). Attach nothing.
- Expect: `clockwork-garden-draft.zip` with `package.json`, `vite.config.js`, `index.html`, `src/…`,
  `reports/CHATGPT_REPORT.md`.
- Unzip over the repository folder. Check that `SPEC.md`, `CREDITS.md` and `public/models/` are untouched.
- `git add . && git commit -m "draft: ChatGPT v0 (unverified)" && git tag v0-draft && git push --tags origin main`
- **If after 50 minutes there is no complete ZIP** (truncated files, placeholders, "continue?" loops):
  skip it. Go to step 2 with the repository as it is. Prompt 2 handles an empty repository.

## 2. Build and verify — Codex (the main stage)

- Give Codex the GitHub repository (not a ZIP) and paste `prompts/PROMPT_2_CODEX.md`.
- Expect tags `m1` → `m2` → `m3` (Tier 1 complete), then `m4` if time allows; plus
  `reports/STATUS.md`, `reports/CODEX_REPORT.md`, `reports/screens/*.png`.
- After each tag: open the deployed URL yourself for two minutes. Note anything that looks wrong.
- **Rescue rule:** if `m2` (repair → colour wave working) has not been reached with about 8 hours left
  before the presentation, stop and go to step 3 immediately; Prompt 3 has a rescue mode.

## 3. Final pass — Claude Code (one bounded session)

- Open Claude Code in the repository. Paste `prompts/PROMPT_3_CLAUDE_CODE.md` after filling in the four
  blanks at the top (start commit/tag, deployed URL, presentation time, your own notes).
- Expect: a ranked fix list (max 8), fixes as separate commits, tag `v1.0`, `reports/CLAUDE_REPORT.md`,
  `docs/REPORT.md`, `docs/CG_CONCEPTS.md`, `docs/PRESENTATION.md`, and `clockwork-garden-v1.0.zip`.

## 4. Verify the final project yourself (30 minutes)

1. Fresh clone in a new folder → `npm install` → `npm run build` → `npm run preview`. Works offline?
2. Deployed URL in Chrome and Firefox: watch the whole story once without touching anything.
3. Interact mode: repair in the order greenhouse → windmill → fountain. Finale plays once?
4. Explore mode: try to fly under the island or far away. Blocked?
5. Reset, then Story again. Starts grey?
6. Open the browser console: no red errors.
7. Read `docs/CG_CONCEPTS.md` until you can explain each row without looking.
8. Record a screen video of the full story as a backup.

## Freeze

No code changes in the last two hours before the presentation. Rehearse from `docs/PRESENTATION.md`.
