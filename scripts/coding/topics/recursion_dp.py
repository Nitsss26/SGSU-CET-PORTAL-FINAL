"""Recursion & Backtracking (70) and Dynamic Programming & Greedy (80)."""
from __future__ import annotations

import random
from functools import lru_cache
from itertools import combinations, permutations

from common import (Candidate, c_array, c_main, cpp_main, distinct_distractors, ind, java_main, numeric_neighbours, py_list,
                    registry)

FAMILIES, fam = registry()
T_RB = "Recursion & Backtracking"
T_DP = "Dynamic Programming & Greedy"


def sp(xs):
    return " ".join(map(str, xs))


# ------------------------------------------------------------------------------------------- Recursion Easy
@fam(T_RB, "Easy")
def rb_simple_recursion(rng):
    mode = rng.choice(["sum_digits", "power", "fact_mod", "sum_to"])
    lang = rng.choice(["python", "c", "java", "cpp"])
    if mode == "sum_digits":
        n = rng.randint(100, 99999); v = sum(map(int, str(n)))
        fdef = {"python": "def f(n):\n    if n == 0:\n        return 0\n    return n % 10 + f(n // 10)\n", "c": "int f(int n) {\n    if (n == 0) return 0;\n    return n % 10 + f(n / 10);\n}\n"}
        call = f"f({n})"; expl = f"f adds the last digit and recurses on the rest: the digit sum of {n} is {v}."
        wrong = [v + 1, v - 1, len(str(n)), int(str(n)[0]) + int(str(n)[-1])]
    elif mode == "power":
        b, e = rng.randint(2, 5), rng.randint(3, 8); v = b ** e
        fdef = {"python": "def f(b, e):\n    if e == 0:\n        return 1\n    half = f(b, e // 2)\n    return half * half * (b if e % 2 else 1)\n", "c": "int f(int b, int e) {\n    if (e == 0) return 1;\n    int half = f(b, e / 2);\n    return half * half * (e % 2 ? b : 1);\n}\n"}
        call = f"f({b}, {e})"; expl = f"Fast exponentiation: f(b, e) squares f(b, e/2) and multiplies by b when e is odd, so it returns {b}^{e} = {v}."
        wrong = [b ** (e - 1), b * e, b ** (e + 1), (b ** (e // 2)) ** 2]
    elif mode == "fact_mod":
        n, m = rng.randint(5, 10), rng.choice([7, 11, 13, 97, 101])
        import math
        v = math.factorial(n) % m
        fdef = {"python": f"def f(n):\n    if n <= 1:\n        return 1\n    return n * f(n - 1) % {m}\n", "c": f"int f(int n) {{\n    if (n <= 1) return 1;\n    return n * f(n - 1) % {m};\n}}\n"}
        call = f"f({n})"; expl = f"f computes {n}! modulo {m}, reducing after every multiplication: {v}."
        wrong = [math.factorial(n - 1) % m, math.factorial(n + 1) % m, (math.factorial(n) // m) % 1000, n % m]
    else:
        n = rng.randint(5, 20); k = rng.choice([1, 2, 3]); v = sum(range(n, 0, -k))
        fdef = {"python": f"def f(n):\n    if n <= 0:\n        return 0\n    return n + f(n - {k})\n", "c": f"int f(int n) {{\n    if (n <= 0) return 0;\n    return n + f(n - {k});\n}}\n"}
        call = f"f({n})"; expl = f"f adds n, n−{k}, n−{2 * k}, … while the argument is positive: {v}."
        wrong = [sum(range(n - k, 0, -k)), sum(range(n, -1, -1)), v + n, sum(range(n, 0, -k)) - 1]
    if lang == "python":
        code = fdef["python"] + f"\n\nprint({call})\n"
    elif lang == "c":
        code = "#include <stdio.h>\n\n" + fdef["c"] + f"\nint main(void) {{\n    printf(\"%d\\n\", {call});\n    return 0;\n}}\n"
    elif lang == "cpp":
        code = "#include <iostream>\nusing namespace std;\n\n" + fdef["c"] + f"\nint main() {{\n    cout << {call} << endl;\n    return 0;\n}}\n"
    else:
        meth = "    static " + fdef["c"].replace("\n", "\n    ").rstrip() + "\n\n"
        code = java_main(f"        System.out.println({call});", meth)
    return Candidate(T_RB, "Easy", f"rb_{mode}", "Recursive functions", lang, "What does this program print?", code, str(v),
                     distinct_distractors(str(v), [str(x) for x in wrong] + numeric_neighbours(v, rng, (1, 2)), rng), expl)


@fam(T_RB, "Easy")
def rb_print_order(rng):
    n = rng.randint(3, 5)
    mode = rng.choice(["before", "after", "both"])
    out = []
    def f(k):
        if k == 0: return
        if mode in ("before", "both"): out.append(k)
        f(k - 1)
        if mode in ("after", "both"): out.append(k)
    f(n)
    body = {"before": "    print(n, end=\" \")\n    f(n - 1)", "after": "    f(n - 1)\n    print(n, end=\" \")", "both": "    print(n, end=\" \")\n    f(n - 1)\n    print(n, end=\" \")"}[mode]
    lang = rng.choice(["python", "c"])
    if lang == "python":
        code = f"def f(n):\n    if n == 0:\n        return\n{body}\n\n\nf({n})\nprint()\n"
    else:
        cb = body.replace("print(n, end=\" \")", "printf(\"%d \", n);").replace("f(n - 1)", "f(n - 1);").replace(";;", ";")
        code = f"#include <stdio.h>\n\nvoid f(int n) {{\n    if (n == 0) return;\n{cb}\n}}\n\nint main(void) {{\n    f({n});\n    printf(\"\\n\");\n    return 0;\n}}\n"
    v = sp(out)
    wrong = [sp(list(range(n, 0, -1))), sp(list(range(1, n + 1))), sp(list(range(n, 0, -1)) + list(range(1, n + 1))), sp(list(range(1, n + 1)) + list(range(n, 0, -1))), sp(list(range(n, -1, -1)))]
    return Candidate(T_RB, "Easy", f"rb_print_{mode}", "Order of recursive calls", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     "Statements before the recursive call run on the way down (n, n−1, …); statements after it run as the calls return (1, 2, …)." + f" Output: {v}.")


@fam(T_RB, "Easy")
def rb_call_count(rng):
    n = rng.randint(4, 9)
    mode = rng.choice(["fib", "binary"])
    calls = 0
    if mode == "fib":
        @lru_cache(None)
        def c(k): return 1 if k < 2 else 1 + c(k - 1) + c(k - 2)
        calls = c(n)
        code = f"calls = 0\n\n\ndef fib(n):\n    global calls\n    calls += 1\n    if n < 2:\n        return n\n    return fib(n - 1) + fib(n - 2)\n\n\nfib({n})\nprint(calls)\n"
        expl = f"Naive Fibonacci makes C(n) = 1 + C(n−1) + C(n−2) calls with C(0) = C(1) = 1, so fib({n}) makes {calls} calls."
        wrong = [calls - 1, calls + 2, 2 ** n, n * 2]
    else:
        lo, hi = 0, rng.randint(8, 40)
        def c(l, h):
            if l >= h: return 1
            m = (l + h) // 2
            return 1 + c(l, m) + c(m + 1, h)
        calls = c(lo, hi)
        code = f"calls = 0\n\n\ndef split(lo, hi):\n    global calls\n    calls += 1\n    if lo >= hi:\n        return\n    mid = (lo + hi) // 2\n    split(lo, mid)\n    split(mid + 1, hi)\n\n\nsplit(0, {hi})\nprint(calls)\n"
        expl = f"Every range [lo, hi] with lo < hi splits into two subranges; ranges of size 1 are leaves. For {hi + 1} elements there are {hi + 1} leaves and {hi} internal calls: {calls}."
        wrong = [calls + 1, hi + 1, calls - 1, 2 * calls]
    return Candidate(T_RB, "Easy", f"rb_calls_{mode}", "Counting recursive calls", "python", "What does this program print?", code, str(calls),
                     distinct_distractors(str(calls), [str(x) for x in wrong], rng, lambda: str(calls + rng.randint(3, 9))), expl)


# ------------------------------------------------------------------------------------------- Recursion Medium
@fam(T_RB, "Medium")
def rb_hanoi(rng):
    n = rng.randint(3, 6)
    moves = []
    def h(k, a, b, c):
        if k == 0: return
        h(k - 1, a, c, b); moves.append((k, a, c)); h(k - 1, b, a, c)
    h(n, "A", "B", "C")
    k = rng.randint(1, len(moves))
    d, a, c = moves[k - 1]
    code = f"moves = []\n\n\ndef hanoi(n, src, aux, dst):\n    if n == 0:\n        return\n    hanoi(n - 1, src, dst, aux)\n    moves.append(f\"disk {{n}}: {{src}}->{{dst}}\")\n    hanoi(n - 1, aux, src, dst)\n\n\nhanoi({n}, \"A\", \"B\", \"C\")\nprint(len(moves), moves[{k - 1}])\n"
    v = f"{len(moves)} disk {d}: {a}->{c}"
    others = [f"disk {x[0]}: {x[1]}->{x[2]}" for x in moves]
    wrong = [f"{len(moves)} {others[k]}" if k < len(moves) else f"{len(moves)} {others[k - 2]}", f"{2 ** n} disk {d}: {a}->{c}", f"{len(moves)} disk {d}: {c}->{a}", f"{len(moves)} {others[k - 2]}" if k >= 2 else f"{len(moves)} disk {d + 1}: {a}->{c}"]
    return Candidate(T_RB, "Medium", "rb_hanoi", "Tower of Hanoi", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Moving {n} disks takes 2^{n} − 1 = {len(moves)} moves. Following the recursion, move number {k} is disk {d} from {a} to {c}.")


@fam(T_RB, "Medium")
def rb_subsets(rng):
    xs = sorted(rng.sample(range(1, 15), rng.randint(4, 6)))
    t = rng.choice([sum(c) for r in range(1, len(xs) + 1) for c in combinations(xs, r)])
    sols = [c for r in range(1, len(xs) + 1) for c in combinations(xs, r) if sum(c) == t]
    mode = rng.choice(["count", "first"])
    code = (f"a, target = {py_list(xs)}, {t}\nfound = []\n\n\ndef go(i, chosen, total):\n    if total == target:\n        found.append(list(chosen))\n        return\n    if i == len(a) or total > target:\n        return\n    chosen.append(a[i])\n    go(i + 1, chosen, total + a[i])     # take a[i]\n    chosen.pop()\n    go(i + 1, chosen, total)            # skip a[i]\n\n\ngo(0, [], 0)\n")
    order = []
    def go(i, ch, tot):
        if tot == t: order.append(list(ch)); return
        if i == len(xs) or tot > t: return
        ch.append(xs[i]); go(i + 1, ch, tot + xs[i]); ch.pop(); go(i + 1, ch, tot)
    go(0, [], 0)
    if mode == "count":
        code += "print(len(found))\n"
        v = str(len(order))
        wrong = [str(len(order) + 1), str(len(order) - 1) if len(order) > 1 else "0", str(2 ** len(xs)), str(len(xs))]
        expl = f"Every subset of {xs} is explored by the take/skip recursion; the subsets with sum {t} are {[list(s) for s in sols]}."
    else:
        code += "print(found[0], found[-1])\n"
        v = f"{py_list(order[0])} {py_list(order[-1])}"
        wrong = [f"{py_list(order[-1])} {py_list(order[0])}", f"{py_list(sorted(order, key=len)[0])} {py_list(order[-1])}", f"{py_list(order[0])} {py_list(order[0][::-1])}", f"{py_list(xs[:2])} {py_list(order[-1])}"]
        expl = "Because 'take' is explored before 'skip', subsets containing earlier elements are found first." + f" First: {order[0]}, last: {order[-1]}."
    return Candidate(T_RB, "Medium", f"rb_subsets_{mode}", "Backtracking (subset sum)", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng), expl)


@fam(T_RB, "Medium")
def rb_permutations(rng):
    s = "".join(rng.sample("ABCDE", rng.randint(3, 4)))
    if rng.random() < 0.4:
        s = s[:-1] + s[0]
    perms = []
    def go(prefix, rest):
        if not rest: perms.append(prefix); return
        used = set()
        for i, ch in enumerate(rest):
            if ch in used: continue
            used.add(ch)
            go(prefix + ch, rest[:i] + rest[i + 1:])
    go("", "".join(sorted(s)))
    k = rng.randint(2, len(perms))
    code = f"out = []\n\n\ndef go(prefix, rest):\n    if not rest:\n        out.append(prefix)\n        return\n    used = set()\n    for i, ch in enumerate(rest):\n        if ch in used:          # skip duplicate choices\n            continue\n        used.add(ch)\n        go(prefix + ch, rest[:i] + rest[i + 1:])\n\n\ngo(\"\", \"\".join(sorted(\"{s}\")))\nprint(len(out), out[{k - 1}])\n"
    import math
    v = f"{len(perms)} {perms[k - 1]}"
    wrong = [f"{math.factorial(len(s))} {perms[k - 1]}" if math.factorial(len(s)) != len(perms) else f"{len(perms) - 1} {perms[k - 1]}", f"{len(perms)} {perms[k] if k < len(perms) else perms[0]}", f"{len(perms)} {perms[k - 2]}", f"{len(perms)} {perms[k - 1][::-1]}"]
    return Candidate(T_RB, "Medium", "rb_permutations", "Generating permutations", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Starting from the sorted string, permutations are produced in lexicographic order; duplicate letters are skipped at each level, so {len(perms)} distinct permutations exist. The {k}-th is {perms[k - 1]}.")


@fam(T_RB, "Medium")
def rb_mutual_ackermann(rng):
    mode = rng.choice(["mutual", "ackermann", "gcd"])
    lang = rng.choice(["python", "c", "java"])
    if mode == "mutual":
        n = rng.randint(5, 25)
        v = "even" if n % 2 == 0 else "odd"
        py = f"def is_even(n):\n    return True if n == 0 else is_odd(n - 1)\n\n\ndef is_odd(n):\n    return False if n == 0 else is_even(n - 1)\n\n\nprint(\"even\" if is_even({n}) else \"odd\", is_odd({n}))\n"
        v = f"{v} {n % 2 == 1}"
        if lang != "python":
            lang = "python"
        code = py
        wrong = [f"{'odd' if n % 2 == 0 else 'even'} {n % 2 == 1}", f"{'even' if n % 2 == 0 else 'odd'} {n % 2 == 0}", f"{'odd' if n % 2 == 0 else 'even'} {n % 2 == 0}", "even False" if v != "even False" else "odd True"]
        expl = f"is_even and is_odd call each other, decreasing n by one each time until 0. {n} is {'even' if n % 2 == 0 else 'odd'}."
    elif mode == "ackermann":
        m, n = rng.choice([(1, rng.randint(2, 6)), (2, rng.randint(1, 4)), (3, rng.randint(1, 3))])
        def A(m, n):
            if m == 0: return n + 1
            if n == 0: return A(m - 1, 1)
            return A(m - 1, A(m, n - 1))
        import sys
        sys.setrecursionlimit(10000)
        val = A(m, n)
        v = str(val)
        cdef = "int A(int m, int n) {\n    if (m == 0) return n + 1;\n    if (n == 0) return A(m - 1, 1);\n    return A(m - 1, A(m, n - 1));\n}\n"
        if lang == "python":
            code = f"def A(m, n):\n    if m == 0:\n        return n + 1\n    if n == 0:\n        return A(m - 1, 1)\n    return A(m - 1, A(m, n - 1))\n\n\nprint(A({m}, {n}))\n"
        elif lang == "c":
            code = "#include <stdio.h>\n\n" + cdef + f"\nint main(void) {{\n    printf(\"%d\\n\", A({m}, {n}));\n    return 0;\n}}\n"
        else:
            code = java_main(f"        System.out.println(A({m}, {n}));", "    static " + cdef.replace("\n", "\n    ").rstrip() + "\n\n")
        wrong = [str(val + 1), str(val - 1), str(m + n + 1), str(2 * val)]
        expl = f"Unfolding the Ackermann recursion gives A({m}, {n}) = {val} (A(1, n) = n + 2, A(2, n) = 2n + 3, A(3, n) = 2^(n+3) − 3)."
    else:
        a, b = rng.randint(20, 300), rng.randint(20, 300)
        import math
        steps = 0; x, y = a, b
        while y: x, y = y, x % y; steps += 1
        v = f"{math.gcd(a, b)} {steps + 1}"
        if lang == "python":
            code = f"calls = 0\n\n\ndef gcd(a, b):\n    global calls\n    calls += 1\n    return a if b == 0 else gcd(b, a % b)\n\n\nprint(gcd({a}, {b}), calls)\n"
        elif lang == "c":
            code = f"#include <stdio.h>\n\nint calls = 0;\n\nint gcd(int a, int b) {{\n    calls++;\n    return b == 0 ? a : gcd(b, a % b);\n}}\n\nint main(void) {{\n    int g = gcd({a}, {b});\n    printf(\"%d %d\\n\", g, calls);\n    return 0;\n}}\n"
        else:
            code = java_main(f"        int g = gcd({a}, {b});\n        System.out.println(g + \" \" + calls);", "    static int calls = 0;\n\n    static int gcd(int a, int b) {\n        calls++;\n        return b == 0 ? a : gcd(b, a % b);\n    }\n\n")
        g = math.gcd(a, b)
        wrong = [f"{g} {steps}", f"{g} {steps + 2}", f"{a * b // g} {steps + 1}", f"{g * 2 if g * 2 <= min(a, b) else max(1, g // 2)} {steps + 1}"]
        expl = f"Euclid's algorithm replaces (a, b) by (b, a mod b) until b = 0. gcd({a}, {b}) = {g}, reached after {steps + 1} calls (including the final call with b = 0)."
    return Candidate(T_RB, "Medium", f"rb_{mode}", "Recursion patterns", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng), expl)


# ------------------------------------------------------------------------------------------- Recursion Hard
@fam(T_RB, "Hard")
def rb_nqueens(rng):
    n = rng.randint(4, 7)
    sols = []
    def go(r, cols, d1, d2, place):
        if r == n: sols.append(place[:]); return
        for c in range(n):
            if c in cols or r - c in d1 or r + c in d2: continue
            place.append(c); go(r + 1, cols | {c}, d1 | {r - c}, d2 | {r + c}, place); place.pop()
    go(0, set(), set(), set(), [])
    code = f"n = {n}\nsolutions = []\n\n\ndef place(row, cols, diag1, diag2, board):\n    if row == n:\n        solutions.append(board[:])\n        return\n    for c in range(n):\n        if c in cols or row - c in diag1 or row + c in diag2:\n            continue\n        board.append(c)\n        place(row + 1, cols | {{c}}, diag1 | {{row - c}}, diag2 | {{row + c}}, board)\n        board.pop()\n\n\nplace(0, set(), set(), set(), [])\nprint(len(solutions), solutions[0])\n"
    v = f"{len(sols)} {py_list(sols[0])}"
    wrong = [f"{len(sols)} {py_list(sols[-1])}", f"{len(sols) // 2 if len(sols) > 2 else len(sols) + 2} {py_list(sols[0])}", f"{len(sols) + 1} {py_list(sols[0])}", f"{len(sols)} {py_list(sols[0][::-1])}" if sols[0] != sols[0][::-1] else f"{len(sols)} {py_list(sols[1]) if len(sols) > 1 else '[0]'}"]
    return Candidate(T_RB, "Hard", "rb_nqueens", "N-Queens", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Rows are filled one by one, skipping columns and both diagonals already attacked. For n = {n} there are {len(sols)} solutions; trying columns in increasing order makes {sols[0]} the first one found.")


@fam(T_RB, "Hard")
def rb_combination_sum(rng):
    cands = sorted(rng.sample(range(2, 9), rng.randint(3, 4)))
    t = rng.randint(8, 16)
    res = []
    def go(i, rem, cur):
        if rem == 0: res.append(cur[:]); return
        for j in range(i, len(cands)):
            if cands[j] > rem: break
            cur.append(cands[j]); go(j, rem - cands[j], cur); cur.pop()
    go(0, t, [])
    if not res:
        return None
    code = f"cands, target = {py_list(cands)}, {t}\nresult = []\n\n\ndef go(start, remaining, combo):\n    if remaining == 0:\n        result.append(combo[:])\n        return\n    for j in range(start, len(cands)):\n        if cands[j] > remaining:\n            break\n        combo.append(cands[j])\n        go(j, remaining - cands[j], combo)   # j, not j + 1: reuse allowed\n        combo.pop()\n\n\ngo(0, target, [])\nprint(len(result), result[-1])\n"
    # without reuse
    nr = [c for r in range(1, len(cands) + 1) for c in combinations(cands, r) if sum(c) == t]
    # ordered (permutation-counting) variant
    @lru_cache(None)
    def ways(r): return 1 if r == 0 else sum(ways(r - c) for c in cands if c <= r)
    v = f"{len(res)} {py_list(res[-1])}"
    wrong = [f"{len(nr)} {py_list(res[-1])}" if len(nr) != len(res) else f"{len(res) + 1} {py_list(res[-1])}", f"{ways(t)} {py_list(res[-1])}" if ways(t) != len(res) else f"{len(res) - 1} {py_list(res[-1])}", f"{len(res)} {py_list(res[0])}" if len(res) > 1 else f"{len(res)} {py_list(sorted(res[0], reverse=True))}", f"{len(res)} {py_list(res[-1][::-1])}" if res[-1] != res[-1][::-1] else f"{len(res) + 2} {py_list(res[-1])}"]
    return Candidate(T_RB, "Hard", "rb_combination_sum", "Backtracking (combination sum)", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Recursing with start = j allows a number to be reused but never revisits smaller indices, so each multiset is produced once in non-decreasing order. There are {len(res)} combinations; the last generated is {res[-1]}.")


@fam(T_RB, "Hard")
def rb_maze_paths(rng):
    r, c = rng.randint(3, 4), rng.randint(3, 5)
    g = [[0] * c for _ in range(r)]
    for _ in range(rng.randint(1, 3)):
        i, j = rng.randrange(r), rng.randrange(c)
        if (i, j) not in ((0, 0), (r - 1, c - 1)): g[i][j] = 1
    @lru_cache(None)
    def cnt(i, j):
        if i >= r or j >= c or g[i][j]: return 0
        if (i, j) == (r - 1, c - 1): return 1
        return cnt(i + 1, j) + cnt(i, j + 1)
    v = cnt(0, 0)
    rows = ", ".join(py_list(x) for x in g)
    code = f"grid = [{rows}]   # 1 = wall\nR, C = len(grid), len(grid[0])\n\n\ndef paths(i, j):\n    if i >= R or j >= C or grid[i][j] == 1:\n        return 0\n    if (i, j) == (R - 1, C - 1):\n        return 1\n    return paths(i + 1, j) + paths(i, j + 1)   # move down or right\n\n\nprint(paths(0, 0))\n"
    import math
    free = math.comb(r + c - 2, r - 1)
    return Candidate(T_RB, "Hard", "rb_grid_paths", "Counting paths recursively", "python", "What does this program print?", code, str(v),
                     distinct_distractors(str(v), [str(free)] + numeric_neighbours(v, rng, (1, 2, 3)), rng),
                     f"Each call adds the paths going down and going right; walls contribute 0. Without walls there would be C({r + c - 2}, {r - 1}) = {free} paths; with these walls there are {v}.")


# ------------------------------------------------------------------------------------------- DP & Greedy Easy
@fam(T_DP, "Easy")
def dp_fib_climb(rng):
    mode = rng.choice(["fib", "stairs3", "tiling"])
    n = rng.randint(6, 20)
    lang = rng.choice(["python", "c", "java", "cpp"])
    if mode == "fib":
        a, b = 0, 1
        for _ in range(n): a, b = b, a + b
        v = a; init = "dp[0] = 0; dp[1] = 1;"; rec = "dp[i] = dp[i - 1] + dp[i - 2];"; start = 2
        expl = f"dp[i] = dp[i−1] + dp[i−2] with dp[0] = 0, dp[1] = 1 builds the Fibonacci numbers bottom-up; dp[{n}] = {v}."
        py_init = "dp[0], dp[1] = 0, 1"; py_rec = "dp[i] = dp[i - 1] + dp[i - 2]"
    elif mode == "stairs3":
        dp = [1, 1, 2] + [0] * n
        for i in range(3, n + 1): dp[i] = dp[i - 1] + dp[i - 2] + dp[i - 3]
        v = dp[n]; init = "dp[0] = 1; dp[1] = 1; dp[2] = 2;"; rec = "dp[i] = dp[i - 1] + dp[i - 2] + dp[i - 3];"; start = 3
        expl = f"To reach step i the last jump was 1, 2 or 3 steps, so dp[i] = dp[i−1] + dp[i−2] + dp[i−3]; dp[{n}] = {v}."
        py_init = "dp[0], dp[1], dp[2] = 1, 1, 2"; py_rec = "dp[i] = dp[i - 1] + dp[i - 2] + dp[i - 3]"
    else:
        dp = [1, 1] + [0] * n
        for i in range(2, n + 1): dp[i] = dp[i - 1] + 2 * dp[i - 2]
        v = dp[n]; init = "dp[0] = 1; dp[1] = 1;"; rec = "dp[i] = dp[i - 1] + 2 * dp[i - 2];"; start = 2
        expl = f"dp[i] = dp[i−1] + 2·dp[i−2] with dp[0] = dp[1] = 1; evaluating up to i = {n} gives {v}."
        py_init = "dp[0], dp[1] = 1, 1"; py_rec = "dp[i] = dp[i - 1] + 2 * dp[i - 2]"
    if v > 2**31 - 1:
        return None
    if lang == "python":
        code = f"n = {n}\ndp = [0] * (n + 1)\n{py_init}\nfor i in range({start}, n + 1):\n    {py_rec}\nprint(dp[n])\n"
    elif lang == "java":
        code = java_main(f"        int n = {n};\n        int[] dp = new int[n + 1];\n        {init}\n        for (int i = {start}; i <= n; i++)\n            {rec}\n        System.out.println(dp[n]);")
    else:
        b = f"    int n = {n};\n    int dp[{n + 1}];\n    {init}\n    for (int i = {start}; i <= n; i++)\n        {rec}\n"
        code = c_main(b + "    printf(\"%d\\n\", dp[n]);") if lang == "c" else cpp_main(b + "    cout << dp[n] << endl;")
    return Candidate(T_DP, "Easy", f"dp_{mode}", "1-D dynamic programming", lang, "What does this program print?", code, str(v),
                     distinct_distractors(str(v), numeric_neighbours(v, rng, (1, 2)) + [str(v * 2 - 1)], rng), expl)


@fam(T_DP, "Easy")
def dp_greedy_coins(rng):
    coins = rng.choice([[1, 2, 5, 10], [1, 5, 10, 25], [1, 2, 5, 10, 20, 50], [1, 3, 9, 27]])
    amt = rng.randint(20, 99)
    res, rem = [], amt
    for c in sorted(coins, reverse=True):
        while rem >= c: res.append(c); rem -= c
    lang = rng.choice(["python", "c", "java"])
    cs = sorted(coins, reverse=True)
    if lang == "python":
        code = f"coins, amount = {py_list(cs)}, {amt}\nused = 0\nfor c in coins:\n    used += amount // c\n    amount %= c\nprint(used)\n"
    elif lang == "c":
        code = c_main(f"    int coins[] = {c_array(cs)};\n    int amount = {amt}, used = 0;\n    for (int i = 0; i < {len(cs)}; i++) {{\n        used += amount / coins[i];\n        amount %= coins[i];\n    }}\n    printf(\"%d\\n\", used);")
    else:
        code = java_main(f"        int[] coins = {c_array(cs)};\n        int amount = {amt}, used = 0;\n        for (int c : coins) {{\n            used += amount / c;\n            amount %= c;\n        }}\n        System.out.println(used);")
    v = len(res)
    return Candidate(T_DP, "Easy", "dp_greedy_coins", "Greedy change-making", lang, "What does this program print?", code, str(v),
                     distinct_distractors(str(v), numeric_neighbours(v, rng, (1, 2, 3)) + [str(len(set(res)))], rng),
                     f"Greedy takes as many of the largest coin as possible, then the next: {amt} = {' + '.join(map(str, res))}, i.e. {v} coins.")


@fam(T_DP, "Easy")
def dp_max_path_triangle(rng):
    rows = rng.randint(3, 5)
    tri = [[rng.randint(1, 9) for _ in range(i + 1)] for i in range(rows)]
    dp = [r[:] for r in tri]
    for i in range(rows - 2, -1, -1):
        for j in range(i + 1):
            dp[i][j] += max(dp[i + 1][j], dp[i + 1][j + 1])
    mode = rng.choice(["max", "min"])
    if mode == "min":
        dp = [r[:] for r in tri]
        for i in range(rows - 2, -1, -1):
            for j in range(i + 1):
                dp[i][j] += min(dp[i + 1][j], dp[i + 1][j + 1])
    v = dp[0][0]
    code = f"tri = {tri}\ndp = [row[:] for row in tri]\nfor i in range(len(tri) - 2, -1, -1):\n    for j in range(i + 1):\n        dp[i][j] += {mode}(dp[i + 1][j], dp[i + 1][j + 1])\nprint(dp[0][0])\n"
    greedy = tri[0][0]; j = 0
    for i in range(1, rows):
        nj = j if (tri[i][j] >= tri[i][j + 1]) == (mode == "max") else j + 1
        j = nj; greedy += tri[i][j]
    return Candidate(T_DP, "Easy", f"dp_triangle_{mode}", "Grid / triangle DP", "python", "What does this program print?", code, str(v),
                     distinct_distractors(str(v), [str(greedy)] + numeric_neighbours(v, rng, (1, 2, 3)), rng),
                     f"Working from the bottom row up, each entry becomes itself plus the {mode} of the two entries below it, so dp[0][0] is the {mode}imum top-to-bottom path sum: {v}.")


# ------------------------------------------------------------------------------------------- DP Medium
@fam(T_DP, "Medium")
def dp_coin_change(rng):
    coins = sorted(rng.sample(range(1, 12), rng.randint(2, 4)))
    amt = rng.randint(10, 30)
    mode = rng.choice(["min", "ways"])
    INF = 10 ** 9
    if mode == "min":
        dp = [0] + [INF] * amt
        for a in range(1, amt + 1):
            for c in coins:
                if c <= a and dp[a - c] + 1 < dp[a]: dp[a] = dp[a - c] + 1
        v = dp[amt] if dp[amt] < INF else -1
        code = f"coins, amount = {py_list(coins)}, {amt}\nINF = float('inf')\ndp = [0] + [INF] * amount\nfor a in range(1, amount + 1):\n    for c in coins:\n        if c <= a:\n            dp[a] = min(dp[a], dp[a - c] + 1)\nprint(dp[amount] if dp[amount] != INF else -1)\n"
        rem, gr = amt, 0
        for c in coins[::-1]: gr += rem // c; rem %= c
        wrong = [str(gr if rem == 0 else -1), str(v + 1), str(v - 1) if v > 1 else "0", str(amt // max(coins))]
        expl = f"dp[a] is the fewest coins making amount a; dp[a] = min over coins c of dp[a−c] + 1. dp[{amt}] = {v}."
    else:
        dp = [1] + [0] * amt
        for c in coins:
            for a in range(c, amt + 1): dp[a] += dp[a - c]
        v = dp[amt]
        @lru_cache(None)
        def ordered(a): return 1 if a == 0 else sum(ordered(a - c) for c in coins if c <= a)
        code = f"coins, amount = {py_list(coins)}, {amt}\nways = [1] + [0] * amount\nfor c in coins:\n    for a in range(c, amount + 1):\n        ways[a] += ways[a - c]\nprint(ways[amount])\n"
        wrong = [str(ordered(amt)), str(v + 1), str(v - 1) if v > 1 else "2", str(v * 2)]
        expl = f"With coins in the outer loop each combination is counted once regardless of order (swapping the loops would count ordered sequences, {ordered(amt)}). There are {v} combinations."
    lang = "python"
    return Candidate(T_DP, "Medium", f"dp_coin_{mode}", "Coin change DP", lang, "What does this program print?", code, str(v), distinct_distractors(str(v), wrong, rng, lambda: str(v + rng.randint(2, 6))), expl)


@fam(T_DP, "Medium")
def dp_lis_lcs(rng):
    mode = rng.choice(["lis", "lcs"])
    lang = rng.choice(["python", "java", "cpp"])
    if mode == "lis":
        xs = [rng.randint(1, 30) for _ in range(rng.randint(7, 10))]
        dp = [1] * len(xs)
        for i in range(len(xs)):
            for j in range(i):
                if xs[j] < xs[i]: dp[i] = max(dp[i], dp[j] + 1)
        v = max(dp)
        if lang == "python":
            code = f"a = {py_list(xs)}\ndp = [1] * len(a)\nfor i in range(len(a)):\n    for j in range(i):\n        if a[j] < a[i]:\n            dp[i] = max(dp[i], dp[j] + 1)\nprint(max(dp))\n"
        elif lang == "java":
            code = java_main(f"        int[] a = {c_array(xs)};\n        int[] dp = new int[a.length];\n        int best = 0;\n        for (int i = 0; i < a.length; i++) {{\n            dp[i] = 1;\n            for (int j = 0; j < i; j++)\n                if (a[j] < a[i]) dp[i] = Math.max(dp[i], dp[j] + 1);\n            best = Math.max(best, dp[i]);\n        }}\n        System.out.println(best);")
        else:
            code = cpp_main(f"    vector<int> a = {c_array(xs)};\n    vector<int> dp(a.size(), 1);\n    int best = 0;\n    for (size_t i = 0; i < a.size(); i++) {{\n        for (size_t j = 0; j < i; j++)\n            if (a[j] < a[i]) dp[i] = max(dp[i], dp[j] + 1);\n        best = max(best, dp[i]);\n    }}\n    cout << best << endl;", "#include <algorithm>\n#include <iostream>\n#include <vector>\nusing namespace std;")
        nd = [1] * len(xs)
        for i in range(len(xs)):
            for j in range(i):
                if xs[j] <= xs[i]: nd[i] = max(nd[i], nd[j] + 1)
        wrong = [str(max(nd)) if max(nd) != v else str(v + 1), str(v - 1), str(len(set(xs))), str(dp[-1]) if dp[-1] != v else str(v + 2)]
        expl = f"dp[i] is the length of the longest strictly increasing subsequence ending at index i: {dp}. The answer is the maximum, {v}."
    else:
        a = "".join(rng.choice("ABCD") for _ in range(rng.randint(5, 8)))
        b = "".join(rng.choice("ABCD") for _ in range(rng.randint(5, 8)))
        dp = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
        for i in range(1, len(a) + 1):
            for j in range(1, len(b) + 1):
                dp[i][j] = dp[i - 1][j - 1] + 1 if a[i - 1] == b[j - 1] else max(dp[i - 1][j], dp[i][j - 1])
        v = dp[-1][-1]
        if lang == "python":
            code = f"a, b = \"{a}\", \"{b}\"\ndp = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]\nfor i in range(1, len(a) + 1):\n    for j in range(1, len(b) + 1):\n        if a[i - 1] == b[j - 1]:\n            dp[i][j] = dp[i - 1][j - 1] + 1\n        else:\n            dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])\nprint(dp[-1][-1])\n"
        elif lang == "java":
            code = java_main(f"        String a = \"{a}\", b = \"{b}\";\n        int[][] dp = new int[a.length() + 1][b.length() + 1];\n        for (int i = 1; i <= a.length(); i++)\n            for (int j = 1; j <= b.length(); j++)\n                dp[i][j] = a.charAt(i - 1) == b.charAt(j - 1) ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);\n        System.out.println(dp[a.length()][b.length()]);")
        else:
            code = cpp_main(f"    string a = \"{a}\", b = \"{b}\";\n    vector<vector<int>> dp(a.size() + 1, vector<int>(b.size() + 1, 0));\n    for (size_t i = 1; i <= a.size(); i++)\n        for (size_t j = 1; j <= b.size(); j++)\n            dp[i][j] = a[i - 1] == b[j - 1] ? dp[i - 1][j - 1] + 1 : max(dp[i - 1][j], dp[i][j - 1]);\n    cout << dp[a.size()][b.size()] << endl;", "#include <algorithm>\n#include <iostream>\n#include <string>\n#include <vector>\nusing namespace std;")
        # longest common substring distractor
        best = 0
        for i in range(len(a)):
            for j in range(len(b)):
                k = 0
                while i + k < len(a) and j + k < len(b) and a[i + k] == b[j + k]: k += 1
                best = max(best, k)
        wrong = [str(best) if best != v else str(v + 1), str(v - 1), str(sum(min(a.count(ch), b.count(ch)) for ch in "ABCD")) if sum(min(a.count(ch), b.count(ch)) for ch in "ABCD") != v else str(v + 2), str(min(len(a), len(b)))]
        expl = f"dp[i][j] is the LCS length of the first i characters of \"{a}\" and the first j of \"{b}\". Matching characters extend the diagonal value; otherwise take the better of dropping one character. The LCS length is {v}."
    return Candidate(T_DP, "Medium", f"dp_{mode}", "Subsequence DP", lang, "What does this program print?", code, str(v), distinct_distractors(str(v), wrong, rng, lambda: str(v + rng.randint(2, 4))), expl)


@fam(T_DP, "Medium")
def dp_activity_selection(rng):
    n = rng.randint(6, 8)
    acts = []
    for _ in range(n):
        s = rng.randint(0, 20); acts.append((s, s + rng.randint(1, 7)))
    by_end = sorted(acts, key=lambda a: a[1])
    chosen, last = [], -1
    for s, e in by_end:
        if s >= last: chosen.append((s, e)); last = e
    by_start, last2, c2 = sorted(acts), -1, 0
    for s, e in by_start:
        if s >= last2: c2 += 1; last2 = e
    by_len, c3, taken = sorted(acts, key=lambda a: a[1] - a[0]), 0, []
    for s, e in by_len:
        if all(e <= ts or s >= te for ts, te in taken): taken.append((s, e)); c3 += 1
    code = f"activities = {acts!r}   # (start, end)\nactivities.sort(key=lambda a: a[1])\ncount, last_end, picked = 0, -1, []\nfor start, end in activities:\n    if start >= last_end:\n        count += 1\n        last_end = end\n        picked.append((start, end))\nprint(count, picked[-1])\n"
    v = f"{len(chosen)} {chosen[-1]}"
    wrong = [f"{c2} {chosen[-1]}" if c2 != len(chosen) else f"{len(chosen) + 1} {chosen[-1]}", f"{len(chosen)} {by_end[-1]}" if by_end[-1] != chosen[-1] else f"{len(chosen) - 1} {chosen[-1]}", f"{len(chosen)} {chosen[0]}" if len(chosen) > 1 else f"{n} {chosen[-1]}", f"{c3 if c3 != len(chosen) else len(chosen) + 2} {chosen[-1]}"]
    return Candidate(T_DP, "Medium", "dp_activity", "Greedy activity selection", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Choosing the activity that finishes earliest leaves the most room for the rest, which is optimal. Sorted by end time, the greedy picks {chosen}.")


@fam(T_DP, "Medium")
def dp_grid_paths_cost(rng):
    r, c = rng.randint(3, 4), rng.randint(3, 5)
    g = [[rng.randint(1, 9) for _ in range(c)] for _ in range(r)]
    dp = [[0] * c for _ in range(r)]
    for i in range(r):
        for j in range(c):
            if i == 0 and j == 0: dp[i][j] = g[0][0]
            elif i == 0: dp[i][j] = dp[i][j - 1] + g[i][j]
            elif j == 0: dp[i][j] = dp[i - 1][j] + g[i][j]
            else: dp[i][j] = min(dp[i - 1][j], dp[i][j - 1]) + g[i][j]
    v = dp[-1][-1]
    lang = rng.choice(["python", "java"])
    if lang == "python":
        code = f"g = {g}\nR, C = len(g), len(g[0])\ndp = [[0] * C for _ in range(R)]\nfor i in range(R):\n    for j in range(C):\n        if i == 0 and j == 0:\n            dp[i][j] = g[0][0]\n        elif i == 0:\n            dp[i][j] = dp[i][j - 1] + g[i][j]\n        elif j == 0:\n            dp[i][j] = dp[i - 1][j] + g[i][j]\n        else:\n            dp[i][j] = min(dp[i - 1][j], dp[i][j - 1]) + g[i][j]\nprint(dp[-1][-1])\n"
    else:
        rows = ", ".join("{" + ", ".join(map(str, x)) + "}" for x in g)
        code = java_main(f"        int[][] g = {{{rows}}};\n        int R = g.length, C = g[0].length;\n        int[][] dp = new int[R][C];\n        for (int i = 0; i < R; i++)\n            for (int j = 0; j < C; j++) {{\n                if (i == 0 && j == 0) dp[i][j] = g[0][0];\n                else if (i == 0) dp[i][j] = dp[i][j - 1] + g[i][j];\n                else if (j == 0) dp[i][j] = dp[i - 1][j] + g[i][j];\n                else dp[i][j] = Math.min(dp[i - 1][j], dp[i][j - 1]) + g[i][j];\n            }}\n        System.out.println(dp[R - 1][C - 1]);")
    # greedy path distractor
    i = j = 0; gs = g[0][0]
    while (i, j) != (r - 1, c - 1):
        if i == r - 1: j += 1
        elif j == c - 1: i += 1
        elif g[i + 1][j] <= g[i][j + 1]: i += 1
        else: j += 1
        gs += g[i][j]
    mx = [[0] * c for _ in range(r)]
    for a in range(r):
        for b in range(c):
            mx[a][b] = g[a][b] + max(mx[a - 1][b] if a else 0, mx[a][b - 1] if b else 0)
    return Candidate(T_DP, "Medium", "dp_min_path", "2-D grid DP", lang, "What does this program print?", code, str(v),
                     distinct_distractors(str(v), [str(gs), str(mx[-1][-1])] + numeric_neighbours(v, rng, (1, 2)), rng),
                     f"dp[i][j] is the cheapest cost to reach cell (i, j) moving only right or down; each cell adds its cost to the cheaper of the cells above and to the left. dp at the bottom-right is {v}.")


# ------------------------------------------------------------------------------------------- DP Hard
@fam(T_DP, "Hard")
def dp_knapsack(rng):
    n = rng.randint(4, 5)
    w = [rng.randint(1, 8) for _ in range(n)]
    val = [rng.randint(5, 40) for _ in range(n)]
    cap = rng.randint(8, 15)
    mode = rng.choice(["01", "unbounded"])
    dp = [0] * (cap + 1)
    if mode == "01":
        for i in range(n):
            for c in range(cap, w[i] - 1, -1): dp[c] = max(dp[c], dp[c - w[i]] + val[i])
        loop = "for c in range(cap, w[i] - 1, -1):    # backwards: each item at most once"
        expl_kind = "Iterating capacities downwards ensures each item is used at most once (0/1 knapsack)."
        alt = [0] * (cap + 1)
        for i in range(n):
            for c in range(w[i], cap + 1): alt[c] = max(alt[c], alt[c - w[i]] + val[i])
    else:
        for i in range(n):
            for c in range(w[i], cap + 1): dp[c] = max(dp[c], dp[c - w[i]] + val[i])
        loop = "for c in range(w[i], cap + 1):        # forwards: items may repeat"
        expl_kind = "Iterating capacities upwards lets an item be added again (unbounded knapsack)."
        alt = [0] * (cap + 1)
        for i in range(n):
            for c in range(cap, w[i] - 1, -1): alt[c] = max(alt[c], alt[c - w[i]] + val[i])
    code = f"w = {py_list(w)}\nval = {py_list(val)}\ncap = {cap}\ndp = [0] * (cap + 1)\nfor i in range(len(w)):\n    {loop}\n        dp[c] = max(dp[c], dp[c - w[i]] + val[i])\nprint(dp[cap])\n"
    # greedy by ratio (0/1)
    order = sorted(range(n), key=lambda i: -val[i] / w[i]); rem = cap; gv = 0
    for i in order:
        if w[i] <= rem: rem -= w[i]; gv += val[i]
    v = dp[cap]
    return Candidate(T_DP, "Hard", f"dp_knapsack_{mode}", "Knapsack", "python", "What does this program print?", code, str(v),
                     distinct_distractors(str(v), [str(alt[cap]), str(gv), str(sum(val))] + numeric_neighbours(v, rng, (1, 3, 5)), rng),
                     f"{expl_kind} The best total value within capacity {cap} is {v}.")


@fam(T_DP, "Hard")
def dp_edit_distance(rng):
    words = ["kitten", "sitting", "sunday", "saturday", "intention", "execution", "horse", "ros", "flaw", "lawn", "algorithm", "altruistic", "book", "back", "cart", "march", "graph", "giraffe", "plane", "planet"]
    a, b = rng.sample(words, 2)
    if rng.random() < 0.5:
        b = a[:]
        for _ in range(rng.randint(1, 3)):
            op = rng.choice(["ins", "del", "sub"]); i = rng.randrange(len(b) + (op == "ins"))
            if op == "ins": b = b[:i] + rng.choice("aeiorst") + b[i:]
            elif op == "del" and len(b) > 2: b = b[:i] + b[i + 1:]
            elif i < len(b): b = b[:i] + rng.choice("aeiorst") + b[i + 1:]
        if a == b: b = b + "s"
    m, n = len(a), len(b)
    dp = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(m + 1): dp[i][0] = i
    for j in range(n + 1): dp[0][j] = j
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            dp[i][j] = dp[i - 1][j - 1] if a[i - 1] == b[j - 1] else 1 + min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])
    v = dp[m][n]
    lang = rng.choice(["python", "cpp", "java"])
    if lang == "python":
        code = f"a, b = \"{a}\", \"{b}\"\nm, n = len(a), len(b)\ndp = [[0] * (n + 1) for _ in range(m + 1)]\nfor i in range(m + 1):\n    dp[i][0] = i\nfor j in range(n + 1):\n    dp[0][j] = j\nfor i in range(1, m + 1):\n    for j in range(1, n + 1):\n        if a[i - 1] == b[j - 1]:\n            dp[i][j] = dp[i - 1][j - 1]\n        else:\n            dp[i][j] = 1 + min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])\nprint(dp[m][n])\n"
    elif lang == "cpp":
        code = cpp_main(f"    string a = \"{a}\", b = \"{b}\";\n    int m = a.size(), n = b.size();\n    vector<vector<int>> dp(m + 1, vector<int>(n + 1));\n    for (int i = 0; i <= m; i++) dp[i][0] = i;\n    for (int j = 0; j <= n; j++) dp[0][j] = j;\n    for (int i = 1; i <= m; i++)\n        for (int j = 1; j <= n; j++)\n            dp[i][j] = a[i - 1] == b[j - 1] ? dp[i - 1][j - 1]\n                                           : 1 + min({{dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]}});\n    cout << dp[m][n] << endl;", "#include <algorithm>\n#include <iostream>\n#include <string>\n#include <vector>\nusing namespace std;")
    else:
        code = java_main(f"        String a = \"{a}\", b = \"{b}\";\n        int m = a.length(), n = b.length();\n        int[][] dp = new int[m + 1][n + 1];\n        for (int i = 0; i <= m; i++) dp[i][0] = i;\n        for (int j = 0; j <= n; j++) dp[0][j] = j;\n        for (int i = 1; i <= m; i++)\n            for (int j = 1; j <= n; j++)\n                dp[i][j] = a.charAt(i - 1) == b.charAt(j - 1) ? dp[i - 1][j - 1]\n                        : 1 + Math.min(dp[i - 1][j], Math.min(dp[i][j - 1], dp[i - 1][j - 1]));\n        System.out.println(dp[m][n]);")
    ham = abs(m - n) + sum(1 for x, y in zip(a, b) if x != y)
    return Candidate(T_DP, "Hard", "dp_edit_distance", "Edit distance", lang, "What does this program print?", code, str(v),
                     distinct_distractors(str(v), [str(ham), str(abs(m - n))] + numeric_neighbours(v, rng, (1, 2)), rng),
                     f"dp[i][j] is the minimum number of insertions, deletions and substitutions turning the first i characters of \"{a}\" into the first j of \"{b}\". The full edit distance is {v}.")


@fam(T_DP, "Hard")
def dp_fractional_knapsack(rng):
    n = rng.randint(3, 5)
    items = [(rng.randint(10, 60), rng.randint(2, 10)) for _ in range(n)]  # (value, weight)
    cap = rng.randint(8, 20)
    order = sorted(items, key=lambda x: -x[0] / x[1])
    rem, tot = cap, 0.0
    for val, w in order:
        take = min(w, rem); tot += val * take / w; rem -= take
        if rem == 0: break
    v = f"{tot:.2f}"
    code = f"items = {items!r}   # (value, weight)\ncap = {cap}\nitems.sort(key=lambda it: it[0] / it[1], reverse=True)\ntotal = 0.0\nfor value, weight in items:\n    take = min(weight, cap)\n    total += value * take / weight\n    cap -= take\n    if cap == 0:\n        break\nprint(f\"{{total:.2f}}\")\n"
    # 0/1 dp distractor
    dp = [0] * (cap + 1)
    for val, w in items:
        for c in range(cap, w - 1, -1): dp[c] = max(dp[c], dp[c - w] + val)
    by_val = sorted(items, key=lambda x: -x[0]); rem, t2 = cap, 0.0
    for val, w in by_val:
        take = min(w, rem); t2 += val * take / w; rem -= take
    wrong = [f"{dp[cap]:.2f}", f"{t2:.2f}", f"{sum(x[0] for x in items):.2f}", f"{tot + 1:.2f}"]
    return Candidate(T_DP, "Hard", "dp_fractional", "Greedy fractional knapsack", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"With fractions allowed, taking items in decreasing value/weight ratio is optimal; the last item may be taken partially. Total value: {v}.")


@fam(T_DP, "Hard")
def dp_partition_lps(rng):
    mode = rng.choice(["partition", "lps", "max_product"])
    if mode == "partition":
        xs = [rng.randint(1, 15) for _ in range(rng.randint(5, 7))]
        tot = sum(xs)
        reach = {0}
        for x in xs: reach |= {r + x for r in reach}
        best = min(abs(tot - 2 * r) for r in reach)
        code = f"a = {py_list(xs)}\ntotal = sum(a)\nreach = {{0}}\nfor x in a:\n    reach |= {{r + x for r in reach}}\nprint(min(abs(total - 2 * r) for r in reach))\n"
        v = str(best)
        srt = sorted(xs, reverse=True); s1 = s2 = 0
        for x in srt:
            if s1 <= s2: s1 += x
            else: s2 += x
        wrong = [str(abs(s1 - s2)) if abs(s1 - s2) != best else str(best + 2), str(tot % 2), str(best + 1), str(abs(sum(xs[::2]) - sum(xs[1::2])))]
        expl = f"reach is the set of all achievable subset sums; the best split minimises |total − 2·r|. For {xs} the minimum difference is {best}."
    elif mode == "lps":
        s = "".join(rng.choice("abcb") for _ in range(rng.randint(6, 9)))
        n = len(s)
        dp = [[0] * n for _ in range(n)]
        for i in range(n - 1, -1, -1):
            dp[i][i] = 1
            for j in range(i + 1, n):
                dp[i][j] = dp[i + 1][j - 1] + 2 if s[i] == s[j] else max(dp[i + 1][j], dp[i][j - 1])
        v = str(dp[0][n - 1])
        code = f"s = \"{s}\"\nn = len(s)\ndp = [[0] * n for _ in range(n)]\nfor i in range(n - 1, -1, -1):\n    dp[i][i] = 1\n    for j in range(i + 1, n):\n        if s[i] == s[j]:\n            dp[i][j] = dp[i + 1][j - 1] + 2\n        else:\n            dp[i][j] = max(dp[i + 1][j], dp[i][j - 1])\nprint(dp[0][n - 1])\n"
        sub = max(j - i for i in range(n) for j in range(i + 1, n + 1) if s[i:j] == s[i:j][::-1])
        x = int(v)
        wrong = [str(sub) if sub != x else str(x + 1), str(x - 1), str(n), str(x + 2)]
        expl = f"dp[i][j] is the longest palindromic subsequence of s[i..j] (characters need not be adjacent). For \"{s}\" it is {v}; the longest palindromic substring is only {sub}."
    else:
        xs = [rng.randint(-5, 5) or 2 for _ in range(rng.randint(6, 8))]
        hi = lo = best = xs[0]
        for x in xs[1:]:
            cand = (x, hi * x, lo * x)
            hi, lo = max(cand), min(cand)
            best = max(best, hi)
        v = str(best)
        code = f"a = {py_list(xs)}\nhi = lo = best = a[0]\nfor x in a[1:]:\n    hi, lo = max(x, hi * x, lo * x), min(x, hi * x, lo * x)\n    best = max(best, hi)\nprint(best)\n"
        kad = cur = xs[0]
        for x in xs[1:]:
            cur = max(x, cur * x); kad = max(kad, cur)
        wrong = [str(kad) if kad != best else str(best + 1), str(max(xs)), str(abs(best) * -1 if best else 1), str(best * 2)]
        expl = "Because a negative number can turn the smallest product into the largest, the algorithm tracks both the maximum and minimum product ending at each index." + f" The maximum product subarray is {best}."
    return Candidate(T_DP, "Hard", f"dp_{mode}", "Advanced DP", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng), expl)
