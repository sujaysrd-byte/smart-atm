// Refill order and van routing for the Smart ATM network.
#pragma once
#include <climits>
#include <queue>
#include <utility>
#include <vector>

struct Road { int u, v, cost; bool closed; };
struct Route { std::vector<int> path; int cost = 0; };

using Graph = std::vector<std::vector<std::pair<int, int>>>;  // node -> (neighbour, cost)

// Array based min-heap on the share of cash left. Ties go to the lower index.
class RefillHeap {
    struct Item { long long cash, capacity; int atm; };
    std::vector<Item> h;

    static bool less(const Item& a, const Item& b) {
        long long l = a.cash * b.capacity, r = b.cash * a.capacity;  // compare fractions exactly
        return l != r ? l < r : a.atm < b.atm;
    }

public:
    bool empty() const { return h.empty(); }

    void push(long long cash, long long capacity, int atm) {
        h.push_back({cash, capacity, atm});
        for (std::size_t i = h.size() - 1; i > 0 && less(h[i], h[(i - 1) / 2]); i = (i - 1) / 2)
            std::swap(h[i], h[(i - 1) / 2]);
    }

    int pop() {
        int top = h[0].atm;
        h[0] = h.back();
        h.pop_back();
        for (std::size_t i = 0;;) {
            std::size_t l = 2 * i + 1, r = l + 1, best = i;
            if (l < h.size() && less(h[l], h[best])) best = l;
            if (r < h.size() && less(h[r], h[best])) best = r;
            if (best == i) return top;
            std::swap(h[i], h[best]);
            i = best;
        }
    }
};

inline Graph buildGraph(int nodes, const std::vector<Road>& roads) {
    Graph g(nodes);
    for (const Road& r : roads)
        if (!r.closed) { g[r.u].push_back({r.v, r.cost}); g[r.v].push_back({r.u, r.cost}); }
    return g;
}

inline Route walkBack(const std::vector<int>& parent, int from, int to, int cost) {
    Route route;
    if (from != to && parent[to] < 0) return route;  // unreachable: empty path
    for (int v = to; v != from; v = parent[v]) route.path.insert(route.path.begin(), v);
    route.path.insert(route.path.begin(), from);
    route.cost = cost;
    return route;
}

// Cheapest road.
inline Route dijkstra(const Graph& g, int from, int to) {
    std::vector<int> dist(g.size(), INT_MAX), parent(g.size(), -1);
    std::priority_queue<std::pair<int, int>, std::vector<std::pair<int, int>>, std::greater<std::pair<int, int>>> pq;
    dist[from] = 0;
    pq.push({0, from});
    while (!pq.empty()) {
        std::pair<int, int> top = pq.top();
        pq.pop();
        int u = top.second;
        if (top.first > dist[u]) continue;
        for (const auto& e : g[u])
            if (dist[u] + e.second < dist[e.first]) {
                dist[e.first] = dist[u] + e.second;
                parent[e.first] = u;
                pq.push({dist[e.first], e.first});
            }
    }
    return walkBack(parent, from, to, dist[to]);
}

// Fewest stops. The cost is reported for comparison only.
inline Route bfs(const Graph& g, int from, int to) {
    std::vector<int> parent(g.size(), -1), cost(g.size(), 0);
    std::vector<bool> seen(g.size(), false);
    std::queue<int> q;
    seen[from] = true;
    q.push(from);
    while (!q.empty()) {
        int u = q.front();
        q.pop();
        for (const auto& e : g[u])
            if (!seen[e.first]) {
                seen[e.first] = true;
                parent[e.first] = u;
                cost[e.first] = cost[u] + e.second;
                q.push(e.first);
            }
    }
    return walkBack(parent, from, to, cost[to]);
}

// Depth-first search with backtracking over simple paths, keeping the cheapest.
inline void dfsWalk(const Graph& g, int to, Route& now, std::vector<bool>& seen, Route& best) {
    int u = now.path.back();
    if (u == to) {
        if (best.path.empty() || now.cost < best.cost) best = now;
        return;
    }
    for (const auto& e : g[u]) {
        if (seen[e.first]) continue;
        seen[e.first] = true;
        now.path.push_back(e.first);
        now.cost += e.second;
        dfsWalk(g, to, now, seen, best);
        now.cost -= e.second;
        now.path.pop_back();
        seen[e.first] = false;
    }
}

// Backup road: what DFS finds if the last road of the cheapest route closes.
inline Route backup(int nodes, std::vector<Road> roads, const Route& main, int from, int to) {
    Route best;
    if (main.path.size() < 2) return best;
    int a = main.path[main.path.size() - 2];
    for (Road& r : roads)
        if ((r.u == a && r.v == to) || (r.u == to && r.v == a)) r.closed = true;
    Route now;
    now.path.push_back(from);
    std::vector<bool> seen(nodes, false);
    seen[from] = true;
    dfsWalk(buildGraph(nodes, roads), to, now, seen, best);
    return best;
}
