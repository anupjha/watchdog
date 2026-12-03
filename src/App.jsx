import { Logo, PrIcon } from "./Logo.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import UrlStatusMonitor from "./UrlStatusMonitor.jsx";
import {
  compareAndStore, notifyMerged, clearHistory, readSynced, writeSynced,
  readRepos, writeRepos, parseRepoInput,
} from "./mergeHistory.js";

const REFRESH_MS = 60_000;
const DAYS_KEY = "pr-tracker:history-days";
const DAY_OPTIONS = [1, 3, 7, 14, 30, 60, 90];
const DEFAULT_DAYS = 7;

function readDays() {
  try {
    const n = parseInt(localStorage.getItem(DAYS_KEY), 10);
    return DAY_OPTIONS.includes(n) ? n : DEFAULT_DAYS;
  } catch {
    return DEFAULT_DAYS;
  }
}

function timeAgo(iso) {
  const sec = Math.max(0, Math.floor((Date.now() - new Date(iso)) / 1000));
  const plural = (n, unit) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (sec < 60) return "just now";
  if (sec < 3600) return `${Math.floor(sec / 60)} min ago`;
  if (sec < 86_400) return plural(Math.floor(sec / 3600), "hour");
  const days = Math.floor(sec / 86_400);
  if (days === 1) return "Yesterday";
  if (days < 7) return plural(days, "day");
  if (days < 30) return plural(Math.floor(days / 7), "week");
  return plural(Math.floor(days / 30), "month");
}

