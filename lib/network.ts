// Facts shared by the server and the page. Sample data comes from the team's slides.
export const NOTES = [500, 200, 100, 50] as const;
export type Stock = [number, number, number, number];

export interface AtmInfo { id: string; area: string; full: Stock; start: Stock }

const LARGE: Stock = [360, 250, 150, 100]; // ₹2,50,000
const SMALL: Stock = [300, 180, 100, 80]; // ₹2,00,000

export const ATMS: readonly AtmInfo[] = [
  { id: "A1", area: "Vidyanagar", full: LARGE, start: [60, 50, 40, 20] }, // ₹45,000, 18%
  { id: "A2", area: "Keshwapur", full: LARGE, start: [240, 150, 80, 40] }, // ₹1,60,000, 64%
  { id: "A3", area: "Gokul Road", full: SMALL, start: [20, 50, 0, 0] }, // ₹20,000, 10%
  { id: "A4", area: "Unkal", full: LARGE, start: [80, 60, 25, 10] }, // ₹55,000, 22%
];

// Node 0 is the vault, node i is ATMS[i - 1].
export const NODES = ["V0", "A1", "A2", "A3", "A4"] as const;
export interface RoadInfo { id: string; u: number; v: number; cost: number }
export const ROADS: readonly RoadInfo[] = [
  { id: "V0-A1", u: 0, v: 1, cost: 4 },
  { id: "V0-A2", u: 0, v: 2, cost: 2 },
  { id: "A2-A1", u: 2, v: 1, cost: 1 },
  { id: "A1-A4", u: 1, v: 4, cost: 7 },
  { id: "A2-A3", u: 2, v: 3, cost: 8 },
  { id: "A3-A4", u: 3, v: 4, cost: 3 },
];

export const MAX_WITHDRAWAL = 20_000;
export const LOW_LEVEL = 0.25;

export const cashIn = (stock: readonly number[]) => NOTES.reduce((sum, note, i) => sum + note * stock[i], 0);
export const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");

export interface Route { path: number[]; cost: number }
export interface Routes { dijkstra: Route; bfs: Route; dfs: Route }
export interface Greedy { left: number; notes: number; x: number[] }
export interface DispenseTable { bundles: [number, number][]; rows: number[][] }
export interface Dispense {
  status: "Paid" | "Cannot pay exactly" | "Invalid amount";
  notes: number; x: number[]; updates: number; bundles: number; g: number; n: number;
  greedy: Greedy | null; table: DispenseTable | null;
}

export interface NetworkEvent {
  id: string; kind: "withdraw" | "refill"; atmId: string; amount: number;
  change: Stock; // added to the stock; negative for a withdrawal
  at: string;
}
export interface AtmView extends AtmInfo { stock: Stock; cash: number; capacity: number; level: number }
export interface NetworkView { version: number; atms: AtmView[]; refillOrder: string[]; events: NetworkEvent[]; saved: boolean }
