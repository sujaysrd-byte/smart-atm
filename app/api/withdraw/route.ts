import { body, handler, visitor } from "@/lib/server/http";
import { withdraw } from "@/lib/server/service";
import { getStore } from "@/lib/server/store";

export const POST = handler(async (request) => {
  const { atmId, amount } = await body(request);
  return withdraw(await getStore(), await visitor(), atmId, amount);
});
