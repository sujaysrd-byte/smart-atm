import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import type { MongoClient } from "mongodb";
import { cashIn } from "../lib/network";
import { MemoryStore, MongoStore, type Store } from "../lib/server/store";
import { readNetwork, refill, reset, undo, withdraw } from "../lib/server/service";

let mongo: MongoMemoryServer, client: MongoClient, mongoStore: MongoStore;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  ({ store: mongoStore, client } = await MongoStore.connect(mongo.getUri(), "smart_atm_test"));
}, 300_000);
afterAll(async () => { await client?.close(); await mongo?.stop(); });

const cashOf = async (store: Store, id: string, atm: string) => (await readNetwork(store, id)).atms.find((a) => a.id === atm)!.cash;

describe.each([["MongoDB", () => mongoStore as Store], ["memory", () => new MemoryStore() as Store]])("%s", (_name, make) => {
  test("a withdrawal is saved, listed and can be undone", async () => {
    const store = make();
    const { result, network } = await withdraw(store, "a", "A3", 600);
    expect(result).toMatchObject({ status: "Paid", x: [0, 3, 0, 0], greedy: { left: 100 } });
    expect(network.events[0]).toMatchObject({ kind: "withdraw", atmId: "A3", amount: 600 });
    expect(await cashOf(store, "a", "A3")).toBe(19_400);
    await undo(store, "a");
    expect(await cashOf(store, "a", "A3")).toBe(20_000);
    await expect(undo(store, "a")).rejects.toThrow("nothing to undo");
  });

  test("a refused amount changes nothing", async () => {
    const store = make();
    expect((await withdraw(store, "b", "A3", 100)).result.status).toBe("Cannot pay exactly");
    expect((await withdraw(store, "b", "A3", 75)).result.status).toBe("Invalid amount");
    expect((await readNetwork(store, "b")).events).toEqual([]);
  });

  test("a refill fills the ATM and moves it to the back of the queue", async () => {
    const store = make();
    const { result, network } = await refill(store, "c", "A3", []);
    expect(result.dijkstra).toEqual({ path: [0, 2, 3], cost: 10 });
    expect(network.atms[2].level).toBe(1);
    expect(network.refillOrder).toEqual(["A1", "A4", "A2", "A3"]);
    await undo(store, "c");
    expect(await cashOf(store, "c", "A3")).toBe(20_000);
    await reset(store, "c");
    expect((await readNetwork(store, "c")).events).toEqual([]);
  });

  test("parallel withdrawals never lose or overspend cash", async () => {
    const store = make();
    const tries = await Promise.allSettled(Array.from({ length: 5 }, () => withdraw(store, "d", "A3", 6000)));
    const paid = tries.filter((t) => t.status === "fulfilled" && t.value.result.status === "Paid").length;
    const network = await readNetwork(store, "d");
    expect(paid).toBe(3); // ₹20,000 covers three withdrawals of ₹6,000
    expect(cashIn(network.atms[2].stock)).toBe(20_000 - paid * 6000);
    expect(Math.min(...network.atms[2].stock)).toBeGreaterThanOrEqual(0);
  });

  test("resetting an untouched network stores nothing", async () => {
    const store = make();
    await reset(store, "untouched");
    expect(await store.load("untouched")).toBeNull();
  });

  test("visitors do not share cash", async () => {
    const store = make();
    await withdraw(store, "e", "A1", 1000);
    expect(await cashOf(store, "f", "A1")).toBe(45_000);
  });

  test.each([["1000"], [1.5], [-5], [0], [2 ** 32 + 600], [null]])("amount %s is rejected", async (amount) => {
    await expect(withdraw(make(), "g", "A1", amount)).rejects.toThrow();
  });
});
