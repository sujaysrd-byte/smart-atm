import { randomUUID } from "node:crypto";
import {
  ATMS, MAX_WITHDRAWAL, NODES, NOTES, ROADS, cashIn, rupees,
  type AtmInfo, type Dispense, type NetworkEvent, type NetworkView, type Routes, type Stock,
} from "../network";
import * as engine from "./engine";
import type { NetworkState, Store } from "./store";

const KEEP_EVENTS = 40;
const MAX_TRIES = 6;

export class UserError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

const freshState = (version: number): NetworkState => ({
  version, events: [], stock: Object.fromEntries(ATMS.map((a) => [a.id, a.start])),
});

const add = (a: Stock, b: Stock) => a.map((n, i) => n + b[i]) as Stock;
const negate = (a: readonly number[]) => a.map((n) => (n ? -n : 0)) as Stock;

function findAtm(id: unknown): AtmInfo {
  const atm = ATMS.find((a) => a.id === id);
  if (!atm) throw new UserError("Choose one of the four ATMs.", 404);
  return atm;
}

export function viewOf(state: NetworkState, saved: boolean): NetworkView {
  const atms = ATMS.map((info) => {
    const stock = state.stock[info.id];
    const cash = cashIn(stock), capacity = cashIn(info.full);
    return { ...info, stock, cash, capacity, level: cash / capacity };
  });
  return { version: state.version, atms, refillOrder: engine.refillOrder(atms).map((i) => ATMS[i].id), events: state.events, saved };
}

export async function readNetwork(store: Store, id: string): Promise<NetworkView> {
  return viewOf((await store.load(id)) ?? freshState(0), store.saved);
}

/** Read, change, write if nobody else wrote first, otherwise start again. */
async function update<T>(store: Store, id: string, change: (now: NetworkState) => { next: NetworkState | null; result: T }) {
  for (let i = 0; i < MAX_TRIES; i++) {
    const now = (await store.load(id)) ?? freshState(0);
    const { next, result } = change(now);
    if (!next) return { result, network: viewOf(now, store.saved) };
    if (now.version === 0 && !(await store.hasRoom())) throw new UserError("Too many people are using the demo. Try again tomorrow.", 503);
    const saved = { ...next, version: now.version + 1 };
    if (await store.save(id, saved)) return { result, network: viewOf(saved, store.saved) };
  }
  throw new UserError("This ATM is busy. Try again.", 409);
}

function record(now: NetworkState, atm: AtmInfo, kind: NetworkEvent["kind"], change: Stock): NetworkState {
  const event: NetworkEvent = {
    id: randomUUID(), kind, atmId: atm.id, change, amount: Math.abs(cashIn(change)), at: new Date().toISOString(),
  };
  return {
    ...now,
    stock: { ...now.stock, [atm.id]: add(now.stock[atm.id], change) },
    events: [event, ...now.events].slice(0, KEEP_EVENTS),
  };
}

export async function withdraw(store: Store, id: string, atmId: unknown, amount: unknown) {
  const atm = findAtm(atmId);
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0) throw new UserError("Enter an amount in whole rupees.");
  if (amount > MAX_WITHDRAWAL) throw new UserError(`The limit is ${rupees(MAX_WITHDRAWAL)} per withdrawal.`);
  return update<Dispense>(store, id, (now) => {
    const result = engine.dispense(amount, NOTES, now.stock[atm.id]);
    return { result, next: result.status === "Paid" ? record(now, atm, "withdraw", negate(result.x)) : null };
  });
}

export function findRoutes(atmId: unknown, closed: readonly string[]): Routes {
  const target = NODES.indexOf(findAtm(atmId).id as (typeof NODES)[number]);
  return engine.routes(NODES.length, ROADS.map((r) => ({ ...r, closed: closed.includes(r.id) })), 0, target);
}

export async function refill(store: Store, id: string, atmId: unknown, closed: readonly string[]) {
  const atm = findAtm(atmId);
  const routes = findRoutes(atm.id, closed);
  if (routes.dijkstra.path.length === 0) throw new UserError(`No open road reaches ${atm.area}. Open a road first.`, 409);
  return update<Routes>(store, id, (now) => {
    const change = add(atm.full, negate(now.stock[atm.id]));
    return { result: routes, next: change.some(Boolean) ? record(now, atm, "refill", change) : null };
  });
}

/** Takes back the newest entry, like popping a stack. */
export function undo(store: Store, id: string) {
  return update<NetworkEvent>(store, id, (now) => {
    const [last, ...events] = now.events;
    if (!last) throw new UserError("There is nothing to undo.", 409);
    const stock = { ...now.stock, [last.atmId]: add(now.stock[last.atmId], negate(last.change)) };
    return { result: last, next: { ...now, stock, events } };
  });
}

export function reset(store: Store, id: string) {
  return update<null>(store, id, (now) => ({ result: null, next: now.version ? freshState(now.version) : null }));
}
