# Smart ATM

An ATM that pays any amount with the fewest notes it has in stock, then sends the cash van to the emptiest machine by the cheapest road.

**Live site: https://smart-atm-drab.vercel.app**

![The Smart ATM home page](docs/hero.jpg)

## The problem

Many people expect an ATM to pay the largest note first. That can fail even when the cash is there. With only ₹500 and ₹200 notes left, a ₹600 withdrawal takes one ₹500 note and gets stuck with ₹100 unpaid. Three ₹200 notes would have worked.

| Problem | Solution |
|---|---|
| Pay an exact amount from limited stock, with the fewest notes | Bounded dynamic programming with binary splitting |
| Choose which ATM to refill first | Min-heap ordered by cash level |
| Find the cheapest road from the vault | Dijkstra |
| Find the road with the fewest stops | Breadth-first search |
| Find a backup if the last road closes | Depth-first search |

| Withdraw cash | Send the cash van |
|---|---|
| ![A ₹600 withdrawal paid as three ₹200 notes](docs/withdraw.jpg) | ![The cash van route on a 3D city map](docs/cash-van.jpg) |

## How it works

The algorithms are written in C++ and compiled to WebAssembly. The server runs them; the browser only draws the result.

```
Browser (Next.js, Three.js, GSAP, Lenis)
   │  JSON
API routes (app/api) ── C++ engine (WebAssembly)
   │
MongoDB: one document per visitor, deleted after 3 days without use
```

Each visitor gets their own ATM network. Every save checks a version number, so simultaneous withdrawals cannot spend the same notes twice.

| Part | Where |
|---|---|
| Original dispenser | `engine/smart_atm.cpp` |
| Refill heap, Dijkstra, BFS, DFS | `engine/network.hpp` |
| C++ entry points for the server | `engine/engine.cpp` |
| MongoDB storage and ATM rules | `lib/server/` |
| 3D scenes and scroll timeline | `lib/stage/` |
| Page sections and controls | `components/` |

## Run it

You need Node.js 22.24 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3210. The site works without a database, but it then keeps data in memory only.

To save data, copy `.env.example` to `.env.local` and set `MONGODB_URI`.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the development server |
| `npm test` | Tests the C++ engine and the storage code against a real MongoDB server, downloaded on the first run |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run build` | Makes the production build |
| `npm run engine` | Recompiles the C++ engine |

## API

| Request | Body | Result |
|---|---|---|
| `GET /api/network` | | Your ATMs, refill order and history |
| `POST /api/withdraw` | `{ "atmId": "A3", "amount": 600 }` | Pays the amount and saves it |
| `POST /api/refill` | `{ "atmId": "A3", "closed": [] }` | Refills an ATM |
| `POST /api/route` | `{ "atmId": "A3", "closed": ["V0-A2"] }` | Roads to an ATM, avoiding closed ones |
| `POST /api/undo` | | Reverses the last step |
| `POST /api/reset` | | Restores the starting network |
| `POST /api/lab` | `{ "amount": 600, "stock": [1, 3, 0, 0] }` | Runs the dispenser on any stock (₹500, ₹200, ₹100, ₹50) without saving |
| `POST /api/verify` | | Compares 2,000 random cases with brute force |
| `GET /api/health` | | Whether the engine and database are working |

## Change the C++

Install [Zig](https://ziglang.org) (`pip install ziglang` also works). Set `ZIG` to the Zig program, or `ZIG_PYTHON` to the Python that has it, then run `npm run engine`. This rebuilds `lib/server/engine-wasm.ts`. Commit that file with your change.

## Team

Vijay Patil, Srujan Mattur, Sushanth S, Sagar Ganiger and Sujay R Dhang.

A Design and Analysis of Algorithms course project. Built with help from Claude. The ATM data is sample data, and no real money is involved.
