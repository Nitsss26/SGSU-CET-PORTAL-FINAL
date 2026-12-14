"""Trees & BST (90) and Graphs (90)."""
from __future__ import annotations

import heapq
import random
from collections import deque

from common import Candidate, distinct_distractors, java_main, numeric_neighbours, py_list, registry

FAMILIES, fam = registry()
T_TR = "Trees & Binary Search Trees"
T_GR = "Graphs"


def sp(xs):
    return " ".join(map(str, xs))


PY_BST = ("class Node:\n    def __init__(self, key):\n        self.key = key\n        self.left = self.right = None\n\n\n"
          "def insert(root, key):\n    if root is None:\n        return Node(key)\n    if key < root.key:\n        root.left = insert(root.left, key)\n    else:\n        root.right = insert(root.right, key)\n    return root\n\n\n")


class N:
    __slots__ = ("k", "l", "r")

    def __init__(self, k):
        self.k, self.l, self.r = k, None, None


def bst(keys):
    root = None
    def ins(t, k):
        if t is None: return N(k)
        if k < t.k: t.l = ins(t.l, k)
        else: t.r = ins(t.r, k)
        return t
    for k in keys:
        root = ins(root, k)
    return root


def pre(t): return [] if t is None else [t.k] + pre(t.l) + pre(t.r)
def ino(t): return [] if t is None else ino(t.l) + [t.k] + ino(t.r)
def post(t): return [] if t is None else post(t.l) + post(t.r) + [t.k]
def height(t): return 0 if t is None else 1 + max(height(t.l), height(t.r))
def leaves(t): return 0 if t is None else (1 if t.l is None and t.r is None else leaves(t.l) + leaves(t.r))
def level(t):
    out, q = [], deque([t])
    while q:
        x = q.popleft()
        if x:
            out.append(x.k); q.append(x.l); q.append(x.r)
    return out


def keys_for(rng, n=None):
    return rng.sample(range(1, 60), n or rng.randint(6, 9))


# ------------------------------------------------------------------------------------------- Trees Easy
@fam(T_TR, "Easy")
def tr_traversal(rng):
    ks = keys_for(rng)
    t = bst(ks)
    order = rng.choice(["preorder", "postorder", "inorder"])
    body = {"preorder": "    out.append(t.key)\n    walk(t.left, out)\n    walk(t.right, out)",
            "inorder": "    walk(t.left, out)\n    out.append(t.key)\n    walk(t.right, out)",
            "postorder": "    walk(t.left, out)\n    walk(t.right, out)\n    out.append(t.key)"}[order]
    code = PY_BST + f"def walk(t, out):\n    if t is None:\n        return\n{body}\n\n\nroot = None\nfor k in {py_list(ks)}:\n    root = insert(root, k)\nout = []\nwalk(root, out)\nprint(*out)\n"
    res = {"preorder": pre, "inorder": ino, "postorder": post}[order](t)
    v = sp(res)
    others = [sp(f(t)) for f in (pre, ino, post, level)]
    return Candidate(T_TR, "Easy", f"tr_traversal_{order}", "Tree traversals", "python", f"The keys are inserted into a BST in the given order. What does this program print?", code, v,
                     distinct_distractors(v, others + [sp(ks)], rng),
                     f"Building the BST from {ks} and visiting it in {order} gives {v}." + (" Inorder traversal of a BST always yields the keys in sorted order." if order == "inorder" else ""))


@fam(T_TR, "Easy")
def tr_height_leaves(rng):
    ks = keys_for(rng)
    t = bst(ks)
    mode = rng.choice(["height", "leaves", "size_sum"])
    if mode == "height":
        code = PY_BST + f"def height(t):\n    if t is None:\n        return 0\n    return 1 + max(height(t.left), height(t.right))\n\n\nroot = None\nfor k in {py_list(ks)}:\n    root = insert(root, k)\nprint(height(root))\n"
        v = height(t); expl = f"Height is counted in nodes on the longest root-to-leaf path. For the BST built from {ks} it is {v}."
    elif mode == "leaves":
        code = PY_BST + f"def leaves(t):\n    if t is None:\n        return 0\n    if t.left is None and t.right is None:\n        return 1\n    return leaves(t.left) + leaves(t.right)\n\n\nroot = None\nfor k in {py_list(ks)}:\n    root = insert(root, k)\nprint(leaves(root))\n"
        v = leaves(t); expl = f"A leaf has no children. The BST built from {ks} has {v} leaves."
    else:
        thr = sorted(ks)[len(ks) // 2]
        code = PY_BST + f"def count_ge(t, x):\n    if t is None:\n        return 0\n    return (t.key >= x) + count_ge(t.left, x) + count_ge(t.right, x)\n\n\nroot = None\nfor k in {py_list(ks)}:\n    root = insert(root, k)\nprint(count_ge(root, {thr}))\n"
        v = sum(1 for k in ks if k >= thr); expl = f"The recursion visits every node and counts keys ≥ {thr}: {v}."
    return Candidate(T_TR, "Easy", f"tr_{mode}", "Tree properties", "python", "What does this program print?", code, str(v),
                     distinct_distractors(str(v), numeric_neighbours(v, rng, (1, 2, 3)), rng), expl)


@fam(T_TR, "Easy")
def tr_bst_search_path(rng):
    ks = keys_for(rng)
    t = bst(ks)
    target = rng.choice(ks + [rng.randint(1, 60)])
    path, cur = [], t
    while cur:
        path.append(cur.k)
        if target == cur.k: break
        cur = cur.l if target < cur.k else cur.r
    code = PY_BST + f"root = None\nfor k in {py_list(ks)}:\n    root = insert(root, k)\n\npath, cur = [], root\nwhile cur:\n    path.append(cur.key)\n    if cur.key == {target}:\n        break\n    cur = cur.left if {target} < cur.key else cur.right\nprint(*path)\n"
    v = sp(path)
    wrong = [sp(path[:-1]) if len(path) > 1 else sp(path + [target]), sp(sorted(path)), sp(ks[:len(path)]), sp(path + [sorted(ks)[0]])]
    return Candidate(T_TR, "Easy", "tr_search_path", "BST search", "python", "What path of keys does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Starting at the root, the search goes left when {target} is smaller and right otherwise, {'stopping at the match' if target in ks else 'until it falls off the tree'}: {v}.")


# ------------------------------------------------------------------------------------------- Trees Medium
@fam(T_TR, "Medium")
def tr_level_order(rng):
    ks = keys_for(rng)
    t = bst(ks)
    mode = rng.choice(["levels", "zigzag", "right_view"])
    levels, q = [], deque([t])
    while q:
        lv = []
        for _ in range(len(q)):
            x = q.popleft(); lv.append(x.k)
            if x.l: q.append(x.l)
            if x.r: q.append(x.r)
        levels.append(lv)
    head = "from collections import deque\n\n\n" + PY_BST + f"root = None\nfor k in {py_list(ks)}:\n    root = insert(root, k)\n\nq, levels = deque([root]), []\nwhile q:\n    level = []\n    for _ in range(len(q)):\n        node = q.popleft()\n        level.append(node.key)\n        if node.left:\n            q.append(node.left)\n        if node.right:\n            q.append(node.right)\n    levels.append(level)\n"
    if mode == "levels":
        code = head + "print(len(levels), *levels[-1])\n"
        v = f"{len(levels)} " + sp(levels[-1]); expl = f"BFS processes one level per outer iteration; there are {len(levels)} levels and the deepest contains {levels[-1]}."
        wrong = [f"{len(levels) - 1} " + sp(levels[-1]), f"{len(levels)} " + sp(levels[-2]), f"{len(levels)} " + sp(levels[-1][::-1]) if len(levels[-1]) > 1 else f"{len(levels) + 1} " + sp(levels[-1]), f"{len(levels)} " + sp(level(t)[-len(levels[-1]) - 1:])]
    elif mode == "zigzag":
        code = head + "out = []\nfor i, level in enumerate(levels):\n    out += level if i % 2 == 0 else level[::-1]\nprint(*out)\n"
        res = [x for i, lv in enumerate(levels) for x in (lv if i % 2 == 0 else lv[::-1])]
        v = sp(res); expl = "Levels are listed left-to-right and right-to-left alternately (zigzag order)."
        res2 = [x for i, lv in enumerate(levels) for x in (lv[::-1] if i % 2 == 0 else lv)]
        wrong = [sp(level(t)), sp(res2), sp(pre(t)), sp(res[::-1])]
    else:
        code = head + "print(*[level[-1] for level in levels])\n"
        v = sp([lv[-1] for lv in levels]); expl = "The last node of each BFS level is the one visible from the right side."
        wrong = [sp([lv[0] for lv in levels]), sp([max(lv) for lv in levels]) if [max(lv) for lv in levels] != [lv[-1] for lv in levels] else sp(pre(t)[:len(levels)]), sp(sorted(ks)[-len(levels):]), sp([lv[-1] for lv in levels][::-1])]
    return Candidate(T_TR, "Medium", f"tr_bfs_{mode}", "Level-order traversal", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng), expl + f" Result: {v}.")


