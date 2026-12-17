# Cuqui repository guide

- This repository is `TheDerpyMit/cuqui`, with default branch `main`. Verify the remote and branch using `git remote -v` and `git status --short --branch` before pushing.
- Stage only the paths changed for the specific task. Never use blanket `git add .`, `git add -A`, or forced staging of ignored files.
- Review `git diff --cached --stat`, `git diff --cached`, and `git ls-files --cached --ignored --exclude-standard` before committing. Preserve unrelated user changes.
- Track browser code, build scripts, source assets, tests, lockfiles and browser documentation. Keep release binaries, Firefox checkouts, build outputs, profiles, crash dumps, local secrets and marketing/video projects out of the repository.
- Use release assets or workflow artifacts for distributable binaries, not source commits.
- Run `cargo test --workspace`, `npm --prefix webui ci`, `npm --prefix webui run build` and `node --test gecko/scripts/test_media_protection.mjs` for relevant changes. Keep the live Gecko smoke assertions enabled.
- Generated or external directories are gitignored and must never be staged: `target/`, `webui/node_modules/`, `webui/dist/`, `gecko/src/`, `gecko/obj-*/`, and `gecko/overlay/browser/components/cuqui/native/` + `.../webui/` (staged by `gecko/scripts/bootstrap.py`). `trailer/` holds marketing/video assets and stays out of the browser repo.
- Never rewrite history or force-push without explicit user approval.
