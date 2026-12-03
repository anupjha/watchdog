# GitHub WatchDog

Minimal open-PR dashboard for multiple GitHub repos. Node + Express backend, React (Vite) frontend. No auth.

## Run

    npm install
    cp .env.example .env      # optional: add GITHUB_TOKEN for private repos / higher rate limits
    export $(grep -v '^#' .env | xargs)   # or set GITHUB_TOKEN in your shell
    npm run dev               # UI at http://localhost:5173

Production: `npm run build && npm start` (serves UI and API on :3001).

The token stays on the server. Results are cached for 60 seconds. GitHub search returns at most 100 PRs per query.

## Merge notifications and history

- The server also fetches PRs merged into `main` in the last N days (N is set in the UI, default 7, max 90; change the branch with `BASE_BRANCH` in the environment).
- Each refresh, the browser compares those merges with the history stored in `localStorage` (key `pr-tracker:merged-history`, newest 200 kept). Anything new triggers a browser notification and is added to the history.
- The first run stores existing merges silently so you are not flooded with old ones.
- Click "Enable notifications" once to grant permission.
- Notifications only fire while the tab is open (it polls every minute). Closed tabs would need a service worker with push, which is out of scope here.
- History is per browser. "Clear history" resets it, and the next load re-seeds silently.
- Repos whose default branch is not the configured one (for example `master`) will not match.
- The "Show last N days" selector in the Merged section sets how far back merges are fetched and displayed. It is saved in `localStorage` (`pr-tracker:history-days`). Changing it never triggers notifications for older merges. Stored history keeps the newest 200 entries regardless of the window.
- Each merged PR has a "Synced to local" checkbox to track whether you have pulled it into your local clone. State is stored in `localStorage` (`pr-tracker:synced`, with the time you ticked it shown on hover) and is separate from the history, so "Clear history" does not reset it. The Merged heading shows how many in the current window are not synced yet. It is per browser, and does not check your actual git repo.
- Repositories are added and removed in the UI (paste `owner/name` or a GitHub URL). The list is stored in `localStorage` (`pr-tracker:repos`) and sent to the server with each request, so `repos.json` is no longer used. Up to 50 repos. Adding or removing a repo never triggers merge notifications for existing merges. Long lists are split into several GitHub searches automatically because of GitHub's query length limit.
- Branding: the app is named GitHub WatchDog, with a GitHub (Primer-style) light/dark look and an original dog-face logo (`src/Logo.jsx`, `public/favicon.svg`). It is an independent project and is not affiliated with GitHub.
