import { useState, useEffect, useRef, useCallback } from "react";
import { RefreshCw, Plus, Trash, Pause, Play } from "lucide-react";

const DEFAULT_SITES = [
  { url: "http://localhost:8080/", title: "Website" },
  { url: "http://localhost:5173/", title: "WatchDog" },
  { url: "http://localhost:4200/", title: "Main App" },
  { url: "http://localhost:3000", title: "Backend APIs" },
];

const TIMEOUT_MS = 8000;
const HISTORY_LENGTH = 20;

const normalize = (raw) => {
  const v = raw.trim();
  if (!v) return null;
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
};

// Browsers hide the HTTP status of cross-origin requests unless the target
// sends CORS headers, so we use no-cors: if the request completes, the host
// is reachable; if it fails or times out, it is treated as down.
async function checkUrl(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const start = performance.now();
  try {
    await fetch(url, { mode: "no-cors", cache: "no-store", signal: controller.signal });
    return { up: true, ms: Math.round(performance.now() - start), at: Date.now() };
  } catch (err) {
    return {
      up: false,
      ms: null,
      at: Date.now(),
      reason: err.name === "AbortError" ? "Timed out" : "Unreachable",
    };
  } finally {
    clearTimeout(timer);
  }
}

const statusOf = (item) => {
  if (item.checking && !item.history.length) return "checking";
  const last = item.history[item.history.length - 1];
  if (!last) return "pending";
  if (!last.up) return "down";
  return last.ms > 1500 ? "slow" : "up";
};

const STATUS = {
  up: { label: "Up", dot: "bg-emerald-500", text: "text-emerald-700" },
  slow: { label: "Slow", dot: "bg-amber-500", text: "text-amber-700" },
  down: { label: "Down", dot: "bg-red-500", text: "text-red-700" },
  checking: { label: "Checking", dot: "bg-slate-400 animate-pulse", text: "text-slate-500" },
  pending: { label: "Waiting", dot: "bg-slate-300", text: "text-slate-500" },
};

export default function UrlStatusMonitor() {
  const [items, setItems] = useState(() =>
    DEFAULT_SITES.map((site) => ({ ...site, history: [], checking: false }))
  );
  const [input, setInput] = useState("");
  const [titleInput, setTitleInput] = useState("");
  const [error, setError] = useState("");
  const [intervalSec, setIntervalSec] = useState(15);
  const [paused, setPaused] = useState(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const runCheck = useCallback(async (url) => {
    setItems((prev) => prev.map((i) => (i.url === url ? { ...i, checking: true } : i)));
    const result = await checkUrl(url);
    setItems((prev) =>
      prev.map((i) =>
        i.url === url
          ? { ...i, checking: false, history: [...i.history, result].slice(-HISTORY_LENGTH) }
          : i
      )
    );
  }, []);

  const checkAll = useCallback(() => {
    itemsRef.current.forEach((i) => runCheck(i.url));
  }, [runCheck]);

  // Initial check, then repeat on the chosen interval.
  useEffect(() => {
    if (paused) return;
    checkAll();
    const id = setInterval(checkAll, intervalSec * 1000);
    return () => clearInterval(id);
  }, [paused, intervalSec, checkAll]);

  const addUrl = (event) => {
    event.preventDefault();
    const url = normalize(input);
    if (!url) return;
    try {
      new URL(url);
    } catch {
      setError("Enter a valid address, like example.com");
      return;
    }
    if (items.some((i) => i.url === url)) {
      setError("That address is already on the list");
      return;
    }
    setError("");
    setInput("");
    setTitleInput("");
    setItems((prev) => [
      ...prev,
      { url, title: titleInput.trim(), history: [], checking: false },
    ]);
    runCheck(url);
  };

  const removeUrl = (url) => setItems((prev) => prev.filter((i) => i.url !== url));

  const counts = items.reduce(
    (acc, i) => {
      const s = statusOf(i);
      if (s === "up" || s === "slow") acc.up++;
      else if (s === "down") acc.down++;
      return acc;
    },
    { up: 0, down: 0 }
  );

  return (
    <div className="status-page">
      <div className="status-controls">
        <form onSubmit={addUrl} className="repo-form">
          <input
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="Page title (optional)"
            aria-label="Page title"
          />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Add an address, like example.com"
            aria-label="Address to monitor"
          />
          <button type="submit" className="primary">
            <Plus size={16} /> Add address
          </button>
        </form>
        {error && <p className="error small">{error}</p>}

        <div className="filters status-toolbar">
          <div className="status-actions">
            <button type="button" onClick={checkAll}>
              <RefreshCw size={14} /> Check now
            </button>
            <button type="button" onClick={() => setPaused((p) => !p)}>
              {paused ? <Play size={14} /> : <Pause size={14} />}
              {paused ? "Resume checks" : "Pause checks"}
            </button>
          </div>

          <label className="muted">
            Check every
            <select
              value={intervalSec}
              onChange={(e) => setIntervalSec(Number(e.target.value))}
            >
              <option value={5}>5 seconds</option>
              <option value={15}>15 seconds</option>
              <option value={30}>30 seconds</option>
              <option value={60}>1 minute</option>
            </select>
          </label>
        </div>
      </div>

      <section className="panel">
        <div className="section-head">
          <h2>Site status <span className="counter">{items.length}</span></h2>
          <span className="muted" aria-live="polite">
            {counts.up} up, {counts.down} down
          </span>
        </div>
        {items.length === 0 ? (
          <p className="muted">Nothing to monitor yet. Add an address above to start checking it.</p>
        ) : (
          <ul>
            {items.map((item) => {
              const s = statusOf(item);
              const st = STATUS[s];
              const last = item.history[item.history.length - 1];
              return (
                <li key={item.url} className="status-item">
                  <span className={`status-dot ${st.dot}`} />
                  <div className="body">
                    <a
                      className="status-item-link"
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {item.title || item.url}
                    </a>
                    {item.title && <div className="meta">{item.url}</div>}
                    <div className={`meta ${st.text}`}>
                      {st.label}
                      {last?.up && ` · ${last.ms} ms`}
                      {last && !last.up && ` · ${last.reason}`}
                      {last && (
                        <span className="muted">
                          {" "}· checked {new Date(last.at).toLocaleTimeString()}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="status-bars" aria-label="Recent checks">
                    {item.history.map((h, idx) => (
                      <span
                        key={idx}
                        title={h.up ? `${h.ms} ms` : h.reason}
                        className={`status-bar ${h.up ? "success" : "danger"}`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeUrl(item.url)}
                    aria-label={`Remove ${item.title || item.url}`}
                    className="status-remove"
                  >
                    <Trash size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <p className="muted status-footnote">
          Browsers hide HTTP status codes for other sites, so "Up" means the address responded
          within {TIMEOUT_MS / 1000} seconds. Responses slower than 1.5 seconds show as Slow.
        </p>
      </section>
    </div>
  );
}
