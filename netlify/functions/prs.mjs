import { getPrs } from "../../lib/prs.js";

export default async (req) => {
  const params = new URL(req.url).searchParams;
  const { status, body } = await getPrs(params.get("days"), params.get("repos"));
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
};

export const config = { path: "/api/prs" };