@fam(T_TR, "Medium")
def tr_lca_kth(rng):
    ks = keys_for(rng, rng.randint(7, 10))
    t = bst(ks)
    mode = rng.choice(["lca", "kth"])
    if mode == "lca":
        a, b = rng.sample(ks, 2)
        cur = t
        while True:
            if a < cur.k and b < cur.k: cur = cur.l
            elif a > cur.k and b > cur.k: cur = cur.r
            else: break
        v = cur.k
        code = PY_BST + f"def lca(t, a, b):\n    while t:\n        if a < t.key and b < t.key:\n            t = t.left\n        elif a > t.key and b > t.key:\n            t = t.right\n        else:\n            return t.key\n\n\nroot = None\nfor k in {py_list(ks)}:\n    root = insert(root, k)\nprint(lca(root, {a}, {b}))\n"
        expl = f"The lowest common ancestor in a BST is the first node (from the root) whose key lies between {min(a, b)} and {max(a, b)} inclusive: {v}."
        wrong = [ks[0], min(a, b), max(a, b)]
    else:
        k = rng.randint(2, len(ks) - 1)
        v = sorted(ks)[k - 1]
        code = PY_BST + f"count = 0\nanswer = None\n\n\ndef kth(t, k):\n    global count, answer\n    if t is None or answer is not None:\n        return\n    kth(t.left, k)\n    count += 1\n    if count == k:\n        answer = t.key\n    kth(t.right, k)\n\n\nroot = None\nfor x in {py_list(ks)}:\n    root = insert(root, x)\nkth(root, {k})\nprint(answer)\n"
        expl = f"Inorder traversal visits keys in ascending order, so the {k}-th visited key is the {k}-th smallest: {v}."
        wrong = [sorted(ks)[k], sorted(ks)[k - 2], sorted(ks)[-k], ks[k - 1]]
    return Candidate(T_TR, "Medium", f"tr_{mode}", "BST queries", "python", "What does this program print?", code, str(v),
                     distinct_distractors(str(v), [str(x) for x in wrong] + [str(x) for x in ks], rng), expl)


