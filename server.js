import express from "express";
import { existsSync } from "node:fs";

const PORT = process.env.PORT || 3001;
const TOKEN = process.env.GITHUB_TOKEN;
const BASE_BRANCH = process.env.BASE_BRANCH || "main";
const DEFAULT_DAYS = 7;
const MAX_DAYS = 90;
const MAX_REPOS = 50;
const MAX_QUERY_LEN = 240; // GitHub search queries are limited to 256 characters
const CACHE_MS = 60_000;
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

const app = express();
const cache = new Map(); // "days|repos" -> { at, data }

async function search(q) {
  const url = `https://api.github.com/search/issues?per_page=100&sort=updated&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "pr-tracker",
      ...(TOKEN && { Authorization: `Bearer ${TOKEN}` }),
    },
  });
  if (!res.ok) throw new Error(`GitHub responded ${res.status}: ${await res.text()}`);
  const json = await res.json();
  return json.items.map((pr) => ({
    id: pr.id,
    number: pr.number,
    title: pr.title,
    url: pr.html_url,
    repo: pr.repository_url.replace("https://api.github.com/repos/", ""),
    author: pr.user.login,
    avatar: pr.user.avatar_url,
    draft: pr.draft,
    labels: pr.labels.map((l) => ({ name: l.name, color: l.color })),
    createdAt: pr.created_at,
    updatedAt: pr.updated_at,
    mergedAt: pr.pull_request?.merged_at || pr.closed_at,
  }));
}

// Splits repos into groups that keep each query under GitHub's length limit,
// runs one search per group, and merges the results.
async function searchRepos(prefix, repos) {
  const chunks = [];
  let current = [];
  let len = prefix.length;
  for (const r of repos) {
    const add = ` repo:${r}`.length;
    if (current.length && len + add > MAX_QUERY_LEN) {
      chunks.push(current);
      current = [];
      len = prefix.length;
    }
    current.push(r);
    len += add;
  }
  if (current.length) chunks.push(current);

  const results = await Promise.all(
    chunks.map((c) => search(`${prefix} ${c.map((r) => `repo:${r}`).join(" ")}`))
  );
  const seen = new Map();
  for (const item of results.flat()) seen.set(item.id, item);
  return [...seen.values()].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

async function fetchAll(repos, days) {
  if (repos.length === 0) return { prs: [], merged: [] };
  const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const [prs, merged] = await Promise.all([
    searchRepos("is:pr is:open", repos),
    searchRepos(`is:pr is:merged base:${BASE_BRANCH} merged:>=${since}`, repos),
  ]);
  return { prs, merged };
}

app.get("/api/prs", async (req, res) => {
  try {
    const parsed = parseInt(req.query.days, 10);
    const days = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 1), MAX_DAYS) : DEFAULT_DAYS;

    const requested = String(req.query.repos || "").split(",").map((r) => r.trim()).filter(Boolean);
    const invalid = requested.filter((r) => !REPO_RE.test(r));
    if (invalid.length) return res.status(400).json({ error: `Invalid repo name: ${invalid[0]}` });
    const repos = [...new Set(requested)].slice(0, MAX_REPOS).sort((a, b) => a.localeCompare(b));

    const key = `${days}|${repos.join(",").toLowerCase()}`;
    let entry = cache.get(key);
    if (!entry || Date.now() - entry.at > CACHE_MS) {
      entry = { at: Date.now(), data: await fetchAll(repos, days) };
      cache.set(key, entry);
      for (const [k, v] of cache) if (Date.now() - v.at > CACHE_MS * 5) cache.delete(k);
    }
    res.json({ fetchedAt: entry.at, baseBranch: BASE_BRANCH, days, ...entry.data });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

if (existsSync("dist")) {
  app.use(express.static("dist"));
}

app.listen(PORT, () => console.log(`API on http://localhost:${PORT}`));