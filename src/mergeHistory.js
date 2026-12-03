const KEY = "pr-tracker:merged-history";
const MAX_ENTRIES = 200;

export function readHistory() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null; // null = never stored before
  } catch {
    return null;
  }
}

function writeHistory(history) {
  try {
    const entries = Object.values(history)
      .sort((a, b) => new Date(b.mergedAt) - new Date(a.mergedAt))
      .slice(0, MAX_ENTRIES);
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(entries.map((e) => [e.id, e]))));
  } catch {
    /* storage full or blocked: skip */
  }
}

export function clearHistory() {
  try { localStorage.removeItem(KEY); } catch {}
}

// Compares the latest merged PRs with stored history.
// Returns { history, fresh }. On the very first run, everything is stored
// silently (fresh = []) so you are not flooded with old merges.
export function compareAndStore(merged) {
  const stored = readHistory();
  const history = stored ?? {};
  const fresh = merged.filter((p) => !history[p.id]);
  for (const p of fresh) history[p.id] = p;
  writeHistory(history);
  return { history, fresh: stored === null ? [] : fresh };
}

export function notifyMerged(fresh, baseBranch) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  if (fresh.length > 3) {
    new Notification(`${fresh.length} PRs merged to ${baseBranch}`, {
      body: fresh.map((p) => `${p.repo}#${p.number}`).join(", "),
    });
    return;
  }
  for (const p of fresh) {
    const n = new Notification(`Merged to ${baseBranch}: ${p.repo}#${p.number}`, {
      body: `${p.title} (by ${p.author})`,
      tag: String(p.id),
    });
    n.onclick = () => { window.open(p.url, "_blank"); n.close(); };
  }
}

// ---- "Synced to local repo" checkboxes (kept separate from history, so
// clearing history does not lose which merges you already pulled) ----
const SYNC_KEY = "pr-tracker:synced";

export function readSynced() {
  try {
    return JSON.parse(localStorage.getItem(SYNC_KEY)) || {};
  } catch {
    return {};
  }
}

export function writeSynced(synced) {
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify(synced));
  } catch {
    /* storage full or blocked: skip */
  }
}

// ---- Tracked repositories (replaces the old repos.json) ----
const REPOS_KEY = "pr-tracker:repos";
export const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export function readRepos() {
  try {
    const list = JSON.parse(localStorage.getItem(REPOS_KEY));
    return Array.isArray(list) ? list.filter((r) => REPO_RE.test(r)) : [];
  } catch {
    return [];
  }
}

export function writeRepos(repos) {
  try {
    localStorage.setItem(REPOS_KEY, JSON.stringify(repos));
  } catch {
    /* storage full or blocked: skip */
  }
}

// Accepts "owner/name", "https://github.com/owner/name", or a URL with extra path / ".git".
export function parseRepoInput(input) {
  const cleaned = input
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/\.git$/i, "");
  const [owner, name] = cleaned.split("/");
  const candidate = `${owner}/${name}`;
  return owner && name && REPO_RE.test(candidate) ? candidate : null;
}