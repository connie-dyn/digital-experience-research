# Digital Experience Research Viewer

A lightweight browser app to visualize DEM JSON outputs for multiple clients.

## Why This Is Better For Org Reuse

- Teammates can clone and run without editing app code.
- JSON files live in `Client JSONs/` and are auto-loaded from a generated manifest.
- Works with local server workflows and GitHub Pages hosting.
- Keeps manual folder-picking as a fallback.

## Quick Start

1. Open a terminal in this folder.
2. Run `npm run start`.
3. Open `http://localhost:4173`.

This runs two steps:
- `npm run manifest`: rebuilds `Client JSONs/client-manifest.json` from all JSON files in `Client JSONs/`
- `npm run serve`: serves the folder via a local web server

## Add Or Update Client Data

1. Save each AI output as one `.json` file in `Client JSONs/`.
2. Run `npm run manifest`.
3. Refresh the browser.

The app also has a **Load bundled JSONs** button if you want to trigger a reload manually.

## GitHub Workflow Recommendation

Use this folder as the source of truth in your repo:

- Keep generated files committed:
  - `Client JSONs/*.json`
  - `Client JSONs/client-manifest.json`
- In PR reviews, validate both changed together.
- Optionally host this folder via GitHub Pages so non-developers can use a shared URL.

## View It On GitHub

This repo now includes a Pages deploy workflow at [\.github/workflows/deploy-dem-viewer.yml](../../.github/workflows/deploy-dem-viewer.yml).

1. Commit and push your latest changes to main.
2. In GitHub, open Settings > Pages.
3. Set Source to GitHub Actions.
4. Open the Actions tab and run Deploy DEM Viewer to Pages once (or wait for push-trigger).
5. Open the Pages URL shown by the workflow.

Expected URL pattern:
- https://YOUR-ORG-OR-USER.github.io/YOUR-REPO-NAME/

Notes:
- The published app root is [example/Digital Experience Research/index.html](index.html).
- Keep [example/Digital Experience Research/Client JSONs/client-manifest.json](Client%20JSONs/client-manifest.json) committed so bundled client data loads on startup.

## Publish Only This App As Its Own Repo

If you want only this app on GitHub, make this folder its own repository.

1. Create a new empty GitHub repository (example name: digital-experience-research-viewer).
2. In PowerShell run:

  cd "c:\Users\connie.calderon\AI Assets\MCP-cleanDeploy-main\example\Digital Experience Research"
  git init
  git add .
  git commit -m "Initial commit for Digital Experience Research app"
  git branch -M main
  git remote add origin https://github.com/ORG_OR_USER/REPO_NAME.git
  git push -u origin main

3. In GitHub for that new repo, open Settings > Pages and set Source to GitHub Actions.
4. Open Actions, run Deploy To GitHub Pages once (or push any change to trigger it).

Your shared app URL will be:
- https://ORG_OR_USER.github.io/REPO_NAME/

## Accessibility Notes

- Includes skip link for keyboard users.
- Focus indicators are visible on interactive controls.
- Manual folder import remains available for restricted browser contexts.
