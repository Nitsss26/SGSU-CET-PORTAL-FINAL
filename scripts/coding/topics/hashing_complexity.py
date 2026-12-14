"""Hashing & Heaps (80) and Complexity Analysis & Debugging (80)."""
from __future__ import annotations

import heapq
import random
from collections import Counter, defaultdict

from common import (Candidate, c_array, c_main, cpp_main, distinct_distractors, ind, java_main, numeric_neighbours, py_list,
                    registry)

FAMILIES, fam = registry()
T_HH = "Hashing & Heaps"
T_CX = "Complexity Analysis & Debugging"


def sp(xs):
    return " ".join(map(str, xs))


WORDS = ["apple", "mango", "kiwi", "grape", "lemon", "peach", "plum", "fig", "date", "lime", "pear", "melon"]


# ------------------------------------------------------------------------------------------- Hashing Easy
@fam(T_HH, "Easy")
def hh_frequency(rng):
    pool = rng.sample(WORDS, rng.randint(3, 4))
    xs = [rng.choice(pool) for _ in range(rng.randint(7, 10))]
    cnt = Counter(xs)
    lang = rng.choice(["python", "java", "cpp"])
    key = rng.choice(pool)
    if lang == "python":
        code = f"words = {xs!r}\nfreq = {{}}\nfor w in words:\n    freq[w] = freq.get(w, 0) + 1\nprint(len(freq), freq.get(\"{key}\", 0))\n"
    elif lang == "java":
        arr = ", ".join(f"\"{w}\"" for w in xs)
        code = java_main(f"        String[] words = {{{arr}}};\n        Map<String, Integer> freq = new HashMap<>();\n        for (String w : words) freq.merge(w, 1, Integer::sum);\n        System.out.println(freq.size() + \" \" + freq.getOrDefault(\"{key}\", 0));", imports="import java.util.HashMap;\nimport java.util.Map;")
    else:
        arr = ", ".join(f"\"{w}\"" for w in xs)
        code = cpp_main(f"    vector<string> words = {{{arr}}};\n    unordered_map<string, int> freq;\n    for (auto &w : words) freq[w]++;\n    cout << freq.size() << \" \" << freq[\"{key}\"] << endl;", "#include <iostream>\n#include <string>\n#include <unordered_map>\n#include <vector>\nusing namespace std;")
    v = f"{len(cnt)} {cnt[key]}"
    wrong = [f"{len(xs)} {cnt[key]}", f"{len(cnt)} {cnt[key] + 1}", f"{len(cnt)} {max(cnt.values())}" if max(cnt.values()) != cnt[key] else f"{len(cnt) + 1} {cnt[key]}", f"{len(cnt) - 1} {cnt[key]}"]
    return Candidate(T_HH, "Easy", "hh_frequency", "Frequency counting with hash maps", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"The map stores one entry per distinct word ({len(cnt)} of them); \"{key}\" occurs {cnt[key]} time(s).")


@fam(T_HH, "Easy")
def hh_set_ops(rng):
    a = set(rng.sample(range(1, 15), rng.randint(4, 7)))
    b = set(rng.sample(range(1, 15), rng.randint(4, 7)))
    code = f"a = {set(sorted(a))!r}\nb = {set(sorted(b))!r}\nprint(len(a | b), len(a & b), sorted(a - b))\n"
    code = f"a = set({sorted(a)!r})\nb = set({sorted(b)!r})\nprint(len(a | b), len(a & b), sorted(a - b))\n"
    v = f"{len(a | b)} {len(a & b)} {sorted(a - b)}"
    wrong = [f"{len(a) + len(b)} {len(a & b)} {sorted(a - b)}", f"{len(a | b)} {len(a & b)} {sorted(b - a)}", f"{len(a | b)} {len(a ^ b)} {sorted(a - b)}", f"{len(a | b)} {len(a & b)} {sorted(a ^ b)}"]
    return Candidate(T_HH, "Easy", "hh_set_ops", "Sets", "python", "What does this Python code print?", code, v, distinct_distractors(v, wrong, rng),
                     f"| is union ({len(a | b)} elements), & is intersection ({sorted(a & b)}), and a − b keeps elements of a not in b: {sorted(a - b)}.")


@fam(T_HH, "Easy")
def hh_heapq_pops(rng):
    xs = rng.sample(range(1, 60), rng.randint(5, 8))
    k = rng.randint(2, 4)
    mode = rng.choice(["min", "max"])
    if mode == "min":
        code = f"import heapq\n\nh = []\nfor x in {py_list(xs)}:\n    heapq.heappush(h, x)\nprint([heapq.heappop(h) for _ in range({k})])\n"
        res = sorted(xs)[:k]
        wrong = [sorted(xs, reverse=True)[:k], xs[:k], sorted(xs)[1:k + 1], sorted(xs[:k])]
        expl = f"heapq is a min-heap: each heappop removes the smallest remaining value, so the first {k} pops are the {k} smallest: {res}."
    else:
        code = f"import heapq\n\nh = []\nfor x in {py_list(xs)}:\n    heapq.heappush(h, -x)       # store negatives for a max-heap\nprint([-heapq.heappop(h) for _ in range({k})])\n"
        res = sorted(xs, reverse=True)[:k]
        wrong = [sorted(xs)[:k], [-x for x in sorted(xs, reverse=True)[:k]], xs[:k], sorted(xs, reverse=True)[1:k + 1]]
        expl = f"Pushing negated values turns heapq's min-heap into a max-heap, so the pops return the {k} largest values in decreasing order: {res}."
    v = py_list(res)
    return Candidate(T_HH, "Easy", f"hh_heapq_{mode}", "Heaps with heapq", "python", "What does this Python code print?", code, v, distinct_distractors(v, [py_list(w) for w in wrong], rng), expl)


