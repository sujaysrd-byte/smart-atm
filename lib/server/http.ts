import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ROADS } from "../network";
import { UserError } from "./service";

const COOKIE = "satm_network";
const COOKIE_SECONDS = 3 * 24 * 60 * 60;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MAX_BODY = 2000;
const WINDOW_MS = 60_000, MAX_PER_WINDOW = 600; // a whole class can share one address;

const hits = new Map<string, { count: number; until: number }>();

function limit(request: Request) {
  const who = request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const now = Date.now();
  if (hits.size > 5000) for (const [key, entry] of hits) if (entry.until <= now) hits.delete(key);
  const seen = hits.get(who);
  const entry = seen && seen.until > now ? { ...seen, count: seen.count + 1 } : { count: 1, until: now + WINDOW_MS };
  hits.set(who, entry);
  if (entry.count > MAX_PER_WINDOW) throw new UserError("Too many requests. Wait a minute and try again.", 429);
}

/** Every visitor gets their own copy of the network, so nobody can empty it for others. */
export async function visitor(): Promise<string> {
  const jar = await cookies();
  const known = jar.get(COOKIE)?.value;
  const id = known && UUID.test(known) ? known : randomUUID();
  jar.set(COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: COOKIE_SECONDS, path: "/" });
  return id;
}

export async function body(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new UserError("The request is too large.", 413);
  try {
    const data: unknown = JSON.parse(text || "{}");
    if (data && typeof data === "object" && !Array.isArray(data)) return data as Record<string, unknown>;
  } catch { /* falls through to the message below */ }
  throw new UserError("The request is not valid JSON.");
}

export function roadIds(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || !value.every((id) => ROADS.some((r) => r.id === id))) throw new UserError("Unknown road.");
  return value as string[];
}

export const handler = (run: (request: Request) => Promise<unknown>) => async (request: Request) => {
  try {
    limit(request);
    return NextResponse.json(await run(request), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof UserError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error(error);
    return NextResponse.json({ error: "The server could not finish this. Try again in a moment." }, { status: 500 });
  }
};