@fam(T_TR, "Medium")
def tr_heap_array(rng):
    # complete binary tree stored in array: children 2i+1, 2i+2
    xs = rng.sample(range(1, 50), rng.randint(7, 11))
    i = rng.randint(0, (len(xs) - 2) // 2)
    mode = rng.choice(["children", "parent_path"])
    if mode == "children":
        l, r = 2 * i + 1, 2 * i + 2
        v = f"{xs[l]} {xs[r] if r < len(xs) else -1}"
        code = f"tree = {py_list(xs)}   # complete binary tree stored level by level\ni = {i}\nleft, right = 2 * i + 1, 2 * i + 2\nprint(tree[left], tree[right] if right < len(tree) else -1)\n"
        wrong = [f"{xs[2 * i]} {xs[2 * i + 1]}", f"{xs[i + 1]} {xs[i + 2]}", f"{xs[r] if r < len(xs) else -1} {xs[l]}", f"{xs[l + 1] if l + 1 < len(xs) else -1} {xs[l + 2] if l + 2 < len(xs) else -1}"]
        expl = f"In 0-based array storage the children of index {i} are at 2i + 1 = {l} and 2i + 2 = {r}."
    else:
        j = rng.randint(len(xs) // 2, len(xs) - 1)
        path = []
        while j > 0:
            path.append(xs[j]); j = (j - 1) // 2
        path.append(xs[0])
        jj = path
        code = f"tree = {py_list(xs)}\nj = {len(xs) - 1 if False else None}\n"
        j0 = [k for k in range(len(xs)) if xs[k] == path[0]][0]
        code = f"tree = {py_list(xs)}   # complete binary tree stored level by level\nj, path = {j0}, []\nwhile j > 0:\n    path.append(tree[j])\n    j = (j - 1) // 2\npath.append(tree[0])\nprint(*path)\n"
        v = sp(path)
        alt, j = [], j0
        while j > 0:
            alt.append(xs[j]); j = j // 2
        alt.append(xs[0])
        wrong = [sp(alt), sp(path[::-1]), sp(path[:-1]), sp([xs[k] for k in range(j0, -1, -2)])]
        expl = f"The parent of index j is (j − 1) // 2, so climbing from index {j0} to the root visits {path}."
    return Candidate(T_TR, "Medium", f"tr_array_{mode}", "Array representation of trees", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng), expl)


@fam(T_TR, "Medium")
def tr_java_bst(rng):
    ks = keys_for(rng, rng.randint(6, 8))
    t = bst(ks)
    d = rng.choice(ks[1:])
    # delete with inorder successor
    def delete(t, k):
        if t is None: return None
        if k < t.k: t.l = delete(t.l, k)
        elif k > t.k: t.r = delete(t.r, k)
        else:
            if t.l is None: return t.r
            if t.r is None: return t.l
            s = t.r
            while s.l: s = s.l
            t.k = s.k
            t.r = delete(t.r, s.k)
        return t
    t2 = delete(bst(ks), d)
    extra = ("    static class Node {\n        int key;\n        Node left, right;\n        Node(int k) { key = k; }\n    }\n\n"
             "    static Node insert(Node t, int k) {\n        if (t == null) return new Node(k);\n        if (k < t.key) t.left = insert(t.left, k);\n        else t.right = insert(t.right, k);\n        return t;\n    }\n\n"
             "    static Node delete(Node t, int k) {\n        if (t == null) return null;\n        if (k < t.key) t.left = delete(t.left, k);\n        else if (k > t.key) t.right = delete(t.right, k);\n        else {\n            if (t.left == null) return t.right;\n            if (t.right == null) return t.left;\n            Node s = t.right;\n            while (s.left != null) s = s.left;\n            t.key = s.key;\n            t.right = delete(t.right, s.key);\n        }\n        return t;\n    }\n\n"
             "    static void pre(Node t, StringBuilder sb) {\n        if (t == null) return;\n        sb.append(t.key).append(' ');\n        pre(t.left, sb);\n        pre(t.right, sb);\n    }\n\n")
    code = java_main(f"        int[] keys = {{{', '.join(map(str, ks))}}};\n        Node root = null;\n        for (int k : keys) root = insert(root, k);\n        root = delete(root, {d});\n        StringBuilder sb = new StringBuilder();\n        pre(root, sb);\n        System.out.println(sb.toString().trim());", extra)
    v = sp(pre(t2))
    # predecessor-based deletion distractor
    def delete_pred(t, k):
        if t is None: return None
        if k < t.k: t.l = delete_pred(t.l, k)
        elif k > t.k: t.r = delete_pred(t.r, k)
        else:
            if t.l is None: return t.r
            if t.r is None: return t.l
            s = t.l
            while s.r: s = s.r
            t.k = s.k
            t.l = delete_pred(t.l, s.k)
        return t
    wrong = [sp(pre(delete_pred(bst(ks), d))), sp([k for k in pre(t) if k != d]) , sp(pre(bst([k for k in ks if k != d]))), sp(ino(t2)), sp(pre(t))]
    return Candidate(T_TR, "Medium", "tr_java_delete", "BST deletion", "java", "What does this Java program print (preorder after deleting a key)?", code, v, distinct_distractors(v, wrong, rng),
                     f"When the deleted node has two children, its key is replaced by the inorder successor (smallest key in its right subtree), which is then removed from that subtree. Preorder afterwards: {v}.")


# ------------------------------------------------------------------------------------------- Trees Hard
@fam(T_TR, "Hard")
def tr_build_from_traversals(rng):
    ks = keys_for(rng, rng.randint(6, 8))
    t = bst(ks)
    p, i = pre(t), ino(t)
    code = ("def build(pre, ino):\n    if not pre:\n        return None\n    root = pre[0]\n    k = ino.index(root)\n    return (root, build(pre[1:k + 1], ino[:k]), build(pre[k + 1:], ino[k + 1:]))\n\n\n"
            "def postorder(t, out):\n    if t:\n        postorder(t[1], out)\n        postorder(t[2], out)\n        out.append(t[0])\n\n\n"
            f"out = []\npostorder(build({py_list(p)}, {py_list(i)}), out)\nprint(*out)\n")
    v = sp(post(t))
    wrong = [sp(p[::-1]), sp(level(t)[::-1]), sp(i[::-1]), sp(post(t)[:-1][::-1] + [post(t)[-1]])]
    return Candidate(T_TR, "Hard", "tr_build_traversals", "Reconstructing a tree", "python", "Given the preorder and inorder sequences, the program rebuilds the tree. What does it print?", code, v, distinct_distractors(v, wrong, rng),
                     f"The first preorder key is the root; its position in the inorder sequence splits the left and right subtrees. Rebuilding recursively and printing postorder gives {v}.")


@fam(T_TR, "Hard")
def tr_diameter_balance(rng):
    ks = keys_for(rng, rng.randint(7, 10))
    t = bst(ks)
    mode = rng.choice(["diameter", "balanced", "path_sum"])
    if mode == "diameter":
        best = 0
        def h(x):
            nonlocal best
            if x is None: return 0
            a, b = h(x.l), h(x.r)
            best = max(best, a + b)
            return 1 + max(a, b)
        h(t)
        v = str(best)
        code = PY_BST + f"best = 0\n\n\ndef depth(t):\n    global best\n    if t is None:\n        return 0\n    l, r = depth(t.left), depth(t.right)\n    best = max(best, l + r)\n    return 1 + max(l, r)\n\n\nroot = None\nfor k in {py_list(ks)}:\n    root = insert(root, k)\ndepth(root)\nprint(best)\n"
        expl = f"For every node, left height + right height is the number of edges on the longest path through it. The maximum over all nodes (the diameter in edges) is {best}."
        wrong = numeric_neighbours(best, rng, (1, 2)) + [str(height(t))]
    elif mode == "balanced":
        def chk(x):
            if x is None: return 0
            a, b = chk(x.l), chk(x.r)
            if a < 0 or b < 0 or abs(a - b) > 1: return -1
            return 1 + max(a, b)
        r = chk(t)
        v = f"{r >= 0} {height(t)}"
        code = PY_BST + f"def check(t):\n    if t is None:\n        return 0\n    l, r = check(t.left), check(t.right)\n    if l < 0 or r < 0 or abs(l - r) > 1:\n        return -1\n    return 1 + max(l, r)\n\n\ndef height(t):\n    return 0 if t is None else 1 + max(height(t.left), height(t.right))\n\n\nroot = None\nfor k in {py_list(ks)}:\n    root = insert(root, k)\nprint(check(root) >= 0, height(root))\n"
        expl = f"A tree is height-balanced if at every node the subtree heights differ by at most 1. Here it {'is' if r >= 0 else 'is not'} balanced; its height is {height(t)}."
        wrong = [f"{r < 0} {height(t)}", f"{r >= 0} {height(t) - 1}", f"{r >= 0} {height(t) + 1}", f"{r < 0} {height(t) - 1}"]
    else:
        sums = []
        def go(x, s):
            if x is None: return
            s += x.k
            if x.l is None and x.r is None: sums.append(s)
            go(x.l, s); go(x.r, s)
        go(t, 0)
        v = f"{max(sums)} {len(sums)}"
        code = PY_BST + f"sums = []\n\n\ndef walk(t, s):\n    if t is None:\n        return\n    s += t.key\n    if t.left is None and t.right is None:\n        sums.append(s)\n    walk(t.left, s)\n    walk(t.right, s)\n\n\nroot = None\nfor k in {py_list(ks)}:\n    root = insert(root, k)\nwalk(root, 0)\nprint(max(sums), len(sums))\n"
        expl = f"Each root-to-leaf path sum is recorded at a leaf: {sums}. The largest is {max(sums)} and there are {len(sums)} leaves."
        wrong = [f"{min(sums)} {len(sums)}", f"{max(sums)} {len(sums) + 1}", f"{sum(ks)} {len(sums)}", f"{max(sums) - ks[0]} {len(sums)}"]
    return Candidate(T_TR, "Hard", f"tr_{mode}", "Recursive tree algorithms", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng), expl)


