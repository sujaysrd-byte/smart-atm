import type { Dispense, Routes } from "../network";
import { ENGINE_WASM } from "./engine-wasm";

interface Exports {
  memory: WebAssembly.Memory;
  _initialize(): void;
  input(): number;
  output(): number;
  atm_dispense(amount: number, notes: number): number;
  atm_refill_order(count: number): number;
  atm_routes(nodes: number, roads: number, from: number, to: number): number;
  atm_verify(seed: number, cases: number): number;
}

const MAX_INT32 = 2_147_483_647;
const MAX_INPUT = 256; // matches engine.cpp
const WASI_NOT_SUPPORTED = 52;

let engine: Exports | null = null;

function load(): Exports {
  const wasm = new WebAssembly.Module(Buffer.from(ENGINE_WASM, "base64"));
  // The engine does no file or clock work, so every system call can answer "not supported".
  const system = Object.fromEntries(
    WebAssembly.Module.imports(wasm).map(({ name }) => [name, () => WASI_NOT_SUPPORTED]),
  );
  const started = new WebAssembly.Instance(wasm, { wasi_snapshot_preview1: system }).exports as unknown as Exports;
  started._initialize();
  return started;
}

function call<T>(numbers: readonly number[], run: (e: Exports) => number): T {
  if (numbers.length > MAX_INPUT || numbers.some((n) => !Number.isInteger(n) || Math.abs(n) > MAX_INT32)) {
    throw new RangeError("Engine input must be 32-bit integers");
  }
  engine ??= load();
  try {
    new Int32Array(engine.memory.buffer, engine.input(), numbers.length).set(numbers);
    const length = run(engine);
    const text = Buffer.from(new Uint8Array(engine.memory.buffer, engine.output(), length)).toString("utf8");
    return JSON.parse(text) as T;
  } catch (error) {
    engine = null; // a trapped module cannot be trusted, so the next call starts a fresh one
    throw error;
  }
}

export function dispense(amount: number, notes: readonly number[], stock: readonly number[]): Dispense {
  if (!Number.isInteger(amount) || Math.abs(amount) > MAX_INT32) throw new RangeError("Amount must be a 32-bit integer");
  return call([...notes, ...stock], (e) => e.atm_dispense(amount, notes.length));
}

/** Indexes of the ATMs, emptiest first. */
export function refillOrder(levels: readonly { cash: number; capacity: number }[]): number[] {
  return call(levels.flatMap((l) => [l.cash, l.capacity]), (e) => e.atm_refill_order(levels.length));
}

export function routes(
  nodes: number, roads: readonly { u: number; v: number; cost: number; closed: boolean }[], from: number, to: number,
): Routes {
  return call(roads.flatMap((r) => [r.u, r.v, r.cost, r.closed ? 1 : 0]), (e) => e.atm_routes(nodes, roads.length, from, to));
}

export function verify(seed: number, cases: number): { tested: number; paid: number; wrong: number } {
  return call([seed, cases], (e) => e.atm_verify(seed, cases));
}
