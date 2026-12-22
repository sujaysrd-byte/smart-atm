import { handler, visitor } from "@/lib/server/http";
import { readNetwork } from "@/lib/server/service";
import { getStore } from "@/lib/server/store";

export const GET = handler(async () => readNetwork(await getStore(), await visitor()));