@fam(T_TR, "Hard")
def tr_validate_bst(rng):
    ks = keys_for(rng, 7)
    t = bst(ks)
    # corrupt: swap two keys sometimes
    nodes = []
    def coll(x):
        if x: nodes.append(x); coll(x.l); coll(x.r)
    coll(t)
    if rng.random() < 0.6:
        a, b = rng.sample(nodes, 2)
        a.k, b.k = b.k, a.k
    def naive(x):
        if x is None: return True
        if x.l and x.l.k >= x.k: return False
        if x.r and x.r.k < x.k: return False
        return naive(x.l) and naive(x.r)
    def strict(x, lo, hi):
        if x is None: return True
        if not (lo < x.k < hi): return False
        return strict(x.l, lo, x.k) and strict(x.r, x.k, hi)
    def ser(x):
        return "None" if x is None else f"T({x.k}, {ser(x.l)}, {ser(x.r)})"
    code = ("class T:\n    def __init__(self, key, left=None, right=None):\n        self.key, self.left, self.right = key, left, right\n\n\n"
            "def local_check(t):\n    if t is None:\n        return True\n    if t.left and t.left.key >= t.key:\n        return False\n    if t.right and t.right.key < t.key:\n        return False\n    return local_check(t.left) and local_check(t.right)\n\n\n"
            "def range_check(t, lo=float('-inf'), hi=float('inf')):\n    if t is None:\n        return True\n    if not lo < t.key < hi:\n        return False\n    return range_check(t.left, lo, t.key) and range_check(t.right, t.key, hi)\n\n\n"
            f"root = {ser(t)}\nprint(local_check(root), range_check(root))\n")
    a1, a2 = naive(t), strict(t, float("-inf"), float("inf"))
    v = f"{a1} {a2}"
    wrong = [f"{a2} {a1}" if a1 != a2 else f"{not a1} {a2}", f"{not a1} {not a2}", f"{a1} {not a2}", f"{not a1} {a2}"]
    return Candidate(T_TR, "Hard", "tr_validate", "Validating a BST", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     "local_check only compares each node with its direct children, so it can accept a tree in which a deeper key violates an ancestor's bound. range_check passes the allowed (low, high) interval down the tree and is the correct test." + f" Here the results are {a1} and {a2}.")


# ------------------------------------------------------------------------------------------- Graphs
def rand_graph(rng, n, m, directed=False, connected=True):
    nodes = list(range(n))
    edges = set()
    if connected:
        order = nodes[:]
        rng.shuffle(order)
        for i in range(1, n):
            a, b = order[rng.randrange(i)], order[i]
            edges.add((a, b) if directed or a < b else (b, a))
    while len(edges) < m:
        a, b = rng.sample(nodes, 2)
        e = (a, b) if directed or a < b else (b, a)
        if directed and (b, a) in edges:
            continue
        edges.add(e)
    return sorted(edges)


def adj_of(n, edges, directed=False):
    adj = {i: [] for i in range(n)}
    for a, b in edges:
        adj[a].append(b)
        if not directed:
            adj[b].append(a)
    for k in adj:
        adj[k].sort()
    return adj


def bfs(adj, s):
    seen, out, q = {s}, [], deque([s])
    while q:
        x = q.popleft(); out.append(x)
        for y in adj[x]:
            if y not in seen: seen.add(y); q.append(y)
    return out


def dfs(adj, s):
    seen, out = set(), []
    def go(x):
        seen.add(x); out.append(x)
        for y in adj[x]:
            if y not in seen: go(y)
    go(s)
    return out


def dfs_stack(adj, s):
    seen, out, st = set(), [], [s]
    while st:
        x = st.pop()
        if x in seen: continue
        seen.add(x); out.append(x)
        for y in reversed(adj[x]): st.append(y)
    return out


