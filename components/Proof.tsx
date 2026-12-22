"use client";
import { useEffect, useState } from "react";
import { NOTES, rupees, type Dispense } from "@/lib/network";
import { api, messageOf } from "./useNetwork";

const PRESETS: { name: string; amount: number; stock: number[] }[] = [
  { name: "Greedy gets stuck", amount: 600, stock: [1, 3, 0, 0] },
  { name: "Everything in stock", amount: 1250, stock: [2, 5, 10, 10] },
  { name: "Cannot be paid", amount: 300, stock: [1, 1, 0, 0] },
  { name: "Not a multiple of ₹50", amount: 75, stock: [2, 5, 10, 10] },
];

// Measured with smart_atm.cpp and checked again in test/engine.test.ts.
const GROWTH = [
  { amount: 10000, stock: 100, n: 200, s: 28, updates: 4216 },
  { amount: 20000, stock: 100, n: 400, s: 28, updates: 9528 },
  { amount: 40000, stock: 100, n: 800, s: 28, updates: 20728 },
  { amount: 20000, stock: 400, n: 400, s: 36, updates: 10093 },
];
const MOST = Math.max(...GROWTH.map((g) => g.updates));

const REASONS = [
  ["Bundles lose nothing", "Groups of 1, 2, 4 and so on, plus the rest, can make every count from 0 up to the stock, and never more."],
  ["The table is right at every row", "For each bundle, the best answer either skips it or uses it once. The table keeps the smaller of the two."],
  ["No bundle is used twice", "Amounts are filled from high to low, so each lookup still holds its value from before the bundle was added."],
  ["The trace back is exact", "Each bundle is checked once, last to first. The notes add up to the amount and stay within stock."],
];

function LabTable({ result }: { result: Dispense }) {
  if (!result.table) return null;
  const { rows, bundles } = result.table;
  return (
    <div className="lab-scroll" data-lenis-prevent-horizontal tabIndex={0} role="region" aria-label="Fewest notes for each amount">
      <table className="lab-table">
        <thead><tr><th scope="col">Bundle added</th>{rows[0].map((_, i) => <th scope="col" key={i}>{i * result.g}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              <th scope="row">{r === 0 ? "Start" : `${bundles[r - 1][1]} × ₹${bundles[r - 1][0]}`}</th>
              {row.map((v, a) => <td key={a} className={r > 0 && v !== rows[r - 1][a] ? `n${bundles[r - 1][0]}` : ""}>{v < 0 ? "" : v}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function verdict(r: Dispense, amount: number) {
  if (r.status !== "Paid") return r.status === "Invalid amount" ? `${rupees(amount)} is not a valid amount for this stock` : `No combination makes ${rupees(amount)}`;
  return NOTES.map((n, i) => (r.x[i] ? `${r.x[i]} × ₹${n}` : "")).filter(Boolean).join(" + ");
}

function Lab() {
  const [amount, setAmount] = useState("600");
  const [stock, setStock] = useState(["1", "3", "0", "0"]);
  const [result, setResult] = useState<{ value: Dispense; amount: number } | null>(null);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    const wait = setTimeout(() => {
      const wanted = Number(amount);
      api<Dispense>("lab", { amount: wanted, stock: stock.map(Number) }, abort.signal).then(
        (value) => { setResult({ value, amount: wanted }); setProblem(""); },
        (e: unknown) => { if (!abort.signal.aborted) setProblem(messageOf(e)); });
    }, 250);
    return () => { clearTimeout(wait); abort.abort(); };
  }, [amount, stock]);

  const digits = (s: string) => s.replace(/\D/g, "").slice(0, 5);
  const greedy = result?.value.greedy;
  return (
    <div className="lab">
      <div className="lab-form">
        <div className="quick">
          {PRESETS.map((p) => <button type="button" key={p.name} onClick={() => { setAmount(String(p.amount)); setStock(p.stock.map(String)); }}>{p.name}</button>)}
        </div>
        <label className="amount">Amount<span><i aria-hidden="true">₹</i><input inputMode="numeric" value={amount} onChange={(e) => setAmount(digits(e.target.value))} /></span></label>
        <fieldset className="counts">
          <legend>Notes in stock</legend>
          {NOTES.map((n, i) => (
            <label key={n} className={`n${n}`}>₹{n}
              <input inputMode="numeric" value={stock[i]} onChange={(e) => setStock(stock.map((s, j) => (j === i ? digits(e.target.value) : s)))} />
            </label>
          ))}
        </fieldset>
      </div>
      <div className="lab-result">
        {problem && <p className="message" role="alert">{problem}</p>}
        {!problem && result && (
          <>
            <p className="big" role="status">{verdict(result.value, result.amount)}</p>
            {greedy && <p>{result.value.status === "Paid" ? `${result.value.notes} notes, ${result.value.updates.toLocaleString("en-IN")} table updates. ` : ""}
              Largest note first: {greedy.left ? `stuck with ${rupees(greedy.left)} unpaid.` : `${greedy.notes} notes.`}</p>}
            <LabTable result={result.value} />
          </>
        )}
      </div>
    </div>
  );
}

function Verify() {
  const [run, setRun] = useState<{ tested: number; paid: number; wrong: number; ms: number } | null>(null);
  const [state, setState] = useState<"idle" | "busy" | string>("idle");
  const start = async () => {
    setState("busy");
    try { setRun(await api("verify", {})); setState("idle"); } catch (e) { setState(messageOf(e)); }
  };
  return (
    <div className="verify">
      <div>
        <h3>Compare it with every possible combination</h3>
        <p>The server picks 2,000 random requests, tries all combinations for each one, and checks that the dispenser found the fewest notes.</p>
        <button className="button" type="button" disabled={state === "busy"} onClick={() => void start()}>{state === "busy" ? "Checking…" : "Run 2,000 random cases"}</button>
      </div>
      <p className="score" role="status">
        {run && state !== "busy" && <><b>{run.wrong} wrong</b> out of {run.tested.toLocaleString("en-IN")}. {run.paid.toLocaleString("en-IN")} could be paid. Took {run.ms} ms.</>}
        {state !== "idle" && state !== "busy" && state}
      </p>
    </div>
  );
}

export function Proof() {
  return (
    <section className="proof" id="proof">
      <div className="wrap">
        <h2>Try to beat it</h2>
        <p className="lead">Choose any amount and any stock. The same C++ code fills the table again each time you type.</p>
        <Lab />
        <Verify />
        <div className="split">
          <div>
            <h3>Why the answer is always the fewest notes</h3>
            <dl className="reasons">{REASONS.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
          </div>
          <div>
            <h3>Twice the amount is about twice the work</h3>
            <p>Time and space are O(n · S), where n is the amount in steps and S is the number of bundles. More stock adds only a bundle or so per note.</p>
            <table className="growth">
              <thead><tr><th scope="col">Amount</th><th scope="col">Each note</th><th scope="col">n × S</th><th scope="col">Table updates</th></tr></thead>
              <tbody>{GROWTH.map((g) => (
                <tr key={g.amount + "-" + g.stock}><td>{rupees(g.amount)}</td><td>{g.stock}</td><td>{g.n} × {g.s}</td>
                  <td><i style={{ width: `${(g.updates / MOST) * 100}%` }} /><span>{g.updates.toLocaleString("en-IN")}</span></td></tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