@fam(T_HH, "Easy")
def hh_mod_hash(rng):
    m = rng.choice([5, 7, 10, 11, 13])
    keys = rng.sample(range(10, 120), rng.randint(6, 8))
    buckets = [0] * m
    for k in keys: buckets[k % m] += 1
    lang = rng.choice(["c", "java", "python"])
    if lang == "python":
        code = f"m = {m}\nbuckets = [0] * m\nfor key in {py_list(keys)}:\n    buckets[key % m] += 1\nprint(*buckets)\n"
    elif lang == "c":
        code = c_main(f"    int keys[] = {c_array(keys)};\n    int buckets[{m}] = {{0}};\n    for (int i = 0; i < {len(keys)}; i++) buckets[keys[i] % {m}]++;\n    for (int i = 0; i < {m}; i++) printf(\"%d \", buckets[i]);\n    printf(\"\\n\");")
    else:
        code = java_main(f"        int[] keys = {c_array(keys)};\n        int[] buckets = new int[{m}];\n        for (int k : keys) buckets[k % {m}]++;\n        StringBuilder sb = new StringBuilder();\n        for (int b : buckets) sb.append(b).append(' ');\n        System.out.println(sb.toString().trim());")
    v = sp(buckets)
    b2 = [0] * m
    for k in keys: b2[(k // 10) % m] += 1
    wrong = [sp(b2), sp(buckets[::-1]), sp(buckets[1:] + buckets[:1]), sp(sorted(buckets, reverse=True))]
    return Candidate(T_HH, "Easy", "hh_mod_hash", "Hash functions (division method)", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Each key goes to bucket key mod {m}; counting per bucket gives {v}.")


# ------------------------------------------------------------------------------------------- Hashing Medium
@fam(T_HH, "Medium")
def hh_heap_array(rng):
    xs = rng.sample(range(1, 60), rng.randint(6, 8))
    mode = rng.choice(["push", "heapify", "pop"])
    if mode == "push":
        h = []
        for x in xs: heapq.heappush(h, x)
        code = f"import heapq\n\nh = []\nfor x in {py_list(xs)}:\n    heapq.heappush(h, x)\nprint(h)\n"
        alt = xs[:]; heapq.heapify(alt)
        expl = "Each push appends the value and sifts it up while it is smaller than its parent at (i − 1) // 2."
    elif mode == "heapify":
        h = xs[:]; heapq.heapify(h)
        code = f"import heapq\n\nh = {py_list(xs)}\nheapq.heapify(h)\nprint(h)\n"
        alt = []
        for x in xs: heapq.heappush(alt, x)
        expl = "heapify sifts down every internal node from the last parent back to the root (bottom-up heap construction), which can produce a different valid heap than pushing one by one."
    else:
        h = xs[:]; heapq.heapify(h); heapq.heappop(h)
        code = f"import heapq\n\nh = {py_list(xs)}\nheapq.heapify(h)\nheapq.heappop(h)\nprint(h)\n"
        alt = sorted(xs)[1:]
        expl = "heappop removes the root, moves the last element to the root and sifts it down."
    v = py_list(h)
    wrong = [py_list(alt) if alt != h else py_list(sorted(h)), py_list(sorted(h)), py_list(sorted(h, reverse=True)), py_list(h[:1] + h[1:][::-1])]
    return Candidate(T_HH, "Medium", f"hh_heap_{mode}", "Binary heap array layout", "python", "What does this Python code print?", code, v, distinct_distractors(v, wrong, rng), expl + f" Final array: {v}.")


@fam(T_HH, "Medium")
def hh_two_sum(rng):
    xs = rng.sample(range(1, 40), rng.randint(6, 9))
    i, j = sorted(rng.sample(range(len(xs)), 2))
    t = xs[i] + xs[j]
    seen, ans = {}, None
    for k, x in enumerate(xs):
        if t - x in seen:
            ans = (seen[t - x], k); break
        seen[x] = k
    lang = rng.choice(["python", "java", "cpp"])
    if lang == "python":
        code = f"a, target = {py_list(xs)}, {t}\nseen = {{}}\nfor i, x in enumerate(a):\n    if target - x in seen:\n        print(seen[target - x], i, len(seen))\n        break\n    seen[x] = i\n"
    elif lang == "java":
        code = java_main(f"        int[] a = {c_array(xs)};\n        int target = {t};\n        Map<Integer, Integer> seen = new HashMap<>();\n        for (int i = 0; i < a.length; i++) {{\n            if (seen.containsKey(target - a[i])) {{\n                System.out.println(seen.get(target - a[i]) + \" \" + i + \" \" + seen.size());\n                break;\n            }}\n            seen.put(a[i], i);\n        }}", imports="import java.util.HashMap;\nimport java.util.Map;")
    else:
        code = cpp_main(f"    vector<int> a = {c_array(xs)};\n    int target = {t};\n    unordered_map<int, int> seen;\n    for (int i = 0; i < (int)a.size(); i++) {{\n        if (seen.count(target - a[i])) {{\n            cout << seen[target - a[i]] << \" \" << i << \" \" << seen.size() << endl;\n            break;\n        }}\n        seen[a[i]] = i;\n    }}", "#include <iostream>\n#include <unordered_map>\n#include <vector>\nusing namespace std;")
    v = f"{ans[0]} {ans[1]} {ans[1]}"
    wrong = [f"{ans[0]} {ans[1]} {ans[1] + 1}", f"{ans[1]} {ans[0]} {ans[1]}", f"{ans[0]} {ans[1]} {len(xs)}", f"{ans[0] + 1} {ans[1] + 1} {ans[1]}"]
    return Candidate(T_HH, "Medium", "hh_two_sum", "Two-sum with a hash map", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Each element first checks whether its complement {t} − x was seen earlier, then stores itself. The first completed pair is at indices {ans[0]} and {ans[1]}, when the map holds the {ans[1]} earlier elements.")


@fam(T_HH, "Medium")
def hh_first_unique(rng):
    s = "".join(rng.choice("abcdefg"[: rng.randint(4, 7)]) for _ in range(rng.randint(8, 12)))
    cnt = Counter(s)
    first = next((i for i, ch in enumerate(s) if cnt[ch] == 1), -1)
    lang = rng.choice(["python", "java", "c"])
    if lang == "python":
        code = f"s = \"{s}\"\ncount = {{}}\nfor ch in s:\n    count[ch] = count.get(ch, 0) + 1\nans = -1\nfor i, ch in enumerate(s):\n    if count[ch] == 1:\n        ans = i\n        break\nprint(ans, len(count))\n"
    elif lang == "java":
        code = java_main(f"        String s = \"{s}\";\n        int[] count = new int[26];\n        for (char ch : s.toCharArray()) count[ch - 'a']++;\n        int ans = -1, distinct = 0;\n        for (int c : count) if (c > 0) distinct++;\n        for (int i = 0; i < s.length(); i++)\n            if (count[s.charAt(i) - 'a'] == 1) {{ ans = i; break; }}\n        System.out.println(ans + \" \" + distinct);")
    else:
        code = c_main(f"    const char *s = \"{s}\";\n    int count[26] = {{0}}, ans = -1, distinct = 0;\n    for (int i = 0; s[i]; i++) count[s[i] - 'a']++;\n    for (int i = 0; i < 26; i++) if (count[i] > 0) distinct++;\n    for (int i = 0; s[i]; i++)\n        if (count[s[i] - 'a'] == 1) {{ ans = i; break; }}\n    printf(\"%d %d\\n\", ans, distinct);")
    v = f"{first} {len(cnt)}"
    uniq = [i for i, ch in enumerate(s) if cnt[ch] == 1]
    wrong = [f"{uniq[-1] if uniq else 0} {len(cnt)}" if uniq and uniq[-1] != first else f"{first + 1} {len(cnt)}", f"{first} {len(s)}", f"{first} {len(cnt) + 1}", f"{-1 if first >= 0 else 0} {len(cnt)}"]
    return Candidate(T_HH, "Medium", "hh_first_unique", "First non-repeating character", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"A first pass counts every character; a second pass returns the first index whose count is 1. In \"{s}\" that index is {first}; there are {len(cnt)} distinct characters.")


@fam(T_HH, "Medium")
def hh_pq_other_langs(rng):
    xs = rng.sample(range(1, 60), rng.randint(5, 7))
    k = rng.randint(2, 4)
    lang = rng.choice(["cpp", "java"])
    if lang == "cpp":
        code = cpp_main(f"    priority_queue<int> pq;\n    for (int x : {{{', '.join(map(str, xs))}}}) pq.push(x);\n    for (int i = 0; i < {k}; i++) {{\n        cout << pq.top() << ' ';\n        pq.pop();\n    }}\n    cout << \"| \" << pq.size() << endl;", "#include <iostream>\n#include <queue>\nusing namespace std;")
        res = sorted(xs, reverse=True)[:k]; alt = sorted(xs)[:k]
        v = sp(res) + f" | {len(xs) - k}"
        expl = "std::priority_queue is a max-heap by default, so top() is always the largest remaining element."
    else:
        code = java_main(f"        PriorityQueue<Integer> pq = new PriorityQueue<>();\n        for (int x : new int[] {{{', '.join(map(str, xs))}}}) pq.add(x);\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < {k}; i++) sb.append(pq.poll()).append(' ');\n        System.out.println(sb + \"| \" + pq.size());", imports="import java.util.PriorityQueue;")
        res = sorted(xs)[:k]; alt = sorted(xs, reverse=True)[:k]
        v = sp(res) + f" | {len(xs) - k}"
        expl = "java.util.PriorityQueue is a min-heap by default, so poll() returns the smallest remaining element."
    wrong = [sp(alt) + f" | {len(xs) - k}", sp(xs[:k]) + f" | {len(xs) - k}", sp(res) + f" | {len(xs)}", sp(res[::-1]) + f" | {len(xs) - k}"]
    return Candidate(T_HH, "Medium", f"hh_pq_{lang}", "Priority queues in C++ and Java", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng), expl)


# ------------------------------------------------------------------------------------------- Hashing Hard
@fam(T_HH, "Hard")
def hh_linear_probing(rng):
    m = rng.choice([7, 10, 11])
    keys = rng.sample(range(10, 100), rng.randint(5, 7))
    mode = rng.choice(["linear", "quadratic"])
    table = [-1] * m
    probes = 0
    for k in keys:
        i = 0
        while True:
            idx = (k % m + (i if mode == "linear" else i * i)) % m
            probes += 1
            if table[idx] == -1:
                table[idx] = k; break
            i += 1
            if i > m: break
    step = "i" if mode == "linear" else "i * i"
    code = f"m = {m}\ntable = [-1] * m\nprobes = 0\nfor key in {py_list(keys)}:\n    i = 0\n    while True:\n        idx = (key % m + {step}) % m\n        probes += 1\n        if table[idx] == -1:\n            table[idx] = key\n            break\n        i += 1\nprint(table, probes)\n"
    if -1 not in table and len(keys) > m:
        return None
    other = [-1] * m
    for k in keys:
        i = 0
        while i <= m:
            idx = (k % m + (i * i if mode == "linear" else i)) % m
            if other[idx] == -1: other[idx] = k; break
            i += 1
    v = f"{py_list(table)} {probes}"
    wrong = [f"{py_list(other)} {probes}" if other != table else f"{py_list(table)} {probes + 1}", f"{py_list(table)} {len(keys)}" if probes != len(keys) else f"{py_list(table)} {probes + 2}", f"{py_list(table[1:] + table[:1])} {probes}", f"{py_list(table)} {probes - 1}"]
    return Candidate(T_HH, "Hard", f"hh_probing_{mode}", "Open addressing", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Each key starts at key mod {m}; on a collision the {mode} probe sequence tries the next slot (offset {step}). The final table is {table} and {probes} slots were examined in total.")


@fam(T_HH, "Hard")
def hh_subarray_sum_k(rng):
    xs = [rng.randint(-3, 6) for _ in range(rng.randint(7, 10))]
    k = rng.randint(2, 8)
    cnt = sum(1 for i in range(len(xs)) for j in range(i + 1, len(xs) + 1) if sum(xs[i:j]) == k)
    lang = rng.choice(["python", "java"])
    if lang == "python":
        code = f"a, k = {py_list(xs)}, {k}\nseen = {{0: 1}}\nprefix = count = 0\nfor x in a:\n    prefix += x\n    count += seen.get(prefix - k, 0)\n    seen[prefix] = seen.get(prefix, 0) + 1\nprint(count)\n"
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n        int k = {k}, prefix = 0, count = 0;\n        Map<Integer, Integer> seen = new HashMap<>();\n        seen.put(0, 1);\n        for (int x : a) {{\n            prefix += x;\n            count += seen.getOrDefault(prefix - k, 0);\n            seen.merge(prefix, 1, Integer::sum);\n        }}\n        System.out.println(count);", imports="import java.util.HashMap;\nimport java.util.Map;")
    # without the {0:1} seed
    seen, p, c2 = {}, 0, 0
    for x in xs:
        p += x; c2 += seen.get(p - k, 0); seen[p] = seen.get(p, 0) + 1
    return Candidate(T_HH, "Hard", "hh_subarray_sum", "Prefix sums with hashing", lang, "What does this program print?", code, str(cnt),
                     distinct_distractors(str(cnt), [str(c2)] + numeric_neighbours(cnt, rng, (1, 2, 3)), rng),
                     f"A subarray ending here sums to {k} exactly when an earlier prefix equals prefix − {k}; the map counts how often each prefix occurred (seeded with 0 for subarrays starting at index 0). There are {cnt} such subarrays.")


@fam(T_HH, "Hard")
def hh_topk_frequent(rng):
    pool = rng.sample(range(1, 10), rng.randint(4, 6))
    xs = [rng.choice(pool) for _ in range(rng.randint(10, 14))]
    k = rng.randint(2, 3)
    cnt = Counter(xs)
    res = heapq.nlargest(k, cnt, key=lambda x: (cnt[x], -x))
    code = f"import heapq\nfrom collections import Counter\n\na = {py_list(xs)}\ncount = Counter(a)\n# most frequent first; ties broken by the smaller value\nprint(heapq.nlargest({k}, count, key=lambda x: (count[x], -x)))\n"
    alt = heapq.nlargest(k, cnt, key=lambda x: (cnt[x], x))
    v = py_list(res)
    wrong = [py_list(alt) if alt != res else py_list(res[::-1]), py_list(sorted(cnt)[-k:]), py_list([x for x, _ in cnt.most_common()][:k][::-1]) if [x for x, _ in cnt.most_common()][:k][::-1] != res else py_list(sorted(set(xs))[:k]), py_list(xs[:k])]
    return Candidate(T_HH, "Hard", "hh_topk", "Top-k frequent elements", "python", "What does this Python code print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Counts are {dict(sorted(cnt.items()))}. nlargest orders by (count, −value), so higher counts come first and among equal counts the smaller value wins: {v}.")


@fam(T_HH, "Hard")
def hh_longest_consecutive(rng):
    xs = rng.sample(range(1, 30), rng.randint(7, 11))
    s = set(xs)
    best, start = 0, None
    for x in sorted(s):
        if x - 1 not in s:
            y = x
            while y + 1 in s: y += 1
            if y - x + 1 > best: best, start = y - x + 1, x
    lang = rng.choice(["python", "java"])
    if lang == "python":
        code = f"a = {py_list(xs)}\ns = set(a)\nbest = 0\nfor x in s:\n    if x - 1 not in s:          # x starts a run\n        y = x\n        while y + 1 in s:\n            y += 1\n        best = max(best, y - x + 1)\nprint(best)\n"
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n        Set<Integer> s = new HashSet<>();\n        for (int x : a) s.add(x);\n        int best = 0;\n        for (int x : s)\n            if (!s.contains(x - 1)) {{\n                int y = x;\n                while (s.contains(y + 1)) y++;\n                best = Math.max(best, y - x + 1);\n            }}\n        System.out.println(best);", imports="import java.util.HashSet;\nimport java.util.Set;")
    runs = sum(1 for x in s if x - 1 not in s)
    return Candidate(T_HH, "Hard", "hh_consecutive", "Longest consecutive sequence", lang, "What does this program print?", code, str(best),
                     distinct_distractors(str(best), [str(runs)] + numeric_neighbours(best, rng, (1, 2)), rng),
                     f"Only numbers without a predecessor start a run, so each run is walked once (O(n) overall). The longest run starts at {start} and has length {best}.")


# ------------------------------------------------------------------------------------------- Complexity: counting
@fam(T_CX, "Easy")
def cx_count_simple(rng):
    n = rng.randint(10, 60)
    mode = rng.choice(["nested_tri", "halving", "step"])
    lang = rng.choice(["python", "c", "java"])
    if mode == "nested_tri":
        v = n * (n - 1) // 2
        py = f"n, count = {n}, 0\nfor i in range(n):\n    for j in range(i + 1, n):\n        count += 1\nprint(count)\n"
        c = f"int n = {n}, count = 0;\nfor (int i = 0; i < n; i++)\n    for (int j = i + 1; j < n; j++)\n        count++;"
        expl = f"The inner loop runs n − 1 − i times, so the total is n(n − 1)/2 = {v}."
        wrong = [n * n, n * (n + 1) // 2, n * (n - 1)]
    elif mode == "halving":
        k = n * rng.randint(3, 40)
        v = 0; x = k
        while x > 0: x //= 2; v += 1
        py = f"n, count = {k}, 0\nwhile n > 0:\n    n //= 2\n    count += 1\nprint(count)\n"
        c = f"int n = {k}, count = 0;\nwhile (n > 0) {{\n    n /= 2;\n    count++;\n}}"
        expl = f"Halving until 0 takes ⌊log₂ {k}⌋ + 1 = {v} iterations."
        wrong = [v - 1, v + 1, k // 2]
    else:
        s = rng.choice([2, 3, 5])
        v = len(range(0, n, s))
        py = f"n, count = {n}, 0\nfor i in range(0, n, {s}):\n    count += 1\nprint(count)\n"
        c = f"int n = {n}, count = 0;\nfor (int i = 0; i < n; i += {s})\n    count++;"
        expl = f"i takes the values 0, {s}, {2 * s}, … below {n}: ⌈{n}/{s}⌉ = {v} iterations."
        wrong = [n // s, n // s + 1 if n % s == 0 else n // s - 1, n]
    if lang == "python":
        code = py
    elif lang == "c":
        code = c_main(ind(c, 4) + "\n    printf(\"%d\\n\", count);")
    else:
        code = java_main(ind(c, 8) + "\n        System.out.println(count);")
    return Candidate(T_CX, "Easy", f"cx_count_{mode}", "Counting loop iterations", lang, "How many times does the loop body run? (The program prints the count.)", code, str(v),
                     distinct_distractors(str(v), [str(x) for x in wrong] + numeric_neighbours(v, rng, (1, 2)), rng), expl)


@fam(T_CX, "Medium")
def cx_count_medium(rng):
    mode = rng.choice(["log_nested", "harmonic", "cond", "geometric"])
    lang = rng.choice(["python", "c", "java", "cpp"])
    if mode == "log_nested":
        n = rng.randint(10, 40)
        cnt = 0
        for i in range(n):
            j = 1
            while j < n: cnt += 1; j *= 2
        v = cnt
        py = f"n, count = {n}, 0\nfor i in range(n):\n    j = 1\n    while j < n:\n        count += 1\n        j *= 2\nprint(count)\n"
        c = f"int n = {n}, count = 0;\nfor (int i = 0; i < n; i++)\n    for (int j = 1; j < n; j *= 2)\n        count++;"
        expl = f"The outer loop runs {n} times and the doubling inner loop ⌈log₂ {n}⌉ times, giving {v}."
    elif mode == "harmonic":
        n = rng.randint(10, 40)
        v = sum(len(range(i, n + 1, i)) for i in range(1, n + 1))
        py = f"n, count = {n}, 0\nfor i in range(1, n + 1):\n    for j in range(i, n + 1, i):\n        count += 1\nprint(count)\n"
        c = f"int n = {n}, count = 0;\nfor (int i = 1; i <= n; i++)\n    for (int j = i; j <= n; j += i)\n        count++;"
        expl = f"For each i the inner loop runs ⌊n/i⌋ times; the sum over i = 1…{n} is {v} (about n·ln n)."
    elif mode == "cond":
        n = rng.randint(10, 30)
        m = rng.choice([2, 3, 4])
        v = sum(1 for i in range(n) for j in range(n) if (i + j) % m == 0)
        py = f"n, count = {n}, 0\nfor i in range(n):\n    for j in range(n):\n        if (i + j) % {m} == 0:\n            count += 1\nprint(count)\n"
        c = f"int n = {n}, count = 0;\nfor (int i = 0; i < n; i++)\n    for (int j = 0; j < n; j++)\n        if ((i + j) % {m} == 0) count++;"
        expl = f"Exactly the pairs (i, j) with i + j divisible by {m} are counted: {v} of the {n * n} pairs."
    else:
        n = rng.randint(20, 200)
        v = 0; i = n
        while i > 0:
            v += i; i //= 2
        py = f"n, count = {n}, 0\ni = n\nwhile i > 0:\n    for j in range(i):\n        count += 1\n    i //= 2\nprint(count)\n"
        c = f"int n = {n}, count = 0;\nfor (int i = n; i > 0; i /= 2)\n    for (int j = 0; j < i; j++)\n        count++;"
        expl = f"The inner loop runs n + n/2 + n/4 + … times (integer halving): {v}, which is less than 2n — O(n) in total."
    if lang == "python":
        code = py
    elif lang == "c":
        code = c_main(ind(c, 4) + "\n    printf(\"%d\\n\", count);")
    elif lang == "cpp":
        code = cpp_main(ind(c, 4) + "\n    cout << count << endl;")
    else:
        code = java_main(ind(c, 8) + "\n        System.out.println(count);")
    return Candidate(T_CX, "Medium", f"cx_count_{mode}", "Counting loop iterations", lang, "What does this program print?", code, str(v),
                     distinct_distractors(str(v), numeric_neighbours(v, rng, (1, 2, 3, 5)), rng), expl)


@fam(T_CX, "Hard")
def cx_count_hard(rng):
    mode = rng.choice(["triple", "recursion", "sqrt", "while_two"])
    if mode == "triple":
        n = rng.randint(6, 14)
        v = sum(1 for i in range(n) for j in range(i) for k in range(j))
        code = f"n, count = {n}, 0\nfor i in range(n):\n    for j in range(i):\n        for k in range(j):\n            count += 1\nprint(count)\n"
        expl = f"The body runs once for every triple k < j < i < n, i.e. C(n, 3) = {v} times."
    elif mode == "recursion":
        n = rng.randint(5, 12)
        calls = 0
        def T(m):
            nonlocal calls
            calls += 1
            if m <= 1: return
            T(m // 2); T(m // 2)
        T(n)
        v = calls
        code = f"calls = 0\n\n\ndef t(n):\n    global calls\n    calls += 1\n    if n <= 1:\n        return\n    t(n // 2)\n    t(n // 2)\n\n\nt({n})\nprint(calls)\n"
        expl = f"Each call with n > 1 makes two calls on n // 2, forming a full binary recursion tree; for n = {n} it has {v} calls (Θ(n) overall)."
    elif mode == "sqrt":
        n = rng.randint(50, 400)
        v = 0; i = 1
        while i * i <= n: v += 1; i += 1
        code = f"n, count = {n}, 0\ni = 1\nwhile i * i <= n:\n    count += 1\n    i += 1\nprint(count)\n"
        expl = f"The loop runs while i² ≤ {n}, i.e. ⌊√{n}⌋ = {v} times."
    else:
        n = rng.randint(30, 300)
        v = 0; i, j = 0, n
        while i < j: i += 2; j -= 1; v += 1
        code = f"n, count = {n}, 0\ni, j = 0, n\nwhile i < j:\n    i += 2\n    j -= 1\n    count += 1\nprint(count)\n"
        expl = f"Each iteration closes the gap j − i by 3, so the loop runs ⌈{n}/3⌉ = {v} times."
    return Candidate(T_CX, "Hard", f"cx_count_{mode}", "Counting operations", "python", "What does this program print?", code, str(v),
                     distinct_distractors(str(v), numeric_neighbours(v, rng, (1, 2, 3)), rng), expl)


# ------------------------------------------------------------------------------------------- Complexity: Big-O (empirically verified)
BIGO = {
    "O(log n)": "log2((double)n)",
    "O(√n)": "sqrt((double)n)",
    "O(n)": "(double)n",
    "O(n log n)": "n * log2((double)n)",
    "O(n²)": "(double)n * n",
}
# (body in C syntax using n and count, correct class, difficulty)
BIGO_ALGOS = [
    ("for (int i = 1; i < n; i *= 2)\n    count++;", "O(log n)", "Easy"),
    ("for (int i = 0; i < n; i++)\n    count++;\nfor (int j = 0; j < n; j++)\n    count++;", "O(n)", "Easy"),
    ("for (int i = 0; i < n; i++)\n    for (int j = 0; j < n; j++)\n        count++;", "O(n²)", "Easy"),
    ("for (int i = n; i > 1; i /= 2)\n    count++;", "O(log n)", "Easy"),
    ("for (int i = 0; i < n; i++)\n    for (int j = 0; j < i; j++)\n        count++;", "O(n²)", "Medium"),
    ("for (int i = 0; i < n; i++)\n    for (int j = 1; j < n; j *= 2)\n        count++;", "O(n log n)", "Medium"),
    ("for (int i = 1; (long long) i * i <= n; i++)\n    count++;", "O(√n)", "Medium"),
    ("for (int i = 0; i < n; i++)\n    for (int j = 0; j < 100; j++)\n        count++;", "O(n)", "Medium"),
    ("int lo = 0, hi = n;\nwhile (lo < hi) {\n    int mid = lo + (hi - lo) / 2;\n    count++;\n    if (mid < n / 3) lo = mid + 1; else hi = mid;\n}", "O(log n)", "Medium"),
    ("for (int i = n; i > 0; i /= 2)\n    for (int j = 0; j < i; j++)\n        count++;", "O(n)", "Hard"),
    ("for (int i = 1; i <= n; i++)\n    for (int j = i; j <= n; j += i)\n        count++;", "O(n log n)", "Hard"),
    ("for (int i = 1; i < n; i *= 2)\n    for (int j = 0; j < i; j++)\n        count++;", "O(n)", "Hard"),
    ("for (int i = 0; i < n; i++)\n    for (int j = i; j > 0; j /= 2)\n        count++;", "O(n log n)", "Hard"),
    ("int i = 0, j = 0;\nwhile (i < n) {\n    while (j < n && j - i < 5) {\n        j++;\n        count++;\n    }\n    i++;\n    count++;\n}", "O(n)", "Hard"),
    ("for (int i = 0; i < n; i++)\n    for (int j = 0; (long long) j * j < n; j++)\n        count++;", "O(n√n)", "Hard"),
]
BIGO["O(n√n)"] = "n * sqrt((double)n)"


def bigo_checker(body: str, g: str) -> str:
    return ("#include <math.h>\n#include <stdio.h>\n\nlong long count_ops(int n) {\n    long long count = 0;\n" + ind(body, 4) + "\n    return count;\n}\n\n"
            f"int main(void) {{\n    double lo = 1e300, hi = 0;\n    for (int n = 256; n <= 8192; n *= 2) {{\n        double r = count_ops(n) / ({g});\n        if (r < lo) lo = r;\n        if (r > hi) hi = r;\n    }}\n    printf(\"%s\\n\", hi / lo < 1.3 ? \"PASS\" : \"FAIL\");\n    return 0;\n}}\n")


def make_bigo(difficulty):
    def gen(rng):
        algos = [a for a in BIGO_ALGOS if a[2] == difficulty]
        body, correct, _ = rng.choice(algos)
        lang = rng.choice(["c", "java", "cpp"])
        fn_name = rng.choice(["work", "process", "solve", "run"])
        if lang == "c":
            code = "#include <stdio.h>\n\nlong long " + fn_name + "(int n) {\n    long long count = 0;\n" + ind(body, 4) + "\n    return count;\n}\n\nint main(void) {\n    printf(\"%lld\\n\", " + fn_name + "(1000));\n    return 0;\n}\n"
        elif lang == "cpp":
            code = "#include <iostream>\nusing namespace std;\n\nlong long " + fn_name + "(int n) {\n    long long count = 0;\n" + ind(body.replace("(long long)", "(long long)"), 4) + "\n    return count;\n}\n\nint main() {\n    cout << " + fn_name + "(1000) << endl;\n    return 0;\n}\n"
        else:
            jb = body.replace("(long long)", "(long)")
            code = java_main(f"        System.out.println({fn_name}(1000));", f"    static long {fn_name}(int n) {{\n        long count = 0;\n" + ind(jb, 8) + "\n        return count;\n    }\n\n")
        pool = [k for k in BIGO if k != correct]
        rng.shuffle(pool)
        # prefer the most confusable classes first
        near = {"O(n)": ["O(n log n)", "O(log n)", "O(n²)"], "O(n log n)": ["O(n)", "O(n²)", "O(log n)"], "O(n²)": ["O(n log n)", "O(n√n)", "O(n)"],
                "O(log n)": ["O(√n)", "O(n)", "O(n log n)"], "O(√n)": ["O(log n)", "O(n)", "O(n log n)"], "O(n√n)": ["O(n²)", "O(n log n)", "O(n)"]}[correct]
        dis = near[:3]
        opts = [correct] + dis
        checkers = [("c", bigo_checker(body, BIGO[o])) for o in opts]
        return Candidate(T_CX, difficulty, f"cx_bigo_{difficulty.lower()}", "Time complexity (Big-O)", lang,
                         f"What is the time complexity of {fn_name}(n) in terms of n? (count tracks the number of basic operations.)", code, correct, dis,
                         f"The operation count grows as {correct}. This was checked empirically by running the function for n = 256 … 8192 and confirming that count / f(n) stays constant only for f(n) = {correct[2:-1]}.",
                         option_programs=checkers, meta={"method": "empirical_growth"})
    gen.__name__ = f"cx_bigo_{difficulty.lower()}"
    return gen


for _d in ("Easy", "Medium", "Hard"):
    FAMILIES.append((T_CX, _d, make_bigo(_d)))


# ------------------------------------------------------------------------------------------- Debugging: which fix is correct
# Each bug: (difficulty, purpose, function template with {LINE}, correct line, wrong lines, python test body)
BUGS = [
    ("Easy", "return the largest element of a non-empty list (values may be negative)",
     "def largest(a):\n    {LINE}\n    for x in a:\n        if x > best:\n            best = x\n    return best",
     "best = a[0]", ["best = 0", "best = -1", "best = len(a)"],
     "import random\nfor _ in range(300):\n    a = [random.randint(-50, 50) for _ in range(random.randint(1, 8))]\n    assert largest(a) == max(a)\nassert largest([-5, -9]) == -5"),
    ("Easy", "return n! for n ≥ 0",
     "def factorial(n):\n    {LINE}\n    for i in range(2, n + 1):\n        result *= i\n    return result",
     "result = 1", ["result = 0", "result = n", "result = 2"],
     "import math\nfor n in range(0, 12):\n    assert factorial(n) == math.factorial(n)"),
    ("Easy", "return the sum of the digits of a non-negative integer n",
     "def digit_sum(n):\n    s = 0\n    while n > 0:\n        s += n % 10\n        {LINE}\n    return s",
     "n //= 10", ["n /= 10", "n -= 10", "n %= 10"],
     "for n in [0, 5, 10, 99, 12345, 908070, 7777777]:\n    assert digit_sum(n) == sum(map(int, str(n)))"),
    ("Easy", "count the vowels in a string, ignoring case",
     "def vowels(s):\n    count = 0\n    for ch in s:\n        {LINE}\n            count += 1\n    return count",
     "if ch.lower() in \"aeiou\":", ["if ch in \"aeiou\":", "if ch.upper() in \"aeiou\":", "if ch in \"AEIOU\":"],
     "for s in [\"Hello\", \"AEIOU\", \"xyz\", \"Programming In C\", \"\"]:\n    assert vowels(s) == sum(c in \"aeiouAEIOU\" for c in s)"),
    ("Medium", "check whether a string is a palindrome",
     "def is_pal(s):\n    n = len(s)\n    for i in range(n // 2):\n        {LINE}\n            return False\n    return True",
     "if s[i] != s[n - 1 - i]:", ["if s[i] != s[n - i]:", "if s[i] == s[n - 1 - i]:", "if s[i] != s[-i]:"],
     "for s in [\"\", \"a\", \"aa\", \"ab\", \"abba\", \"abca\", \"racecar\", \"rotator\", \"python\"]:\n    assert is_pal(s) == (s == s[::-1])"),
    ("Medium", "return the n-th Fibonacci number (fib(0) = 0, fib(1) = 1)",
     "def fib(n):\n    a, b = 0, 1\n    for _ in range(n):\n        {LINE}\n    return a",
     "a, b = b, a + b", ["a = b; b = a + b", "b = a + b; a = b", "a, b = a + b, b"],
     "f = [0, 1]\nfor i in range(30):\n    f.append(f[-1] + f[-2])\nfor n in range(25):\n    assert fib(n) == f[n]"),
    ("Medium", "return True if n is prime",
     "def is_prime(n):\n    if n < 2:\n        return False\n    {LINE}\n        if n % d == 0:\n            return False\n    return True",
     "for d in range(2, int(n ** 0.5) + 1):", ["for d in range(2, int(n ** 0.5)):", "for d in range(1, int(n ** 0.5) + 1):", "for d in range(3, int(n ** 0.5) + 1):"],
     "def ref(n):\n    return n > 1 and all(n % d for d in range(2, n))\nfor n in range(0, 200):\n    assert is_prime(n) == ref(n)"),
    ("Medium", "return the average of a list of integers as a float",
     "def average(a):\n    {LINE}",
     "return sum(a) / len(a)", ["return sum(a) // len(a)", "return sum(a) / (len(a) - 1)", "return int(sum(a) / len(a))"],
     "assert average([1, 2]) == 1.5\nassert average([3, 3, 4]) == 10 / 3\nassert average([5]) == 5"),
    ("Medium", "sort the list in place using insertion sort",
     "def insertion_sort(a):\n    for i in range(1, len(a)):\n        key, j = a[i], i - 1\n        {LINE}\n            a[j + 1] = a[j]\n            j -= 1\n        a[j + 1] = key",
     "while j >= 0 and a[j] > key:", ["while j > 0 and a[j] > key:", "while j >= 0 and a[j] < key:", "while j >= 0 and a[j] >= key and j > 0:"],
     "import random\nfor _ in range(300):\n    a = [random.randint(0, 20) for _ in range(random.randint(0, 9))]\n    b = a[:]\n    insertion_sort(b)\n    assert b == sorted(a)"),
    ("Medium", "return the second largest distinct value (the list has at least two distinct values)",
     "def second_largest(a):\n    first = second = float('-inf')\n    for x in a:\n        if x > first:\n            {LINE}\n        elif first > x > second:\n            second = x\n    return second",
     "first, second = x, first", ["second, first = x, first", "first = x", "second = first; first = second"],
     "import random\nfor _ in range(300):\n    a = [random.randint(-9, 9) for _ in range(random.randint(2, 8))]\n    if len(set(a)) < 2:\n        continue\n    assert second_largest(a) == sorted(set(a))[-2]"),
    ("Hard", "return the index of target in the sorted list a, or −1",
     "def search(a, target):\n    lo, hi = 0, len(a) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if a[mid] == target:\n            return mid\n        if a[mid] < target:\n            {LINE}\n        else:\n            hi = mid - 1\n    return -1",
     "lo = mid + 1", ["lo = mid", "hi = mid + 1", "lo = mid - 1"],
     "import random\nfor _ in range(300):\n    a = sorted(random.sample(range(100), random.randint(0, 12)))\n    t = random.randint(-1, 100)\n    r = search(a, t)\n    assert (r == -1 and t not in a) or (0 <= r < len(a) and a[r] == t)"),
    ("Hard", "return the maximum sum of a non-empty contiguous subarray (Kadane's algorithm)",
     "def max_subarray(a):\n    {LINE}\n    for x in a[1:]:\n        cur = max(x, cur + x)\n        best = max(best, cur)\n    return best",
     "best = cur = a[0]", ["best = cur = 0", "best, cur = a[0], 0", "best, cur = 0, a[0]"],
     "import random\nfor _ in range(300):\n    a = [random.randint(-9, 9) for _ in range(random.randint(1, 8))]\n    ref = max(sum(a[i:j]) for i in range(len(a)) for j in range(i + 1, len(a) + 1))\n    assert max_subarray(a) == ref\nassert max_subarray([-3, -1, -2]) == -1"),
    ("Hard", "merge two sorted lists into one sorted list",
     "def merge(x, y):\n    out, i, j = [], 0, 0\n    while i < len(x) and j < len(y):\n        if x[i] <= y[j]:\n            out.append(x[i])\n            i += 1\n        else:\n            out.append(y[j])\n            j += 1\n    {LINE}\n    return out",
     "out += x[i:] + y[j:]", ["out += x[i:]", "out += y[j:]", "out += x[i + 1:] + y[j + 1:]"],
     "import random\nfor _ in range(300):\n    x = sorted(random.sample(range(50), random.randint(0, 6)))\n    y = sorted(random.sample(range(50), random.randint(0, 6)))\n    assert merge(x, y) == sorted(x + y)"),
    ("Hard", "compute b**e for integers b and e ≥ 0 by fast exponentiation",
     "def power(b, e):\n    {LINE}\n        return 1\n    half = power(b, e // 2)\n    return half * half * (b if e % 2 else 1)",
     "if e == 0:", ["if e == 1:", "if e <= 1:", "if b == 0:"],
     "for b in range(-3, 6):\n    for e in range(0, 10):\n        assert power(b, e) == b ** e"),
    ("Hard", "remove all even numbers from the list in place",
     "def drop_evens(a):\n    {LINE}\n        if a[i] % 2 == 0:\n            del a[i]",
     "for i in range(len(a) - 1, -1, -1):", ["for i in range(len(a)):", "for i in range(len(a) - 1):", "for i in range(1, len(a)):"],
     "import random\nfor _ in range(300):\n    a = [random.randint(0, 9) for _ in range(random.randint(0, 9))]\n    b = a[:]\n    try:\n        drop_evens(b)\n    except IndexError:\n        raise AssertionError\n    assert b == [x for x in a if x % 2]"),
]


def make_fix(difficulty):
    def gen(rng):
        cands = [b for b in BUGS if b[0] == difficulty]
        _, purpose, tpl, good, bad, tests = rng.choice(cands)
        shown_bug = rng.choice(bad)
        buggy = tpl.replace("{LINE}", shown_bug + "   # <-- bug")
        dis = [b for b in bad]
        rng.shuffle(dis)
        opts = [good] + dis[:3]
        progs = []
        for o in opts:
            src = "import signal\nsignal.alarm(3)\n\n" + tpl.replace("{LINE}", o) + "\n\n\ntry:\n" + ind(tests, 4) + "\n    print(\"PASS\")\nexcept Exception:\n    print(\"FAIL\")\n"
            progs.append(("python", src))
        return Candidate(T_CX, difficulty, f"cx_fix_{difficulty.lower()}", "Debugging", "python",
                         f"The function below should {purpose}, but the marked line is wrong. Which replacement for that line makes the function correct?",
                         buggy, good, dis[:3],
                         f"Only `{good.splitlines()[0].strip()}` makes the function behave correctly; each option was run against the same test cases and every other replacement fails at least one of them.",
                         option_programs=progs, meta={"method": "fix_check"})
    gen.__name__ = f"cx_fix_{difficulty.lower()}"
    return gen


for _d in ("Easy", "Medium", "Hard"):
    FAMILIES.append((T_CX, _d, make_fix(_d)))


@fam(T_CX, "Easy")
def cx_buggy_output(rng):
    """Predict what an off-by-one program actually prints."""
    xs = [rng.randint(1, 20) for _ in range(rng.randint(5, 7))]
    mode = rng.choice(["skip_first", "skip_last", "le_bound"])
    lang = rng.choice(["c", "java", "python"])
    if mode == "skip_first":
        v = sum(xs[1:]); loop_c = "for (int i = 1; i < n; i++) s += a[i];"; loop_py = "for i in range(1, len(a)):\n    s += a[i]"
        expl = f"The loop starts at index 1, so a[0] = {xs[0]} is never added: {v} instead of {sum(xs)}."
    elif mode == "skip_last":
        v = sum(xs[:-1]); loop_c = "for (int i = 0; i < n - 1; i++) s += a[i];"; loop_py = "for i in range(len(a) - 1):\n    s += a[i]"
        expl = f"The condition i < n − 1 stops before the last element ({xs[-1]}), so the program prints {v}."
    else:
        k = rng.randint(1, len(xs) - 2)
        v = sum(xs[:k + 1]); loop_c = f"for (int i = 0; i <= {k}; i++) s += a[i];"; loop_py = f"for i in range({k} + 1):\n    s += a[i]"
        expl = f"i <= {k} includes index {k}, so {k + 1} elements are added: {v}."
    if lang == "python":
        code = f"a = {py_list(xs)}\ns = 0\n{loop_py}\nprint(s)\n"
    elif lang == "c":
        code = c_main(f"    int a[] = {c_array(xs)};\n    int n = {len(xs)}, s = 0;\n    {loop_c}\n    printf(\"%d\\n\", s);")
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n        int n = a.length, s = 0;\n        {loop_c}\n        System.out.println(s);")
    return Candidate(T_CX, "Easy", f"cx_offbyone_{mode}", "Off-by-one errors", lang, "This program was meant to add up array elements. What does it actually print?", code, str(v),
                     distinct_distractors(str(v), [str(sum(xs)), str(sum(xs[1:])), str(sum(xs[:-1]))] + numeric_neighbours(v, rng, (1, 2)), rng), expl)
