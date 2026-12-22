"use client";
import { useEffect, useState, type FormEvent } from "react";
import { MAX_WITHDRAWAL, NOTES, rupees, type AtmView, type Dispense, type NetworkEvent, type NetworkView } from "@/lib/network";
import { bridge } from "@/lib/stage/bridge";
import { api, messageOf, useNetwork } from "./useNetwork";

const QUICK = [600, 1250, 3800, 10000];
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

function comparison({ greedy, notes }: Dispense) {
  if (!greedy) return "";
  if (greedy.left > 0) return `Largest note first would have got stuck with ${rupees(greedy.left)} unpaid.`;
  if (greedy.notes > notes) return `Largest note first would have used ${greedy.notes} notes.`;
  return "Largest note first gives the same count here, because the right notes are in stock.";
}

function Outcome({ result, amount }: { result: Dispense; amount: number }) {
  if (result.status !== "Paid") {
    return (
      <div className="outcome bad">
        <h3>{result.status === "Invalid amount" ? `${rupees(amount)} is not possible here` : `The notes left cannot make ${rupees(amount)}`}</h3>
        <p>{result.status === "Invalid amount" ? "Choose a multiple of ₹50 that is no more than the cash in this ATM." : "Try another amount, or refill this ATM below."}</p>
      </div>
    );
  }
  return (
    <div className="outcome good">
      <h3>{rupees(amount)} in {result.notes} {result.notes === 1 ? "note" : "notes"}</h3>
      <ul className="paid-notes">
        {NOTES.map((note, i) => result.x[i] > 0 && <li key={note} className={`n${note}`}>{result.x[i]} × ₹{note}</li>)}
      </ul>
      <p>{comparison(result)}</p>
    </div>
  );
}

function StockBars({ atm }: { atm: AtmView }) {
  return (
    <dl className="stock">
      {NOTES.map((note, i) => (
        <div key={note} className={`n${note}`}>
          <dt>₹{note}</dt>
          <dd><i style={{ transform: `scaleX(${atm.stock[i] / atm.full[i]})` }} /><span>{atm.stock[i] || "Empty"}</span></dd>
        </div>
      ))}
    </dl>
  );
}

function History({ network, busy, undo }: { network: NetworkView; busy: boolean; undo: () => void }) {
  const area = (e: NetworkEvent) => network.atms.find((a) => a.id === e.atmId)?.area;
  return (
    <div className="history">
      <div className="row">
        <h3>Recent activity</h3>
        <button className="link" type="button" onClick={undo} disabled={busy || !network.events.length}>Undo last entry</button>
      </div>
      {network.events.length === 0 && <p>Nothing yet. Your withdrawals and refills will be listed here.</p>}
      <ol>
        {network.events.slice(0, 4).map((e) => (
          <li key={e.id}><span>{e.kind === "withdraw" ? "Withdrawal" : "Refill"}, {area(e)}</span><b>{e.kind === "withdraw" ? "−" : "+"}{rupees(e.amount)}</b><time>{time(e.at)}</time></li>
        ))}
      </ol>
      <p className="fine">{network.saved ? "Saved in MongoDB. This is your own copy of the network, kept for 3 days." : "The database is not connected yet, so activity is only kept for a short time."}</p>
    </div>
  );
}

export function AtmConsole() {
  const { network, error, show, reload } = useNetwork();
  const [atmId, setAtmId] = useState("A3");
  const [text, setText] = useState("600");
  const [outcome, setOutcome] = useState<{ result: Dispense; amount: number } | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const atm = network?.atms.find((a) => a.id === atmId);
  const amount = Number(text);

  const area = atm?.area ?? "Gokul Road";
  useEffect(() => {
    if (!outcome) bridge.screen = { title: area, value: text ? rupees(amount) : "₹0", note: "Press Withdraw", tone: "idle" };
  }, [area, amount, text, outcome]);

  const clear = () => { setOutcome(null); setProblem(""); bridge.stage?.clearNotes(); };
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    clear();
    try { await work(); } catch (e) { setProblem(messageOf(e)); } finally { setBusy(false); }
  };

  const withdraw = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const { result, network: next } = await api<{ result: Dispense; network: NetworkView }>("withdraw", { atmId, amount });
      show(next);
      setOutcome({ result, amount });
      const paid = result.status === "Paid";
      bridge.screen = { title: paid ? "Take your cash" : "Sorry", value: rupees(amount), note: paid ? `${result.notes} notes` : "Cannot pay this", tone: paid ? "good" : "bad" };
      if (paid) bridge.stage?.payOut(result.x);
    });
  };
  const undo = () => void run(async () => show((await api<{ network: NetworkView }>("undo", {})).network));

  return (
    <section className="live" id="withdraw">
      <div className="live-space" aria-hidden="true" />
      <div className="console">
        <h2>Withdraw some cash</h2>
        <p>The C++ dispenser answers every request on the server.</p>
        {!network && (error
          ? <div className="outcome bad" role="alert"><h3>The ATMs did not load</h3><p>{error}</p><button className="button" type="button" onClick={reload}>Load again</button></div>
          : <p className="loading" role="status">Loading the ATMs…</p>)}
        {network && atm && (
          <>
            <fieldset className="tabs">
              <legend>ATM</legend>
              {network.atms.map((a) => (
                <label key={a.id}>
                  <input type="radio" name="atm" value={a.id} checked={a.id === atmId} disabled={busy} onChange={() => { setAtmId(a.id); clear(); }} />
                  <span>{a.area}<small>{rupees(a.cash)} left</small></span>
                </label>
              ))}
            </fieldset>
            <StockBars atm={atm} />
            <form onSubmit={withdraw} noValidate>
              <label className="amount">Amount
                <span><i aria-hidden="true">₹</i><input inputMode="numeric" autoComplete="off" value={text} maxLength={6} readOnly={busy}
                  onChange={(e) => { setText(e.target.value.replace(/\D/g, "")); clear(); }} aria-describedby="limit" /></span>
              </label>
              <div className="quick">
                {QUICK.map((q) => <button key={q} type="button" disabled={busy} onClick={() => { setText(String(q)); clear(); }}>{rupees(q)}</button>)}
              </div>
              <button className="button wide" disabled={busy || !amount}>{busy ? "Counting notes…" : `Withdraw ${rupees(amount)}`}</button>
              <p className="fine" id="limit">Up to {rupees(MAX_WITHDRAWAL)} at a time, in multiples of ₹50. No real money is involved.</p>
            </form>
            <div aria-live="polite">
              {outcome && <Outcome {...outcome} />}
              {problem && <div className="outcome bad"><h3>That did not work</h3><p>{problem}</p></div>}
            </div>
            <History network={network} busy={busy} undo={undo} />
          </>
        )}
      </div>
    </section>
  );
}
