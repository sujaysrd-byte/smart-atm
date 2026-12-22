"use client";
import { useEffect, useState } from "react";
import { ATMS, LOW_LEVEL, NODES, ROADS, rupees, type NetworkView, type Route, type Routes } from "@/lib/network";
import { bridge } from "@/lib/stage/bridge";
import { api, messageOf, useNetwork } from "./useNetwork";

const areaOf = (node: number) => (node === 0 ? "Vault" : ATMS[node - 1].area);
const percent = (level: number) => `${Math.round(level * 100)}%`;
const FINDERS = [["dijkstra", "Cheapest road", "Dijkstra"], ["bfs", "Fewest stops", "Breadth-first search"], ["dfs", "Backup if the last road closes", "Depth-first search"]] as const;

function RouteRow({ name, method, route, used }: { name: string; method: string; route: Route | null; used: boolean }) {
  const open = route !== null && route.path.length > 0;
  return (
    <tr className={used ? "used" : ""}>
      <th scope="row">{name}<small>{method}</small></th>
      <td>{open ? route.path.map(areaOf).join(", ") : route ? "No open road" : "Checking the roads…"}</td>
      <td className="cost">{open ? route.cost : "–"}</td>
    </tr>
  );
}

export function CityConsole() {
  const { network, show } = useNetwork();
  const [picked, setPicked] = useState<string | null>(null);
  const [closed, setClosed] = useState<string[]>([]);
  const [found, setFound] = useState<{ key: string; routes: Routes } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const target = picked ?? network?.refillOrder[0] ?? "A3";
  const key = [target, ...closed].join(" ");
  const routes = found?.key === key ? found.routes : null; // never show the roads of an earlier choice
  const atm = network?.atms.find((a) => a.id === target);

  useEffect(() => {
    const abort = new AbortController();
    bridge.closed = closed;
    bridge.route = null;
    api<Routes>("route", { atmId: target, closed }, abort.signal).then((r) => {
      setFound({ key: [target, ...closed].join(" "), routes: r });
      bridge.route = r.dijkstra;
    }, (e: unknown) => { if (!abort.signal.aborted) setMessage(messageOf(e)); });
    return () => abort.abort();
  }, [target, closed]);

  const toggle = (id: string) => { setMessage(""); setClosed((now) => (now.includes(id) ? now.filter((r) => r !== id) : [...now, id])); };
  const send = async () => {
    if (!atm) return;
    setBusy(true);
    setPicked(target); // keep this ATM selected while the queue changes behind it
    setMessage(`The van is on its way to ${atm.area}.`);
    try {
      const { network: next } = await api<{ network: NetworkView }>("refill", { atmId: target, closed });
      await bridge.stage?.drive();
      show(next);
      setMessage(`${atm.area} is full again. The next stop is ${next.atms.find((a) => a.id === next.refillOrder[0])!.area}.`);
    } catch (e) {
      setMessage(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    setBusy(true);
    try {
      show((await api<{ network: NetworkView }>("reset", {})).network);
      setPicked(null); setClosed([]);
      setMessage("The network is back to its starting cash.");
    } catch (e) { setMessage(messageOf(e)); } finally { setBusy(false); }
  };

  return (
    <section className="live flip" id="network">
      <div className="live-space" aria-hidden="true" />
      <div className="console">
        <h2>Send the cash van</h2>
        <p>Your withdrawals change this queue. The emptiest ATM is always first.</p>
        {network && atm && (
          <>
            <ol className="queue">
              {network.refillOrder.map((id) => {
                const a = network.atms.find((x) => x.id === id)!;
                return (
                  <li key={id}>
                    <button type="button" aria-pressed={id === target} disabled={busy} onClick={() => { setPicked(id); setMessage(""); }}>
                      <b>{a.area}</b><span>{rupees(a.cash)}</span><em className={a.level < LOW_LEVEL ? "low" : ""}>{percent(a.level)}</em>
                    </button>
                  </li>
                );
              })}
            </ol>
              <table className="routes">
                <caption>Roads from the vault to {atm.area}</caption>
                <thead><tr><th scope="col">Route</th><th scope="col">Path</th><th scope="col">Cost</th></tr></thead>
                <tbody>{FINDERS.map(([key, name, method]) => <RouteRow key={key} name={name} method={method} route={routes?.[key] ?? null} used={key === "dijkstra"} />)}</tbody>
              </table>
            <fieldset className="roads">
              <legend>Close a road and watch the van go around</legend>
              {ROADS.map((r) => (
                <label key={r.id}><input type="checkbox" checked={closed.includes(r.id)} disabled={busy} onChange={() => toggle(r.id)} />
                  <span>{areaOf(NODES.indexOf(NODES[r.u]))} to {areaOf(r.v)}</span></label>
              ))}
            </fieldset>
            <div className="actions">
              <button className="button" type="button" onClick={() => void send()} disabled={busy || !routes?.dijkstra.path.length || atm.level === 1}>
                {atm.level === 1 ? `${atm.area} is full` : `Refill ${atm.area}`}
              </button>
              <button className="button quiet" type="button" onClick={() => void reset()} disabled={busy}>Reset network</button>
            </div>
            <p className="message" role="status">{message}</p>
          </>
        )}
      </div>
    </section>
  );
}
