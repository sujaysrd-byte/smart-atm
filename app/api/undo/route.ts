import { handler, visitor } from "@/lib/server/http";
import { undo } from "@/lib/server/service";
import { getStore } from "@/lib/server/store";

export const POST = handler(async () => undo(await getStore(), await visitor()));
