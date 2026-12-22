import { body, handler, roadIds } from "@/lib/server/http";
import { findRoutes } from "@/lib/server/service";

export const POST = handler(async (request) => {
  const { atmId, closed } = await body(request);
  return findRoutes(atmId, roadIds(closed));
});
