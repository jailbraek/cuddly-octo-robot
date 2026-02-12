# NYC Subway Mapper

This repository is configured for **GitHub Pages** deployment via GitHub Actions.

## One-time setup in GitHub

1. Open your repo on GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.

## Deploy flow

- Every push to `main`, `master`, or `work` triggers `.github/workflows/deploy-pages.yml`.
- You can also trigger deployment manually from **Actions → Deploy static site to GitHub Pages → Run workflow**.

## Local preview

```bash
python -m http.server 4173
```

Then open <http://localhost:4173>.
