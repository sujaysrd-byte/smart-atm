import type { CSSProperties, ReactNode } from "react";
import { CHAPTERS } from "@/lib/stage/story";

function Chapter({ name, tone, id, children }: { name: keyof typeof CHAPTERS; tone?: "dark"; id?: string; children: ReactNode }) {
  return (
    <section className={`chapter ${tone ?? ""}`} id={id} style={{ "--screens": CHAPTERS[name] } as CSSProperties}>
      <div className="pin">{children}</div>
    </section>
  );
}

interface Step { from: number; to: number; title: string; text: ReactNode; aside?: ReactNode }

function Steps({ steps }: { steps: Step[] }) {
  return (
    <div className="steps">
      {steps.map((s, i) => (
        <div className="copy step" key={s.title} data-from={s.from} data-to={s.to}
          {...(i === 0 && { "data-first": "" })} {...(i === steps.length - 1 && { "data-last": "" })}>
          <h2>{s.title}</h2>
          <p>{s.text}</p>
          {s.aside}
        </div>
      ))}
    </div>
  );
}

const CARTRIDGES = [["₹500", "1 note", "n500"], ["₹200", "3 notes", "n200"], ["₹100", "Empty", "n100"], ["₹50", "Empty", "n50"]];

const TABLE_STEPS: Step[] = [
  { from: 7.2, to: 7.8, title: "Shrink the problem", text: "With ₹500, ₹200 and ₹100 notes, every amount is a multiple of ₹100. So ₹600 becomes just 6 steps, one column for each amount." },
  { from: 7.8, to: 8.35, title: "Bundle the notes", text: "Notes are grouped in 1, 2, 4 and so on. Three ₹200 notes become a bundle of 1 and a bundle of 2, which can still make any count from 0 to 3." },
  { from: 8.35, to: 9.0, title: "Fill in the table", text: "Add one bundle at a time and write down the fewest notes that reach each amount. Each bundle can be used only once, so stock is never exceeded." },
  { from: 9.0, to: 9.8, title: "Trace the answer back", text: "Start at ₹600 and follow the choices back: 2 notes, then 1 note, and ₹0 is left. That is 3 × ₹200." },
];

const Route = ({ path, cost, best }: { path: string; cost: number; best?: boolean }) => (
  <p className={`route-line ${best ? "best" : ""}`}><strong>{cost}</strong><span>{path}</span></p>
);

const CITY_STEPS: Step[] = [
  { from: 10.6, to: 11.3, title: "The emptiest ATM goes first", text: "A min-heap keeps the ATM with the smallest share of cash on top. Gokul Road is down to 10%, so the van visits it before Vidyanagar at 18% and Unkal at 22%." },
  { from: 11.3, to: 12.15, title: "The road with fewest stops costs more", text: "Take a trip from the vault to Unkal. Each road has a cost for distance and traffic. Breadth-first search finds the fewest stops, but not the cheapest road.",
    aside: <Route path="Vault, Vidyanagar, Unkal" cost={11} /> },
  { from: 12.15, to: 13.2, title: "Dijkstra finds the cheapest road", text: "One extra stop in Keshwapur brings the cost down. The van takes this road.",
    aside: <Route path="Vault, Keshwapur, Vidyanagar, Unkal" cost={10} best /> },
];

export function Story() {
  return (
    <div id="story">
      <Chapter name="hero">
        <div className="copy hero-copy">
          <h1>Exact cash. Fewest notes.</h1>
          <p>A smart ATM that pays any amount with the fewest notes it has in stock, then sends the cash van to the emptiest machine by the cheapest road.</p>
          <div className="actions">
            <a className="button" href="#withdraw">Withdraw cash</a>
            <a className="button quiet" href="#cartridges">See how it works</a>
          </div>
        </div>
      </Chapter>
      <Chapter name="cartridges" id="cartridges">
        <div className="copy">
          <h2>Every ATM runs on four cartridges</h2>
          <p>Each one holds a single kind of note, and it can run out long before the ATM does. This machine still has ₹1,100 inside.</p>
          <ul className="cartridge-list">
            {CARTRIDGES.map(([note, left, key]) => <li key={note} className={key}><b>{note}</b><span>{left}</span></li>)}
          </ul>
        </div>
      </Chapter>
      <Chapter name="greedy">
        <div className="copy">
          <h2>Ask for ₹600, and the usual way gets stuck</h2>
          <p>Paying the largest note first hands out ₹500, then looks for ₹100. There are none left. The customer is turned away while ₹600 in ₹200 notes sits unused.</p>
        </div>
      </Chapter>
      <Chapter name="best">
        <div className="copy">
          <h2>The smart ATM pays 3 × ₹200</h2>
          <p>It finds the exact amount in the fewest notes, using only what is in the cartridges. If any combination can pay, it will find it.</p>
        </div>
      </Chapter>
      <Chapter name="table" tone="dark"><Steps steps={TABLE_STEPS} /></Chapter>
      <Chapter name="city"><Steps steps={CITY_STEPS} /></Chapter>
    </div>
  );
}