@fam(T_GR, "Easy")
def gr_degree(rng):
    n = rng.randint(5, 7)
    edges = rand_graph(rng, n, rng.randint(n, n + 3))
    adj = adj_of(n, edges)
    mode = rng.choice(["max_degree", "edges", "neighbours"])
    code = f"edges = {edges!r}\nn = {n}\nadj = [[] for _ in range(n)]\nfor a, b in edges:\n    adj[a].append(b)\n    adj[b].append(a)\n"
    if mode == "max_degree":
        deg = [len(adj[i]) for i in range(n)]
        v = f"{deg.index(max(deg))} {max(deg)}"
        code += "deg = [len(x) for x in adj]\nbest = max(range(n), key=lambda v: deg[v])\nprint(best, deg[best])\n"
        expl = f"Degrees are {deg}; max() returns the first vertex with the largest degree."
        wrong = [f"{deg.index(max(deg))} {max(deg) + 1}", f"{len(deg) - 1 - deg[::-1].index(max(deg))} {max(deg)}" if deg.count(max(deg)) > 1 else f"{deg.index(min(deg))} {min(deg)}", f"{deg.index(max(deg))} {2 * len(edges) // n}", f"{deg.index(min(deg))} {max(deg)}"]
    elif mode == "edges":
        v = f"{sum(len(adj[i]) for i in range(n))} {len(edges)}"
        code += "total = sum(len(x) for x in adj)\nprint(total, total // 2)\n"
        expl = "Each undirected edge appears in two adjacency lists, so the degree sum is twice the number of edges (handshake lemma)."
        wrong = [f"{len(edges)} {len(edges)}", f"{2 * len(edges)} {2 * len(edges)}", f"{len(edges)} {len(edges) // 2}", f"{2 * len(edges) + 2} {len(edges) + 1}"]
    else:
        u = rng.randrange(n)
        v = py_list(sorted(adj[u]))
        code += f"print(sorted(adj[{u}]))\n"
        expl = f"Vertex {u} is an endpoint of the edges {[e for e in edges if u in e]}."
        wrong = [py_list(sorted(set(adj[u]) | {u})), py_list(sorted(b for a, b in edges if a == u)), py_list(sorted(a for a, b in edges if b == u)), py_list(sorted(adj[(u + 1) % n]))]
    return Candidate(T_GR, "Easy", f"gr_{mode}", "Graph representation", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng), expl)


@fam(T_GR, "Easy")
def gr_bfs_order(rng):
    n = rng.randint(6, 8)
    edges = rand_graph(rng, n, rng.randint(n, n + 2))
    adj = adj_of(n, edges)
    s = rng.randrange(n)
    v = sp(bfs(adj, s))
    lang = rng.choice(["python", "java"])
    if lang == "python":
        code = f"from collections import deque\n\nadj = {dict(adj)!r}\nstart = {s}\nseen, order, q = {{start}}, [], deque([start])\nwhile q:\n    u = q.popleft()\n    order.append(u)\n    for w in adj[u]:\n        if w not in seen:\n            seen.add(w)\n            q.append(w)\nprint(*order)\n"
    else:
        lists = ";\n".join(f"        adj.get({i}).addAll(List.of({', '.join(map(str, adj[i]))}))" for i in range(n) if adj[i])
        code = java_main(f"        int n = {n};\n        List<List<Integer>> adj = new ArrayList<>();\n        for (int i = 0; i < n; i++) adj.add(new ArrayList<>());\n{lists};\n        boolean[] seen = new boolean[n];\n        ArrayDeque<Integer> q = new ArrayDeque<>();\n        StringBuilder sb = new StringBuilder();\n        q.add({s});\n        seen[{s}] = true;\n        while (!q.isEmpty()) {{\n            int u = q.poll();\n            sb.append(u).append(' ');\n            for (int w : adj.get(u))\n                if (!seen[w]) {{ seen[w] = true; q.add(w); }}\n        }}\n        System.out.println(sb.toString().trim());",
                         imports="import java.util.*;")
    wrong = [sp(dfs(adj, s)), sp(dfs_stack(adj, s)), sp([s] + sorted(set(range(n)) - {s})), sp(bfs({k: v_[::-1] for k, v_ in adj.items()}, s))]
    return Candidate(T_GR, "Easy", "gr_bfs", "Breadth-first search", lang, "Adjacency lists are sorted. In what order does BFS visit the vertices?", code, v, distinct_distractors(v, wrong, rng),
                     f"BFS from {s} visits all neighbours of a vertex before going deeper, using a FIFO queue: {v}.")


@fam(T_GR, "Easy")
def gr_dfs_order(rng):
    n = rng.randint(6, 8)
    edges = rand_graph(rng, n, rng.randint(n, n + 2))
    adj = adj_of(n, edges)
    s = rng.randrange(n)
    v = sp(dfs(adj, s))
    code = f"adj = {dict(adj)!r}\nseen, order = set(), []\n\n\ndef dfs(u):\n    seen.add(u)\n    order.append(u)\n    for w in adj[u]:\n        if w not in seen:\n            dfs(w)\n\n\ndfs({s})\nprint(*order)\n"
    wrong = [sp(bfs(adj, s)), sp(dfs({k: v_[::-1] for k, v_ in adj.items()}, s)), sp([s] + sorted(set(range(n)) - {s})), sp(dfs(adj, s)[:1] + dfs(adj, s)[1:][::-1])]
    return Candidate(T_GR, "Easy", "gr_dfs", "Depth-first search", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Recursive DFS from {s} goes as deep as possible along the smallest unvisited neighbour before backtracking: {v}.")


@fam(T_GR, "Medium")
def gr_components(rng):
    n = rng.randint(7, 9)
    parts = rng.randint(2, 4)
    labels = [i % parts for i in range(n)]
    rng.shuffle(labels)
    edges = []
    for p in range(parts):
        vs = [i for i in range(n) if labels[i] == p]
        rng.shuffle(vs)
        for i in range(1, len(vs)):
            a, b = vs[rng.randrange(i)], vs[i]
            edges.append((min(a, b), max(a, b)))
    edges = sorted(set(edges))
    mode = rng.choice(["count", "union_find"])
    sizes = sorted([labels.count(p) for p in range(parts)], reverse=True)
    if mode == "count":
        code = f"n, edges = {n}, {edges!r}\nadj = [[] for _ in range(n)]\nfor a, b in edges:\n    adj[a].append(b)\n    adj[b].append(a)\nseen, sizes = [False] * n, []\nfor s in range(n):\n    if not seen[s]:\n        seen[s], stack, size = True, [s], 0\n        while stack:\n            u = stack.pop()\n            size += 1\n            for w in adj[u]:\n                if not seen[w]:\n                    seen[w] = True\n                    stack.append(w)\n        sizes.append(size)\nprint(len(sizes), max(sizes))\n"
        v = f"{parts} {sizes[0]}"
        wrong = [f"{parts + 1} {sizes[0]}", f"{parts} {sizes[-1]}", f"{len(edges)} {sizes[0]}", f"{parts - 1} {sizes[0] + sizes[1]}"]
        expl = f"Each outer-loop start on an unvisited vertex discovers one connected component; component sizes are {sizes}."
    else:
        code = f"n, edges = {n}, {edges!r}\nparent = list(range(n))\n\n\ndef find(x):\n    while parent[x] != x:\n        parent[x] = parent[parent[x]]\n        x = parent[x]\n    return x\n\n\ncomponents = n\nfor a, b in edges:\n    ra, rb = find(a), find(b)\n    if ra != rb:\n        parent[ra] = rb\n        components -= 1\nprint(components)\n"
        v = str(parts)
        wrong = [str(parts + 1), str(parts - 1), str(n - len(edges) + 1), str(len(edges))]
        expl = f"Every union of two different roots merges two components. Starting from {n} singletons, {len(edges)} merges leave {parts} components (the edges form a forest)."
    return Candidate(T_GR, "Medium", f"gr_components_{mode}", "Connected components", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng), expl)


