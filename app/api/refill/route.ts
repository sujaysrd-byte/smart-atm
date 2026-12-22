import { body, handler, roadIds, visitor } from "@/lib/server/http";
import { refill } from "@/lib/server/service";
import { getStore } from "@/lib/server/store";

export const POST = handler(async (request) => {
  const { atmId, closed } = await body(request);
  return refill(await getStore(), await visitor(), atmId, roadIds(closed));
});
