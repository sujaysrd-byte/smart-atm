import { randomInt } from "node:crypto";
import { verify } from "@/lib/server/engine";
import { handler } from "@/lib/server/http";

const CASES = 2000;

export const POST = handler(async () => {
  const started = performance.now();
  const result = verify(randomInt(1, 1_000_000), CASES);
  return { ...result, ms: Math.round(performance.now() - started) };
});