@fam(T_GR, "Medium")
def gr_bfs_distance(rng):
    n = rng.randint(6, 9)
    edges = rand_graph(rng, n, rng.randint(n, n + 3))
    adj = adj_of(n, edges)
    s = rng.randrange(n)
    dist = {s: 0}
    q = deque([s])
    while q:
        x = q.popleft()
        for y in adj[x]:
            if y not in dist: dist[y] = dist[x] + 1; q.append(y)
    d = [dist.get(i, -1) for i in range(n)]
    lang = rng.choice(["python", "cpp"])
    if lang == "python":
        code = f"from collections import deque\n\nn, edges = {n}, {edges!r}\nadj = [[] for _ in range(n)]\nfor a, b in edges:\n    adj[a].append(b)\n    adj[b].append(a)\ndist = [-1] * n\ndist[{s}] = 0\nq = deque([{s}])\nwhile q:\n    u = q.popleft()\n    for w in adj[u]:\n        if dist[w] == -1:\n            dist[w] = dist[u] + 1\n            q.append(w)\nprint(*dist)\n"
    else:
        ed = ", ".join(f"{{{a}, {b}}}" for a, b in edges)
        code = ("#include <iostream>\n#include <queue>\n#include <vector>\nusing namespace std;\n\nint main() {\n"
                f"    int n = {n};\n    vector<pair<int, int>> edges = {{{ed}}};\n    vector<vector<int>> adj(n);\n    for (auto &e : edges) {{\n        adj[e.first].push_back(e.second);\n        adj[e.second].push_back(e.first);\n    }}\n"
                f"    vector<int> dist(n, -1);\n    queue<int> q;\n    dist[{s}] = 0;\n    q.push({s});\n    while (!q.empty()) {{\n        int u = q.front(); q.pop();\n        for (int w : adj[u])\n            if (dist[w] == -1) {{ dist[w] = dist[u] + 1; q.push(w); }}\n    }}\n"
                "    for (int i = 0; i < n; i++) cout << dist[i] << (i + 1 < n ? \" \" : \"\\n\");\n    return 0;\n}\n")
    v = sp(d)
    dd = {s: 0}
    for i, x in enumerate(dfs(adj, s)): dd[x] = i
    wrong = [sp([dd.get(i, -1) for i in range(n)]), sp([x + 1 if x > 0 else x for x in d]), sp([min(x, 2) for x in d]) if max(d) > 2 else sp([x * 2 for x in d]), sp(d[::-1])]
    return Candidate(T_GR, "Medium", "gr_bfs_distance", "Shortest paths (unweighted)", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"BFS discovers vertices in order of their edge distance from {s}, so dist holds the shortest number of edges to each vertex: {v}.")