function age(iso) {
  const days = Math.floor((Date.now() - new Date(iso)) / 86_400_000);
  if (days < 1) return "today";
  return days === 1 ? "1 day" : `${days} days`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState("pulls");
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [repo, setRepo] = useState("all");
  const [showDrafts, setShowDrafts] = useState(true);
  const [query, setQuery] = useState("");
  const [history, setHistory] = useState({});
  const [days, setDays] = useState(readDays);
  const skipNotify = useRef(false);
  const [synced, setSynced] = useState(readSynced);
  const [repos, setRepos] = useState(readRepos);
  const [repoInput, setRepoInput] = useState("");
  const [repoError, setRepoError] = useState(null);
  const reqId = useRef(0);
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000); // keep "x min ago" fresh
    return () => clearInterval(id);
  }, []);
  const reposKey = repos.join(",");
  const [permission, setPermission] = useState(
    "Notification" in window ? Notification.permission : "unsupported"
  );

  async function load(silent = false) {
    const mine = ++reqId.current;
    try {
      const res = await fetch(`/api/prs?days=${days}&repos=${encodeURIComponent(repos.join(","))}`);
      const json = await res.json();
      if (mine !== reqId.current) return; // a newer request superseded this one
      if (!res.ok) throw new Error(json.error || "Request failed");
      setData(json);
      setError(null);

      const { history, fresh } = compareAndStore(json.merged);
      setHistory(history);
      if (fresh.length && !silent) notifyMerged(fresh, json.baseBranch);
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    // Widening the window pulls in older merges: store them without notifying.
    load(skipNotify.current);
    skipNotify.current = false;
    const id = setInterval(() => load(), REFRESH_MS);
    return () => clearInterval(id);
  }, [days, reposKey]);

  function addRepo(e) {
    e.preventDefault();
    const repoName = parseRepoInput(repoInput);
    if (!repoName) {
      setRepoError("Enter a repository as owner/name, for example facebook/react.");
      return;
    }
    if (repos.some((r) => r.toLowerCase() === repoName.toLowerCase())) {
      setRepoError(`${repoName} is already tracked.`);
      return;
    }
    if (repos.length >= 50) {
      setRepoError("You can track up to 50 repositories.");
      return;
    }
    const next = [...repos, repoName];
    writeRepos(next);
    skipNotify.current = true; // do not notify for the new repo's existing merges
    setRepos(next);
    setRepoInput("");
    setRepoError(null);
  }

  function removeRepo(name) {
    const next = repos.filter((r) => r !== name);
    writeRepos(next);
    skipNotify.current = true;
    setRepos(next);
    if (repo === name) setRepo("all");
  }

  function onDaysChange(e) {
    const n = Number(e.target.value);
    try { localStorage.setItem(DAYS_KEY, String(n)); } catch {}
    skipNotify.current = true;
    setDays(n);
  }

  async function enableNotifications() {
    setPermission(await Notification.requestPermission());
  }

  function toggleSynced(id) {
    setSynced((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = new Date().toISOString();
      writeSynced(next);
      return next;
    });
  }

  function onClearHistory() {
    clearHistory();
    setHistory({});
  }

  const prs = useMemo(() => {
    if (!data) return [];
    const q = query.toLowerCase();
    return data.prs.filter(
      (p) =>
        (repo === "all" || p.repo === repo) &&
        (showDrafts || !p.draft) &&
        (!q || `${p.title} ${p.author}`.toLowerCase().includes(q))
    );
  }, [data, repo, showDrafts, query]);

  const repoSet = useMemo(() => new Set(repos.map((r) => r.toLowerCase())), [repos]);

  const mergedList = useMemo(
    () =>
      Object.values(history)
        .filter((p) => repoSet.has(p.repo.toLowerCase()))
        .filter((p) => repo === "all" || p.repo === repo)
        .filter((p) => Date.now() - new Date(p.mergedAt) <= days * 86_400_000)
        .sort((a, b) => new Date(b.mergedAt) - new Date(a.mergedAt)),
    [history, repo, days, repoSet]
  );

  const unsyncedCount = mergedList.filter((p) => !synced[p.id]).length;

  return (
    <>
      <header className="app-header">
        <div className="brand">
          <Logo size={32} />
          <span className="brand-name">WatchDog</span>
        </div>
        <div className="actions">
          {permission === "default" && (
            <button onClick={enableNotifications}>Enable notifications</button>
          )}
          {permission === "denied" && (
            <span className="header-note">Notifications blocked in browser settings</span>
          )}
          <button onClick={() => load()}>Refresh</button>
        </div>
      </header>

      <main>
        <div className="page-tabs" role="tablist" aria-label="Content tabs">
          <button
            type="button"
            id="pulls-tab"
            role="tab"
            aria-selected={activeTab === "pulls"}
            aria-controls="page-tabpanel"
            tabIndex={activeTab === "pulls" ? 0 : -1}
            className={activeTab === "pulls" ? "tab active" : "tab"}
            onClick={() => setActiveTab("pulls")}
          >
            Pull requests
          </button>
          <button
            type="button"
            id="status-tab"
            role="tab"
            aria-selected={activeTab === "status"}
            aria-controls="page-tabpanel"
            tabIndex={activeTab === "status" ? 0 : -1}
            className={activeTab === "status" ? "tab active" : "tab"}
            onClick={() => setActiveTab("status")}
          >
            Status
          </button>
        </div>

        <div
          id="page-tabpanel"
          role="tabpanel"
          aria-labelledby={activeTab === "status" ? "status-tab" : "pulls-tab"}
          tabIndex={0}
        >
          {activeTab === "status" ? (
            <UrlStatusMonitor />
          ) : (
            <>
            <section className="repos">
              <form onSubmit={addRepo} className="repo-form">
                <input
                  placeholder="Add repository, e.g. facebook/react"
                  value={repoInput}
                  onChange={(e) => { setRepoInput(e.target.value); setRepoError(null); }}
                  aria-label="Repository to add"
                />
                <button type="submit" className="primary">Add repo</button>
              </form>
              {repoError && <p className="error small">{repoError}</p>}
              {repos.length > 0 && (
                <ul className="chips">
                  {repos.map((r) => (
                    <li key={r}>
                      {r}
                      <button type="button" onClick={() => removeRepo(r)} aria-label={`Remove ${r}`}>×</button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="filters">
              <select value={repo} onChange={(e) => setRepo(e.target.value)}>
                <option value="all">All repositories</option>
                {repos.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <input
                placeholder="Search title or author"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <label>
                <input
                  type="checkbox"
                  checked={showDrafts}
                  onChange={(e) => setShowDrafts(e.target.checked)}
                />
                Show drafts
              </label>
            </div>

            {error && <p className="error">Could not load PRs: {error}</p>}
            {!data && !error && <p className="muted">Loading…</p>}
            <section className="panel">
              <div className="section-head">
                <h2>
                  Merged to {data?.baseBranch ?? "main"} <span className="counter">{mergedList.length}</span>
                  {unsyncedCount > 0 && <span className="muted count"> {unsyncedCount} not synced</span>}
                </h2>
                <div className="actions">
                  <label className="muted">
                    Show last{" "}
                    <select value={days} onChange={onDaysChange}>
                      {DAY_OPTIONS.map((d) => (
                        <option key={d} value={d}>{d === 1 ? "1 day" : `${d} days`}</option>
                      ))}
                    </select>
                  </label>
                  {Object.keys(history).length > 0 && <button onClick={onClearHistory}>Clear history</button>}
                </div>
              </div>
              {repos.length === 0 ? null : mergedList.length === 0 ? (
                <p className="muted">
                  No merges to {data?.baseBranch ?? "main"} in the last {days === 1 ? "day" : `${days} days`}.
                  New merges trigger a notification while this tab is open.
                </p>
              ) : (
                <ul>
                  {mergedList.map((p) => (
                    <li key={p.id} className={synced[p.id] ? "is-synced" : ""}>
                      <img src={p.avatar} alt="" width="32" height="32" />
                      <div className="body">
                        <div className="title"><PrIcon /><div className="title"><PrIcon merged /><a href={p.url} target="_blank" rel="noopener noreferrer">{p.title}</a></div></div>
                        <div className="meta">
                          {p.repo}#{p.number} by {p.author}, merged <time dateTime={p.mergedAt} title={new Date(p.mergedAt).toLocaleString()}>{timeAgo(p.mergedAt)}</time>
                        </div>
                      </div>
                      <label className="sync" title={synced[p.id] ? `Synced ${new Date(synced[p.id]).toLocaleString()}` : ""}>
                        <input
                          type="checkbox"
                          checked={!!synced[p.id]}
                          onChange={() => toggleSynced(p.id)}
                        />
                        Synced to local
                      </label>
                      <a className="view" href={p.url} target="_blank" rel="noopener noreferrer">View merged PR</a>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel">
              <div className="section-head">
                <h2>Open pull requests <span className="counter">{prs.length}</span></h2>
              </div>
              {repos.length === 0 && <p className="muted">Add a repository above to start tracking its pull requests.</p>}
              {repos.length > 0 && data && prs.length === 0 && <p className="muted">No open PRs match these filters.</p>}
              <ul>
                {prs.map((p) => (
                  <li key={p.id}>
                    <img src={p.avatar} alt="" width="32" height="32" />
                    <div className="body">
                      <a href={p.url} target="_blank" rel="noopener noreferrer">{p.title}</a>
                      <div className="meta">
                        {p.repo}#{p.number} by {p.author}, opened {age(p.createdAt)} ago, updated {age(p.updatedAt)} ago
                      </div>
                      <div className="tags">
                        {p.draft && <span className="tag draft">Draft</span>}
                        {p.labels.map((l) => (
                          <span key={l.name} className="tag" style={{ borderColor: `#${l.color}` }}>
                            {l.name}
                          </span>
                        ))}
                      </div>
                    </div>
                    <a className="view" href={p.url} target="_blank" rel="noopener noreferrer">View PR</a>
                  </li>
                ))}
              </ul>
            </section>

            {data && (
              <footer className="muted">
                Updated {new Date(data.fetchedAt).toLocaleTimeString()}. Refreshes every minute.
              </footer>
            )}
            </>
          )}
        </div>
      </main>
    </>
  );
}