// Smart ATM: pay amount W with the fewest notes, within cartridge stock.
// Method: bounded dynamic programming with binary splitting.
// Build: g++ -O2 -std=c++11 smart_atm.cpp -o smart_atm
#include <algorithm>
#include <chrono>
#include <functional>
#include <iostream>
#include <random>
#include <string>
#include <vector>
using namespace std;

struct Bundle { int i, m, v; };   // note index, number of notes, scaled value
struct Result { string status; int notes = 0; vector<int> x; long long updates = 0; int bundles = 0; };

const int INF = 1000000000;

int gcdOf(int a, int b) { return b == 0 ? a : gcdOf(b, a % b); }

Result dispense(int W, const vector<int>& D, const vector<int>& C) {
    Result r;
    int g = 0;
    long long total = 0;
    for (size_t i = 0; i < D.size(); i++) { g = gcdOf(g, D[i]); total += 1LL * D[i] * C[i]; }
    if (W <= 0 || W % g != 0 || W > total) { r.status = "Invalid amount"; return r; }

    // Binary splitting: 1, 2, 4, ... and the rest
    vector<Bundle> B;
    for (int i = 0; i < (int)D.size(); i++)
        for (int rem = C[i], p = 1; rem > 0; p *= 2) {
            int m = min(p, rem);
            B.push_back({i, m, m * (D[i] / g)});
            rem -= m;
        }

    // Fill the table: each bundle is used at most once
    int n = W / g, S = B.size();
    vector<int> best(n + 1, INF);
    best[0] = 0;
    vector<vector<bool>> take(S, vector<bool>(n + 1, false));
    for (int b = 0; b < S; b++)
        for (int a = n; a >= B[b].v; a--) {
            r.updates++;
            if (best[a - B[b].v] + B[b].m < best[a]) {
                best[a] = best[a - B[b].v] + B[b].m;
                take[b][a] = true;
            }
        }
    r.bundles = S;
    if (best[n] >= INF) { r.status = "Cannot pay exactly"; return r; }

    // Trace back from the last bundle to the first
    r.x.assign(D.size(), 0);
    for (int b = S - 1, a = n; b >= 0; b--)
        if (take[b][a]) { r.x[B[b].i] += B[b].m; a -= B[b].v; }
    r.notes = best[n];
    r.status = "Paid";
    return r;
}

// Tries every combination. Used only to check dispense().
int bruteForce(int W, const vector<int>& D, const vector<int>& C) {
    int ans = INF;
    function<void(size_t, int, int)> go = [&](size_t i, int left, int used) {
        if (left == 0) { ans = min(ans, used); return; }
        if (i == D.size()) return;
        for (int q = 0; q <= C[i] && q * D[i] <= left; q++) go(i + 1, left - q * D[i], used + q);
    };
    go(0, W, 0);
    return ans;
}

void show(int W, const vector<int>& D, const vector<int>& C) {
    Result r = dispense(W, D, C);
    cout << "W=" << W << "  stock:";
    for (size_t i = 0; i < D.size(); i++) cout << ' ' << D[i] << 'x' << C[i];
    cout << "  ->  " << r.status;
    if (r.status == "Paid") {
        cout << ", " << r.notes << " notes:";
        for (size_t i = 0; i < D.size(); i++) if (r.x[i]) cout << ' ' << r.x[i] << 'x' << D[i];
        cout << "  (S=" << r.bundles << ", updates=" << r.updates << ")";
    }
    cout << '\n';
}

int main() {
    cout << "Sample tests\n";
    show(1250, {500, 200, 100, 50}, {2, 5, 10, 10});
    show(600, {500, 200, 100}, {1, 3, 0});
    show(400, {50, 100, 200, 500}, {0, 2, 1, 0});
    show(300, {500, 200}, {1, 1});
    show(75, {500, 200, 100, 50}, {2, 5, 10, 10});
    show(1200, {500, 200, 100}, {1, 3, 0});

    const int CASES = 20000;
    mt19937 rng(7);
    vector<int> D = {500, 200, 100, 50, 20, 10};
    int wrong = 0, paid = 0, tested = 0;
    while (tested < CASES) {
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
    cout << "\nBrute-force check: " << tested << " random cases, " << paid << " paid, " << wrong << " wrong\n";

    cout << "\nGrowth (notes 500, 200, 100, 50)\n";
    vector<int> E = {500, 200, 100, 50};
    for (const auto& p : vector<pair<int, int>>{{10000, 100}, {20000, 100}, {40000, 100}, {20000, 200}, {20000, 400}}) {
        const int W = p.first, c = p.second;
        auto t0 = chrono::steady_clock::now();
        Result r = dispense(W, E, vector<int>(4, c));
        double us = chrono::duration<double, micro>(chrono::steady_clock::now() - t0).count();
        cout << "W=" << W << " stock=" << c << " each: n=" << W / 50 << " S=" << r.bundles << " updates=" << r.updates << " time=" << us << " us\n";
    }
}