@fam(T_GR, "Medium")
def gr_topo(rng):
    n = rng.randint(5, 7)
    order = list(range(n)); rng.shuffle(order)
    pos = {v: i for i, v in enumerate(order)}
    edges = set()
    while len(edges) < rng.randint(n, n + 3):
        a, b = rng.sample(range(n), 2)
        if pos[a] > pos[b]: a, b = b, a
        edges.add((a, b))
    edges = sorted(edges)
    indeg = [0] * n
    adj = {i: [] for i in range(n)}
    for a, b in edges: adj[a].append(b); indeg[b] += 1
    h = [i for i in range(n) if indeg[i] == 0]
    heapq.heapify(h)
    res = []
    ind2 = indeg[:]
    while h:
        x = heapq.heappop(h); res.append(x)
        for y in adj[x]:
            ind2[y] -= 1
            if ind2[y] == 0: heapq.heappush(h, y)
    code = f"import heapq\n\nn, edges = {n}, {edges!r}\nadj = [[] for _ in range(n)]\nindeg = [0] * n\nfor a, b in edges:\n    adj[a].append(b)\n    indeg[b] += 1\nready = [v for v in range(n) if indeg[v] == 0]\nheapq.heapify(ready)\norder = []\nwhile ready:\n    u = heapq.heappop(ready)\n    order.append(u)\n    for w in adj[u]:\n        indeg[w] -= 1\n        if indeg[w] == 0:\n            heapq.heappush(ready, w)\nprint(*order)\n"
    v = sp(res)
    # FIFO Kahn
    ind3 = indeg[:]; q = deque(i for i in range(n) if ind3[i] == 0); fifo = []
    while q:
        x = q.popleft(); fifo.append(x)
        for y in adj[x]:
            ind3[y] -= 1
            if ind3[y] == 0: q.append(y)
    wrong = [sp(fifo) if fifo != res else sp(order), sp(res[::-1]), sp(sorted(range(n))), sp(order)]
    return Candidate(T_GR, "Medium", "gr_topo", "Topological sort (Kahn)", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Kahn's algorithm repeatedly removes a vertex with in-degree 0; using a min-heap always picks the smallest such vertex, giving the lexicographically smallest topological order: {v}.")


@fam(T_GR, "Medium")
def gr_grid_islands(rng):
    r, c = rng.randint(4, 5), rng.randint(4, 6)
    g = [[1 if rng.random() < 0.45 else 0 for _ in range(c)] for _ in range(r)]
    seen = [[False] * c for _ in range(r)]
    cnt, biggest = 0, 0
    for i in range(r):
        for j in range(c):
            if g[i][j] and not seen[i][j]:
                cnt += 1; size = 0; st = [(i, j)]; seen[i][j] = True
                while st:
                    x, y = st.pop(); size += 1
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        a, b = x + dx, y + dy
                        if 0 <= a < r and 0 <= b < c and g[a][b] and not seen[a][b]:
                            seen[a][b] = True; st.append((a, b))
                biggest = max(biggest, size)
    rows = ",\n        ".join(py_list(row) for row in g)
    code = f"grid = [{rows}]\nR, C = len(grid), len(grid[0])\nseen = set()\ncount = biggest = 0\nfor i in range(R):\n    for j in range(C):\n        if grid[i][j] and (i, j) not in seen:\n            count += 1\n            size, stack = 0, [(i, j)]\n            seen.add((i, j))\n            while stack:\n                x, y = stack.pop()\n                size += 1\n                for a, b in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):\n                    if 0 <= a < R and 0 <= b < C and grid[a][b] and (a, b) not in seen:\n                        seen.add((a, b))\n                        stack.append((a, b))\n            biggest = max(biggest, size)\nprint(count, biggest)\n"
    # 8-connectivity distractor
    seen8 = set(); c8 = 0
    for i in range(r):
        for j in range(c):
            if g[i][j] and (i, j) not in seen8:
                c8 += 1; st = [(i, j)]; seen8.add((i, j))
                while st:
                    x, y = st.pop()
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1):
                            a, b = x + dx, y + dy
                            if 0 <= a < r and 0 <= b < c and g[a][b] and (a, b) not in seen8:
                                seen8.add((a, b)); st.append((a, b))
    ones = sum(map(sum, g))
    v = f"{cnt} {biggest}"
    wrong = [f"{c8} {biggest}" if c8 != cnt else f"{cnt + 1} {biggest}", f"{cnt} {biggest + 1}", f"{cnt} {ones}", f"{cnt - 1 if cnt > 1 else cnt + 2} {biggest}"]
    return Candidate(T_GR, "Medium", "gr_islands", "Grid graphs (flood fill)", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Cells with 1 are connected only horizontally or vertically. Flood fill finds {cnt} islands; the largest has {biggest} cells.")


@fam(T_GR, "Hard")
def gr_dijkstra(rng):
    n = rng.randint(5, 7)
    edges = rand_graph(rng, n, rng.randint(n + 1, n + 4), directed=True, connected=False)
    # ensure reachability from 0 by chain
    chain = list(range(1, n)); rng.shuffle(chain)
    prev = 0
    es = {(a, b) for a, b in edges}
    for x in chain:
        if (x, prev) in es: es.discard((x, prev))
        es.add((prev, x)); prev = rng.choice([prev, x])
    w = {e: rng.randint(1, 15) for e in sorted(es)}
    adj = {i: [] for i in range(n)}
    for (a, b), c in w.items(): adj[a].append((b, c))
    dist = [float("inf")] * n; dist[0] = 0; pq = [(0, 0)]
    while pq:
        d, x = heapq.heappop(pq)
        if d > dist[x]: continue
        for y, c in adj[x]:
            if d + c < dist[y]: dist[y] = d + c; heapq.heappush(pq, (dist[y], y))
    t = rng.randrange(1, n)
    # fewest-edges path cost distractor
    bd = {0: (0, 0)}; q = deque([0])
    while q:
        x = q.popleft()
        for y, c in adj[x]:
            if y not in bd: bd[y] = (bd[x][0] + 1, bd[x][1] + c); q.append(y)
    elist = [(a, b, c) for (a, b), c in w.items()]
    lang = rng.choice(["python", "java"])
    if lang == "python":
        code = f"import heapq\n\nn = {n}\nedges = {elist!r}   # (from, to, weight), directed\nadj = [[] for _ in range(n)]\nfor a, b, c in edges:\n    adj[a].append((b, c))\ndist = [float('inf')] * n\ndist[0] = 0\npq = [(0, 0)]\nwhile pq:\n    d, u = heapq.heappop(pq)\n    if d > dist[u]:\n        continue\n    for v, c in adj[u]:\n        if d + c < dist[v]:\n            dist[v] = d + c\n            heapq.heappush(pq, (dist[v], v))\nprint(dist[{t}], max(dist))\n"
    else:
        es_j = ", ".join(f"{{{a}, {b}, {c}}}" for a, b, c in elist)
        code = java_main(f"        int n = {n};\n        int[][] edges = {{{es_j}}};\n        List<List<int[]>> adj = new ArrayList<>();\n        for (int i = 0; i < n; i++) adj.add(new ArrayList<>());\n        for (int[] e : edges) adj.get(e[0]).add(new int[] {{e[1], e[2]}});\n        int[] dist = new int[n];\n        Arrays.fill(dist, Integer.MAX_VALUE);\n        dist[0] = 0;\n        PriorityQueue<int[]> pq = new PriorityQueue<>((x, y) -> x[0] - y[0]);\n        pq.add(new int[] {{0, 0}});\n        while (!pq.isEmpty()) {{\n            int[] top = pq.poll();\n            int d = top[0], u = top[1];\n            if (d > dist[u]) continue;\n            for (int[] e : adj.get(u))\n                if (d + e[1] < dist[e[0]]) {{\n                    dist[e[0]] = d + e[1];\n                    pq.add(new int[] {{dist[e[0]], e[0]}});\n                }}\n        }}\n        System.out.println(dist[{t}] + \" \" + Arrays.stream(dist).max().getAsInt());", imports="import java.util.*;")
    v = f"{dist[t]} {max(dist)}"
    wrong = [f"{bd[t][1]} {max(x[1] for x in bd.values())}" if bd[t][1] != dist[t] else f"{dist[t] + 1} {max(dist)}", f"{dist[t]} {sum(c for c in w.values())}", f"{dist[t]} {max(dist) + 2}", f"{min(c for (a, b), c in w.items() if b == t)} {max(dist)}"]
    return Candidate(T_GR, "Hard", "gr_dijkstra", "Dijkstra's algorithm", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Dijkstra's algorithm always settles the closest unsettled vertex; stale queue entries are skipped. Shortest distances from 0 are {dist}, so dist[{t}] = {dist[t]} and the farthest vertex is {max(dist)} away.")


@fam(T_GR, "Hard")
def gr_mst(rng):
    n = rng.randint(5, 7)
    edges = rand_graph(rng, n, rng.randint(n + 1, n + 4))
    ws = rng.sample(range(1, 30), len(edges))
    el = sorted(((a, b, c) for (a, b), c in zip(edges, ws)), key=lambda e: e[2])
    parent = list(range(n))
    def find(x):
        while parent[x] != x: x = parent[x]
        return x
    total, used = 0, []
    for a, b, c in el:
        ra, rb = find(a), find(b)
        if ra != rb: parent[ra] = rb; total += c; used.append(c)
    shuffled = [(a, b, c) for (a, b), c in zip(edges, ws)]
    code = f"n = {n}\nedges = {shuffled!r}   # (u, v, weight)\nparent = list(range(n))\n\n\ndef find(x):\n    while parent[x] != x:\n        x = parent[x]\n    return x\n\n\ntotal, picked = 0, []\nfor u, v, w in sorted(edges, key=lambda e: e[2]):\n    ru, rv = find(u), find(v)\n    if ru != rv:\n        parent[ru] = rv\n        total += w\n        picked.append(w)\nprint(total, picked[-1])\n"
    v = f"{total} {used[-1]}"
    smallest = sorted(ws)[: n - 1]
    wrong = [f"{sum(smallest)} {smallest[-1]}" if sum(smallest) != total else f"{total + 1} {used[-1]}", f"{total} {max(ws)}", f"{sum(ws)} {used[-1]}", f"{total} {used[-2]}"]
    return Candidate(T_GR, "Hard", "gr_kruskal", "Minimum spanning tree (Kruskal)", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Edges are taken in increasing weight order and kept only if they join two different components. The {n - 1} chosen weights {used} sum to {total}; the last edge added has weight {used[-1]}.")


@fam(T_GR, "Hard")
def gr_cycle_bipartite(rng):
    n = rng.randint(6, 8)
    mode = rng.choice(["directed_cycle", "bipartite"])
    if mode == "directed_cycle":
        edges = rand_graph(rng, n, rng.randint(n, n + 2), directed=True, connected=False)
        adj = adj_of(n, edges, directed=True)
        color = [0] * n
        def has(u):
            color[u] = 1
            for w in adj[u]:
                if color[w] == 1 or (color[w] == 0 and has(w)): return True
            color[u] = 2
            return False
        res = any(color[u] == 0 and has(u) for u in range(n))
        undirected_cycle = len(edges) >= n  # simple graph with >= n edges has an undirected cycle
        code = f"n, edges = {n}, {edges!r}   # directed\nadj = [[] for _ in range(n)]\nfor a, b in edges:\n    adj[a].append(b)\ncolor = [0] * n   # 0 = new, 1 = on stack, 2 = done\n\n\ndef has_cycle(u):\n    color[u] = 1\n    for w in adj[u]:\n        if color[w] == 1 or (color[w] == 0 and has_cycle(w)):\n            return True\n    color[u] = 2\n    return False\n\n\nprint(any(color[u] == 0 and has_cycle(u) for u in range(n)), len(edges))\n"
        v = f"{res} {len(edges)}"
        wrong = [f"{not res} {len(edges)}", f"{res} {len(edges) + 1}", f"{not res} {len(edges) - 1}", f"{res} {n}" if n != len(edges) else f"{res} {n - 1}"]
        expl = "A directed cycle exists exactly when DFS meets a vertex that is still on the recursion stack (colour 1) — a back edge. Reaching an already finished vertex (colour 2) is not a cycle." + f" Result: {res}."
    else:
        if rng.random() < 0.5:
            side = [rng.randint(0, 1) for _ in range(n)]
            cand = [(a, b) for a in range(n) for b in range(a + 1, n) if side[a] != side[b]]
            edges = sorted(rng.sample(cand, min(len(cand), rng.randint(n - 1, n + 2))))
        else:
            edges = rand_graph(rng, n, rng.randint(n, n + 2))
        adj = adj_of(n, edges)
        col = [-1] * n; ok = True
        for s in range(n):
            if col[s] != -1: continue
            col[s] = 0; q = deque([s])
            while q:
                x = q.popleft()
                for y in adj[x]:
                    if col[y] == -1: col[y] = 1 - col[x]; q.append(y)
                    elif col[y] == col[x]: ok = False
        code = f"from collections import deque\n\nn, edges = {n}, {edges!r}\nadj = [[] for _ in range(n)]\nfor a, b in edges:\n    adj[a].append(b)\n    adj[b].append(a)\ncolor, ok = [-1] * n, True\nfor s in range(n):\n    if color[s] != -1:\n        continue\n    color[s] = 0\n    q = deque([s])\n    while q:\n        u = q.popleft()\n        for w in adj[u]:\n            if color[w] == -1:\n                color[w] = 1 - color[u]\n                q.append(w)\n            elif color[w] == color[u]:\n                ok = False\nprint(ok, color.count(0))\n"
        v = f"{ok} {col.count(0)}"
        wrong = [f"{not ok} {col.count(0)}", f"{ok} {col.count(1)}" if col.count(1) != col.count(0) else f"{ok} {col.count(0) + 1}", f"{not ok} {col.count(1)}", f"{ok} {n // 2 + 1}"]
        expl = f"Two-colouring with BFS fails exactly when an edge joins two vertices of the same colour (an odd cycle). The graph {'is' if ok else 'is not'} bipartite; {col.count(0)} vertices end with colour 0."
    if len({x.lower() for x in [v] + wrong}) < 4:
        return None
    return Candidate(T_GR, "Hard", f"gr_{mode}", "Cycle detection and bipartiteness", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng), expl)


@fam(T_GR, "Hard")
def gr_floyd(rng):
    n = 4
    INF = 999
    m = [[0 if i == j else INF for j in range(n)] for i in range(n)]
    for _ in range(rng.randint(5, 8)):
        a, b = rng.sample(range(n), 2)
        m[a][b] = rng.randint(1, 12)
    d = [row[:] for row in m]
    for k in range(n):
        for i in range(n):
            for j in range(n):
                if d[i][k] + d[k][j] < d[i][j]: d[i][j] = d[i][k] + d[k][j]
    i, j = rng.sample(range(n), 2)
    reach = sum(1 for a in range(n) for b in range(n) if a != b and d[a][b] < INF)
    rows = ",\n        ".join(py_list(r) for r in m)
    code = f"INF = {INF}\nd = [{rows}]   # directed edge weights\nn = len(d)\nfor k in range(n):\n    for i in range(n):\n        for j in range(n):\n            if d[i][k] + d[k][j] < d[i][j]:\n                d[i][j] = d[i][k] + d[k][j]\nreachable = sum(1 for a in range(n) for b in range(n) if a != b and d[a][b] < INF)\nprint(d[{i}][{j}], reachable)\n"
    v = f"{d[i][j]} {reach}"
    wrong = [f"{m[i][j]} {reach}" if m[i][j] != d[i][j] else f"{d[i][j] + 1} {reach}", f"{d[j][i]} {reach}" if d[j][i] != d[i][j] else f"{d[i][j]} {reach - 1}", f"{d[i][j]} {n * (n - 1)}" if reach != n * (n - 1) else f"{d[i][j]} {reach - 2}", f"{d[i][j]} {sum(1 for a in range(n) for b in range(n) if a != b and m[a][b] < INF)}"]
    return Candidate(T_GR, "Hard", "gr_floyd", "All-pairs shortest paths (Floyd–Warshall)", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"After allowing every vertex k as an intermediate, d[i][j] is the shortest path length from {i} to {j}: {d[i][j]}" + (" (999 means unreachable)" if d[i][j] >= INF else "") + f". {reach} ordered pairs are reachable.")
