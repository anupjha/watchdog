// Local development server. On Netlify, /api/prs is served by netlify/functions/prs.mjs.
import express from "express";
import { existsSync } from "node:fs";
import { getPrs } from "./lib/prs.js";

const PORT = process.env.PORT || 3001;
const app = express();

app.get("/api/prs", async (req, res) => {
  const { status, body } = await getPrs(req.query.days, req.query.repos);
  res.status(status).json(body);
});

if (existsSync("dist")) {
  app.use(express.static("dist"));
}

app.listen(PORT, () => console.log(`API on http://localhost:${PORT}`));
