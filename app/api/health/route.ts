import { dispense } from "@/lib/server/engine";
import { handler } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

export const GET = handler(async () => ({
  engine: dispense(600, [500, 200, 100], [1, 3, 0]).notes === 3,
  database: (await getStore()).saved,
}));
