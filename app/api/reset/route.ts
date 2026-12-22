import { handler, visitor } from "@/lib/server/http";
import { reset } from "@/lib/server/service";
import { getStore } from "@/lib/server/store";

export const POST = handler(async () => reset(await getStore(), await visitor()));
