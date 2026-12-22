import type { Route } from "../network";
import type { Screen } from "./machine";
import type { Stage } from "./stage";

/** What the consoles have asked the 3D stage to show. The stage picks it up once it has loaded. */
export const bridge = {
  stage: null as Stage | null,
  screen: { title: "Gokul Road", value: "₹600", note: "Press Withdraw", tone: "idle" } as Screen,
  levels: null as number[] | null,
  closed: [] as readonly string[],
  route: null as Route | null,
};
