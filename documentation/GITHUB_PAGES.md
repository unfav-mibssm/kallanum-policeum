# Publishing on GitHub Pages (free) – step by step

GitHub Pages hosts static files for free. This project is fully static, so nothing else is needed.

## A. First publish (no command line needed)

1. Create a free account at <https://github.com>.
2. Click **+ → New repository**. Name it e.g. `kallanum-policeum`. Choose **Public**. Click **Create repository**.
3. On the empty repository page click **uploading an existing file**.
4. Open this project folder on your computer, select **everything inside it** (`index.html`, `css`, `js`, …, **not the
   folder itself**) and drag it into the browser. Wait for the upload, then **Commit changes**.
   *`index.html` must sit at the top level of the repository.* The hidden file `.nojekyll` should be included.
5. **Settings → Pages → Build and deployment → Source: "Deploy from a branch" → Branch: `main` / `(root)` → Save.**
6. After 1–2 minutes the page shows: `https://YOUR-USERNAME.github.io/kallanum-policeum/`
7. Add that address to Firebase **Authorized domains** (see `FIREBASE_SETUP.md` step 3).

All paths in the app are relative (`css/style.css`, `js/app.js`), so it works in the `/kallanum-policeum/` sub-folder.
(The automated tests serve the site from a `/kallanum-policeum/` sub-folder on purpose to prove this.)

## B. Updating the website

* **Easiest:** repository → **Add file → Upload files** → drag the changed files (same names/paths) → **Commit changes**.
  GitHub replaces them. Wait ~1 minute. On phones do a **hard refresh** (close the tab and reopen) to avoid old cached files.
* **With git:**
  ```bash
  git add -A
  git commit -m "v1.0.1 - describe the change"
  git push
  ```

## C. Versions (tags and releases)

Git commits keep every version of the *code*. Give the important ones a name with a tag:

```bash
git tag -a v1.0.0 -m "Complete game"
git push origin v1.0.0
```

On GitHub: **Releases → Draft a new release → choose/create tag** gives a downloadable ZIP of that version.
Suggested numbering for future work: `v1.0.1` (bug fix), `v1.1.0` (new feature), `v2.0.0` (big change).
(This delivery starts the history at **v1.0.0**; the earlier milestones v0.1 – v0.9 were built together inside it.)

## D. Going back to an older version

* **Website only (safe, keeps history):**
  ```bash
  git log --oneline                 # find the good commit id, e.g. a1b2c3d
  git revert --no-edit a1b2c3d..HEAD   # or: git revert <bad-commit-id>
  git push
  ```
* **On GitHub's website:** open the old commit → **Browse files** → download ZIP → upload those files over the current ones.
* **Check out a tag locally:** `git checkout v1.0.0` (then `git checkout main` to return).

Remember: the **database rules** are published separately in the Firebase console. If you go back to an old website version,
publish the matching `firebase/database.rules.json` from that version too.

## E. Custom domain?

Not needed and **not free** (domains cost money). The free `github.io` address is all you need.

## F. Test on your computer first

```bash
cd kallanum-policeum
python3 -m http.server 8000
# open http://localhost:8000 in your browser
```
(`localhost` works with Firebase out of the box.)
