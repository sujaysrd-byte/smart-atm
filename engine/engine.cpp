// WebAssembly entry points around the team's smart_atm.cpp, which is included unchanged.
// Numbers come in through input(), JSON goes out through output().
#define main smart_atm_main
#include "smart_atm.cpp"
#undef main
#include "network.hpp"

#define EXPORT(name) extern "C" __attribute__((export_name(#name)))

namespace {
const int MAX_INPUT = 256, MAX_TABLE_CELLS = 1200;
int in[MAX_INPUT];
string out;

string list(const vector<int>& v) {
    string s = "[";
    for (size_t i = 0; i < v.size(); i++) s += (i ? "," : "") + to_string(v[i]);
    return s + "]";
}

string routeJson(const Route& r) { return "{\"path\":" + list(r.path) + ",\"cost\":" + to_string(r.cost) + "}"; }

// Largest note first, limited by stock. Shown next to the real answer for comparison.
string greedyJson(int W, const vector<int>& D, const vector<int>& C) {
    vector<int> x(D.size(), 0), order(D.size());
    for (size_t i = 0; i < D.size(); i++) order[i] = i;
    sort(order.begin(), order.end(), [&](int a, int b) { return D[a] > D[b]; });
    int notes = 0;
    for (int i : order) { x[i] = min(W / D[i], C[i]); W -= x[i] * D[i]; notes += x[i]; }
    return "{\"left\":" + to_string(W) + ",\"notes\":" + to_string(notes) + ",\"x\":" + list(x) + "}";
}

// best[] after each bundle, for small amounts only, so the page can draw the table.
string tableJson(int W, const vector<int>& D, const vector<int>& C, int g) {
    int n = W / g;
    string rows, bundles;
    vector<int> best(n + 1, INF);
    best[0] = 0;
    auto row = [&] {
        vector<int> shown(best);
        for (int& v : shown) if (v >= INF) v = -1;
        return list(shown);
    };
    rows = row();
    for (size_t i = 0; i < D.size(); i++)
        for (int rem = C[i], p = 1; rem > 0; p *= 2) {
            int m = min(p, rem), v = m * (D[i] / g);
            for (int a = n; a >= v; a--) best[a] = min(best[a], best[a - v] + m);
            bundles += (bundles.empty() ? "" : ",") + list({D[i], m});
            rows += "," + row();
            rem -= m;
        }
    return "{\"bundles\":[" + bundles + "],\"rows\":[" + rows + "]}";
}
}  // namespace

EXPORT(input) int* input() { return in; }
EXPORT(output) const char* output() { return out.c_str(); }

// input: k note values, then k stock counts
EXPORT(atm_dispense) int atm_dispense(int W, int k) {
    vector<int> D(in, in + k), C(in + k, in + 2 * k);
    Result r = dispense(W, D, C);
    int g = 0;
    for (int d : D) g = gcdOf(g, d);
    bool valid = r.status != "Invalid amount";
    out = "{\"status\":\"" + r.status + "\",\"notes\":" + to_string(r.notes) + ",\"x\":" + list(r.x) +
          ",\"updates\":" + to_string(r.updates) + ",\"bundles\":" + to_string(r.bundles) + ",\"g\":" + to_string(g) +
          ",\"n\":" + to_string(valid ? W / g : 0) + ",\"greedy\":" + (valid ? greedyJson(W, D, C) : "null") +
          ",\"table\":" + (valid && (W / g + 1) * (r.bundles + 1) <= MAX_TABLE_CELLS ? tableJson(W, D, C, g) : "null") + "}";
    return out.size();
}

// input: cash, capacity for each ATM
EXPORT(atm_refill_order) int atm_refill_order(int count) {
    RefillHeap heap;
    for (int i = 0; i < count; i++) heap.push(in[2 * i], in[2 * i + 1], i);
    vector<int> order;
    while (!heap.empty()) order.push_back(heap.pop());
    out = list(order);
    return out.size();
}

// input: u, v, cost, closed for each road
EXPORT(atm_routes) int atm_routes(int nodes, int roadCount, int from, int to) {
    vector<Road> roads;
    for (int i = 0; i < roadCount; i++) roads.push_back({in[4 * i], in[4 * i + 1], in[4 * i + 2], in[4 * i + 3] != 0});
    Graph g = buildGraph(nodes, roads);
    Route cheapest = dijkstra(g, from, to);
    out = "{\"dijkstra\":" + routeJson(cheapest) + ",\"bfs\":" + routeJson(bfs(g, from, to)) +
          ",\"dfs\":" + routeJson(backup(nodes, roads, cheapest, from, to)) + "}";
    return out.size();
}

// The same random test as main() in smart_atm.cpp, with a chosen seed and size.
EXPORT(atm_verify) int atm_verify(int seed, int cases) {
    mt19937 rng(seed);
    vector<int> D = {500, 200, 100, 50, 20, 10};
    int wrong = 0, paid = 0, tested = 0;
    while (tested < cases) {
        shuffle(D.begin(), D.end(), rng);
        vector<int> C(D.size());
        int total = 0;
        for (size_t i = 0; i < D.size(); i++) { C[i] = rng() % 5; total += C[i] * D[i]; }
        if (total == 0) continue;
        tested++;
        int W = 10 * (1 + rng() % (total / 10));
        Result r = dispense(W, D, C);
        int expected = bruteForce(W, D, C);
        bool ok = (expected >= INF) == (r.status != "Paid");
        if (r.status == "Paid") {
            paid++;
            int sum = 0, notes = 0;
            for (size_t i = 0; i < D.size(); i++) { ok = ok && r.x[i] <= C[i]; sum += r.x[i] * D[i]; notes += r.x[i]; }
            ok = ok && sum == W && notes == expected && r.notes == expected;
        }
        wrong += !ok;
    }
    out = "{\"tested\":" + to_string(tested) + ",\"paid\":" + to_string(paid) + ",\"wrong\":" + to_string(wrong) + "}";
    return out.size();
}
