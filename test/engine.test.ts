import { describe, expect, test } from "vitest";
import { ATMS, NODES, NOTES, ROADS, cashIn } from "../lib/network";
import { dispense, refillOrder, routes, verify } from "../lib/server/engine";

const roads = (...closed: string[]) => ROADS.map((r) => ({ ...r, closed: closed.includes(r.id) }));
const names = (path: number[]) => path.map((i) => NODES[i]).join(" ");

describe("dispense gives the same answers as smart_atm.cpp", () => {
  test("₹1,250 is paid in 4 notes with 268 updates", () => {
    expect(dispense(1250, NOTES, [2, 5, 10, 10])).toMatchObject({ status: "Paid", notes: 4, x: [2, 1, 0, 1], bundles: 13, updates: 268 });
  });
  test("₹600 is paid in 3 × ₹200 where largest-first gets stuck", () => {
    const r = dispense(600, [500, 200, 100], [1, 3, 0]);
    expect(r).toMatchObject({ status: "Paid", notes: 3, x: [0, 3, 0], updates: 10 });
    expect(r.greedy).toEqual({ left: 100, notes: 1, x: [1, 0, 0] });
    expect(r.table?.rows).toEqual([
      [0, -1, -1, -1, -1, -1, -1], [0, -1, -1, -1, -1, 1, -1], [0, -1, 1, -1, -1, 1, -1], [0, -1, 1, -1, 2, 1, 3],
    ]);
  });
  test("note order does not matter", () => {
    expect(dispense(400, [50, 100, 200, 500], [0, 2, 1, 0])).toMatchObject({ notes: 3, x: [0, 2, 1, 0] });
  });
  test.each([[300, [500, 200], [1, 1], "Cannot pay exactly"], [75, [...NOTES], [2, 5, 10, 10], "Invalid amount"],
    [1200, [500, 200, 100], [1, 3, 0], "Invalid amount"], [0, [...NOTES], [1, 1, 1, 1], "Invalid amount"]])(
    "₹%i is refused", (w, d, c, status) => expect(dispense(w, d, c).status).toBe(status));
  test.each([[10000, 100, 28, 4216], [20000, 100, 28, 9528], [40000, 100, 28, 20728], [20000, 400, 36, 10093]])(
    "growth for ₹%i with %i of each note", (w, c, bundles, updates) =>
      expect(dispense(w, NOTES, [c, c, c, c])).toMatchObject({ bundles, updates }));
  test("amounts outside 32 bits are rejected, not wrapped", () => {
    expect(() => dispense(2 ** 32 + 600, NOTES, [1, 3, 0, 0])).toThrow(RangeError);
  });
  test("20,000 random cases match brute force", () => {
    expect(verify(7, 20_000)).toMatchObject({ tested: 20_000, wrong: 0 });
  });
});

describe("network", () => {
  test("sample cash matches the slides", () => {
    expect(ATMS.map((a) => cashIn(a.start))).toEqual([45_000, 160_000, 20_000, 55_000]);
    expect(ATMS.map((a) => Math.round((100 * cashIn(a.start)) / cashIn(a.full)))).toEqual([18, 64, 10, 22]);
  });
  test("refill order is A3, A1, A4, A2", () => {
    const order = refillOrder(ATMS.map((a) => ({ cash: cashIn(a.start), capacity: cashIn(a.full) })));
    expect(order.map((i) => ATMS[i].id)).toEqual(["A3", "A1", "A4", "A2"]);
  });
  test("routes to Unkal match the slides", () => {
    const r = routes(5, roads(), 0, 4);
    expect([names(r.dijkstra.path), r.dijkstra.cost]).toEqual(["V0 A2 A1 A4", 10]);
    expect([names(r.bfs.path), r.bfs.cost]).toEqual(["V0 A1 A4", 11]);
    expect([names(r.dfs.path), r.dfs.cost]).toEqual(["V0 A2 A3 A4", 13]);
  });
  test("closing A1–A4 sends the van the backup way", () => {
    expect(routes(5, roads("A1-A4"), 0, 4).dijkstra).toEqual({ path: [0, 2, 3, 4], cost: 13 });
  });
  test("an unreachable ATM has an empty route", () => {
    expect(routes(5, roads("A1-A4", "A3-A4"), 0, 4).dijkstra).toEqual({ path: [], cost: 0 });
  });
});
