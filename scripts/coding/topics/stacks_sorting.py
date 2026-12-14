"""Stacks & Queues (70) and Sorting & Searching (100)."""
from __future__ import annotations

import random
from collections import deque

from common import (Candidate, c_array, c_main, cpp_main, distinct_distractors, ind, java_main, numeric_neighbours, py_list,
                    registry)

FAMILIES, fam = registry()
T_SQ = "Stacks & Queues"
T_SS = "Sorting & Searching"


def sp(xs):
    return " ".join(map(str, xs))


# ------------------------------------------------------------------------------------------- Stacks & Queues
@fam(T_SQ, "Easy")
def sq_stack_ops(rng):
    ops, st, out = [], [], []
    for _ in range(rng.randint(6, 9)):
        if st and rng.random() < 0.4:
            ops.append(("pop",)); out.append(st.pop())
        else:
            x = rng.randint(1, 30); ops.append(("push", x)); st.append(x)
    lang = rng.choice(["python", "java", "cpp"])
    if lang == "python":
        lines = ["s = []", "out = []"] + [f"s.append({o[1]})" if o[0] == "push" else "out.append(s.pop())" for o in ops] + ["print(out, s[-1] if s else None)"]
        code = "\n".join(lines) + "\n"
        top = st[-1] if st else None
        v = f"{py_list(out)} {top}"
        wrong = [f"{py_list(out[::-1])} {top}", f"{py_list(out)} {st[0] if st else None}", f"{py_list(out)} {out[-1] if out else 0}", f"{py_list(sorted(out))} {top}"]
    else:
        if lang == "java":
            lines = ["        ArrayDeque<Integer> s = new ArrayDeque<>();", "        StringBuilder out = new StringBuilder();"] + [f"        s.push({o[1]});" if o[0] == "push" else "        out.append(s.pop()).append(' ');" for o in ops] + ["        System.out.println(out.toString().trim() + \" / \" + (s.isEmpty() ? \"empty\" : s.peek()));"]
            code = java_main("\n".join(lines), imports="import java.util.ArrayDeque;")
        else:
            lines = ["    stack<int> s;"] + [f"    s.push({o[1]});" if o[0] == "push" else "    cout << s.top() << ' '; s.pop();" for o in ops] + ["    cout << \"/ \" << (s.empty() ? -1 : s.top()) << endl;"]
            code = cpp_main("\n".join(lines), "#include <iostream>\n#include <stack>\nusing namespace std;")
        top = st[-1] if st else ("empty" if lang == "java" else -1)
        if lang == "java":
            v = f"{sp(out)} / {top}"
        else:
            v = (sp(out) + " " if out else "") + f"/ {top}"
        bot = st[0] if st else top
        mk = (lambda a, t: f"{sp(a)} / {t}") if lang == "java" else (lambda a, t: (sp(a) + " " if a else "") + f"/ {t}")
        wrong = [mk(out[::-1], top), mk(out, bot), mk(sorted(out), top), mk(out, out[-1] if out else 0)]
    return Candidate(T_SQ, "Easy", "sq_stack_ops", "Stack operations", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     "A stack is last-in, first-out: every pop removes the most recently pushed element still present." + f" Remaining stack (bottom→top): {st}.")


@fam(T_SQ, "Easy")
def sq_queue_ops(rng):
    ops, q, out = [], deque(), []
    for _ in range(rng.randint(6, 9)):
        if q and rng.random() < 0.4:
            ops.append(("deq",)); out.append(q.popleft())
        else:
            x = rng.randint(1, 30); ops.append(("enq", x)); q.append(x)
    lang = rng.choice(["python", "java"])
    if lang == "python":
        code = "from collections import deque\n\nq = deque()\nout = []\n" + "".join(f"q.append({o[1]})\n" if o[0] == "enq" else "out.append(q.popleft())\n" for o in ops) + "print(out, list(q))\n"
        v = f"{py_list(out)} {py_list(list(q))}"
        st = []
        for o in ops:
            if o[0] == "enq": st.append(o[1])
            else: st.pop()
        wrong = [f"{py_list([x for x in ops if False])} {py_list(list(q))}" if False else f"{py_list(out[::-1])} {py_list(list(q))}", f"{py_list(out)} {py_list(list(q)[::-1])}", f"{py_list(out)} {py_list(st)}" , f"{py_list(sorted(out))} {py_list(list(q))}"]
    else:
        code = java_main("        Queue<Integer> q = new LinkedList<>();\n        StringBuilder out = new StringBuilder();\n" + "".join(f"        q.offer({o[1]});\n" if o[0] == "enq" else "        out.append(q.poll()).append(' ');\n" for o in ops) + "        System.out.println(out.toString().trim() + \" / \" + q);", imports="import java.util.LinkedList;\nimport java.util.Queue;")
        v = f"{sp(out)} / [{', '.join(map(str, q))}]"
        wrong = [f"{sp(out[::-1])} / [{', '.join(map(str, q))}]", f"{sp(out)} / [{', '.join(map(str, list(q)[::-1]))}]", f"{sp(sorted(out))} / [{', '.join(map(str, q))}]", f"{sp(out)} / [{', '.join(map(str, list(q)[1:]))}]"]
    return Candidate(T_SQ, "Easy", "sq_queue_ops", "Queue operations", lang, "What is the output?", code, v, distinct_distractors(v, wrong, rng),
                     f"A queue is first-in, first-out: each removal takes the oldest element. Removed in order: {out}; remaining front→rear: {list(q)}.")


@fam(T_SQ, "Easy")
def sq_balanced(rng):
    pairs = {"(": ")", "[": "]", "{": "}"}
    def gen(d):
        if d == 0 or rng.random() < 0.3:
            return ""
        o = rng.choice("([{")
        return o + gen(d - 1) + pairs[o] + gen(d - 1)
    s = gen(4) or "()"
    if rng.random() < 0.5 and len(s) > 2:
        i = rng.randrange(len(s))
        s = s[:i] + rng.choice("()[]{}") + s[i + 1:]
    st, ok = [], True
    for ch in s:
        if ch in pairs:
            st.append(ch)
        elif not st or pairs[st.pop()] != ch:
            ok = False; break
    ok = ok and not st
    lang = rng.choice(["python", "cpp"])
    if lang == "python":
        code = f"s = \"{s}\"\npairs = {{')': '(', ']': '[', '}}': '{{'}}\nstack = []\nok = True\nfor ch in s:\n    if ch in \"([{{\":\n        stack.append(ch)\n    elif not stack or stack.pop() != pairs[ch]:\n        ok = False\n        break\nprint(ok and not stack)\n"
        v = str(ok)
    else:
        code = cpp_main(f"    string s = \"{s}\";\n    stack<char> st;\n    bool ok = true;\n    for (char ch : s) {{\n        if (ch == '(' || ch == '[' || ch == '{{') st.push(ch);\n        else {{\n            char want = ch == ')' ? '(' : ch == ']' ? '[' : '{{';\n            if (st.empty() || st.top() != want) {{ ok = false; break; }}\n            st.pop();\n        }}\n    }}\n    cout << (ok && st.empty() ? \"balanced\" : \"unbalanced\") << endl;", "#include <iostream>\n#include <stack>\n#include <string>\nusing namespace std;")
        v = "balanced" if ok else "unbalanced"
    opts = ["True", "False", "An IndexError is raised", "Nothing is printed"] if lang == "python" else ["balanced", "unbalanced", "compile error", "nothing is printed"]
    return Candidate(T_SQ, "Easy", "sq_balanced", "Balanced brackets", lang, f"For the string shown, what does the program print?", code, v, distinct_distractors(v, opts, rng),
                     f"Every closing bracket must match the most recent unmatched opening bracket, and the stack must be empty at the end. \"{s}\" is {'balanced' if ok else 'not balanced'}.")


@fam(T_SQ, "Medium")
def sq_postfix(rng):
    # build random expression tree, print postfix
    def gen(d):
        if d == 0 or rng.random() < 0.25:
            return str(rng.randint(1, 9))
        return (gen(d - 1), gen(d - 1), rng.choice("+-*"))
    def post(t):
        return [t] if isinstance(t, str) else post(t[0]) + post(t[1]) + [t[2]]
    def ev(t):
        if isinstance(t, str): return int(t)
        a, b = ev(t[0]), ev(t[1])
        return a + b if t[2] == "+" else a - b if t[2] == "-" else a * b
    t = gen(3)
    if isinstance(t, str):
        t = (t, str(rng.randint(1, 9)), "*")
    toks = post(t)
    v = ev(t)
    expr = " ".join(toks)
    lang = rng.choice(["python", "java"])
    if lang == "python":
        code = f"tokens = \"{expr}\".split()\nstack = []\nfor tok in tokens:\n    if tok in \"+-*\":\n        b = stack.pop()\n        a = stack.pop()\n        stack.append(a + b if tok == \"+\" else a - b if tok == \"-\" else a * b)\n    else:\n        stack.append(int(tok))\nprint(stack[-1])\n"
    else:
        code = java_main(f"        String[] tokens = \"{expr}\".split(\" \");\n        ArrayDeque<Integer> st = new ArrayDeque<>();\n        for (String tok : tokens) {{\n            if (tok.equals(\"+\") || tok.equals(\"-\") || tok.equals(\"*\")) {{\n                int b = st.pop(), a = st.pop();\n                st.push(tok.equals(\"+\") ? a + b : tok.equals(\"-\") ? a - b : a * b);\n            }} else st.push(Integer.parseInt(tok));\n        }}\n        System.out.println(st.peek());", imports="import java.util.ArrayDeque;")
    # swapped operand order distractor
    def ev_sw(t):
        if isinstance(t, str): return int(t)
        b, a = ev_sw(t[0]), ev_sw(t[1])
        return a + b if t[2] == "+" else a - b if t[2] == "-" else a * b
    return Candidate(T_SQ, "Medium", "sq_postfix", "Postfix evaluation", lang, "What does this program print?", code, str(v),
                     distinct_distractors(str(v), [str(ev_sw(t)), str(-v) if v else "1"] + numeric_neighbours(v, rng, (1, 2, 3, 6)), rng),
                     f"Operands are pushed; an operator pops b then a and pushes a op b. Evaluating \"{expr}\" leaves {v} on the stack.")


@fam(T_SQ, "Medium")
def sq_next_greater(rng):
    xs = [rng.randint(1, 20) for _ in range(rng.randint(6, 8))]
    res = [-1] * len(xs)
    st = []
    for i, x in enumerate(xs):
        while st and xs[st[-1]] < x:
            res[st.pop()] = x
        st.append(i)
    lang = rng.choice(["python", "cpp", "java"])
    if lang == "python":
        code = f"a = {py_list(xs)}\nres = [-1] * len(a)\nstack = []\nfor i, x in enumerate(a):\n    while stack and a[stack[-1]] < x:\n        res[stack.pop()] = x\n    stack.append(i)\nprint(*res)\n"
    elif lang == "cpp":
        code = cpp_main(f"    vector<int> a = {c_array(xs)};\n    vector<int> res(a.size(), -1);\n    stack<int> st;\n    for (int i = 0; i < (int)a.size(); i++) {{\n        while (!st.empty() && a[st.top()] < a[i]) {{ res[st.top()] = a[i]; st.pop(); }}\n        st.push(i);\n    }}\n    for (size_t i = 0; i < res.size(); i++) cout << res[i] << (i + 1 < res.size() ? \" \" : \"\\n\");", "#include <iostream>\n#include <stack>\n#include <vector>\nusing namespace std;")
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n        int[] res = new int[a.length];\n        Arrays.fill(res, -1);\n        ArrayDeque<Integer> st = new ArrayDeque<>();\n        for (int i = 0; i < a.length; i++) {{\n            while (!st.isEmpty() && a[st.peek()] < a[i]) res[st.pop()] = a[i];\n            st.push(i);\n        }}\n        StringBuilder sb = new StringBuilder();\n        for (int r : res) sb.append(r).append(' ');\n        System.out.println(sb.toString().trim());", imports="import java.util.ArrayDeque;\nimport java.util.Arrays;")
    v = sp(res)
    nxt = [xs[i + 1] if i + 1 < len(xs) else -1 for i in range(len(xs))]
    ge = [-1] * len(xs); st = []
    for i, x in enumerate(xs):
        while st and xs[st[-1]] <= x:
            ge[st.pop()] = x
        st.append(i)
    mx = [max(xs[i + 1:]) if i + 1 < len(xs) and max(xs[i + 1:]) > xs[i] else -1 for i in range(len(xs))]
    wrong = [sp(nxt), sp(ge), sp(mx), sp(res[:-1] + [xs[-1]])]
    return Candidate(T_SQ, "Medium", "sq_next_greater", "Monotonic stack", lang, "What is the output?", code, v, distinct_distractors(v, wrong, rng),
                     "The stack holds indices still waiting for a strictly greater element to their right; when one arrives, they are resolved. Indices never resolved keep −1. Result: " + v + ".")


@fam(T_SQ, "Medium")
def sq_two_stack_queue(rng):
    ops, model, out = [], deque(), []
    for _ in range(rng.randint(7, 10)):
        if model and rng.random() < 0.45:
            ops.append("d"); out.append(model.popleft())
        else:
            x = rng.randint(1, 40); ops.append(x); model.append(x)
    # count transfers
    inbox, outbox, moves = [], [], 0
    for o in ops:
        if o == "d":
            if not outbox:
                while inbox:
                    outbox.append(inbox.pop()); moves += 1
            outbox.pop()
        else:
            inbox.append(o)
    code = ("inbox, outbox = [], []\nmoves = 0\nout = []\n\n\ndef enqueue(x):\n    inbox.append(x)\n\n\ndef dequeue():\n    global moves\n    if not outbox:\n        while inbox:\n            outbox.append(inbox.pop())\n            moves += 1\n    return outbox.pop()\n\n\n"
            + "".join(f"enqueue({o})\n" if o != "d" else "out.append(dequeue())\n" for o in ops) + "print(out, moves)\n")
    v = f"{py_list(out)} {moves}"
    lifo = []; st = []
    for o in ops:
        if o == "d": lifo.append(st.pop())
        else: st.append(o)
    wrong = [f"{py_list(lifo)} {moves}", f"{py_list(out)} {sum(1 for o in ops if o != 'd')}", f"{py_list(out)} {moves + 1}", f"{py_list(out[::-1])} {moves}"]
    return Candidate(T_SQ, "Medium", "sq_two_stacks", "Queue using two stacks", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Elements are only moved from inbox to outbox when outbox is empty, which reverses them into FIFO order. Dequeued: {out}; total transfers: {moves}.")


@fam(T_SQ, "Hard")
def sq_circular_queue(rng):
    cap = rng.randint(3, 5)
    ops = []
    buf, front, size, out = [0] * cap, 0, 0, []
    for _ in range(rng.randint(8, 12)):
        if size and (size == cap or rng.random() < 0.4):
            ops.append("d"); out.append(buf[front]); front = (front + 1) % cap; size -= 1
        else:
            x = rng.randint(1, 50); ops.append(x); buf[(front + size) % cap] = x; size += 1
    lang = rng.choice(["c", "java"])
    body_ops = "".join(f"enqueue({o});\n" if o != "d" else "printf(\"%d \", dequeue());\n" for o in ops)
    if lang == "c":
        code = (f"#include <stdio.h>\n\n#define CAP {cap}\nint buf[CAP], front = 0, size = 0;\n\nvoid enqueue(int x) {{\n    buf[(front + size) % CAP] = x;\n    size++;\n}}\n\nint dequeue(void) {{\n    int x = buf[front];\n    front = (front + 1) % CAP;\n    size--;\n    return x;\n}}\n\n"
                f"int main(void) {{\n{ind(body_ops, 4)}\n    printf(\"| front=%d size=%d\\n\", front, size);\n    return 0;\n}}\n")
    else:
        extra = f"    static final int CAP = {cap};\n    static int[] buf = new int[CAP];\n    static int front = 0, size = 0;\n    static StringBuilder sb = new StringBuilder();\n\n    static void enqueue(int x) {{\n        buf[(front + size) % CAP] = x;\n        size++;\n    }}\n\n    static int dequeue() {{\n        int x = buf[front];\n        front = (front + 1) % CAP;\n        size--;\n        return x;\n    }}\n\n"
        code = java_main(ind(body_ops.replace("printf(\"%d \", dequeue());", "sb.append(dequeue()).append(' ');"), 8) + "\n        System.out.println(sb + \"| front=\" + front + \" size=\" + size);", extra)
    v = sp(out) + f" | front={front} size={size}"
    wrong = [sp(out) + f" | front={(front + 1) % cap} size={size}", sp(out) + f" | front={front} size={size + 1}", sp(out[::-1]) + f" | front={front} size={size}", sp(out) + f" | front={(front + size) % cap} size={size}"]
    return Candidate(T_SQ, "Hard", "sq_circular_queue", "Circular queue", lang, "What is the output? (Only the final line matters — dequeued values followed by the state.)", code, v, distinct_distractors(v, wrong, rng),
                     f"Indices wrap modulo {cap}. Elements leave in FIFO order ({out}); after all operations front = {front} and size = {size}.")


@fam(T_SQ, "Hard")
def sq_sliding_max(rng):
    xs = [rng.randint(1, 20) for _ in range(rng.randint(7, 9))]
    k = rng.randint(2, 4)
    res, dq = [], deque()
    for i, x in enumerate(xs):
        while dq and xs[dq[-1]] <= x: dq.pop()
        dq.append(i)
        if dq[0] <= i - k: dq.popleft()
        if i >= k - 1: res.append(xs[dq[0]])
    code = f"from collections import deque\n\na, k = {py_list(xs)}, {k}\ndq, res = deque(), []\nfor i, x in enumerate(a):\n    while dq and a[dq[-1]] <= x:\n        dq.pop()\n    dq.append(i)\n    if dq[0] <= i - k:\n        dq.popleft()\n    if i >= k - 1:\n        res.append(a[dq[0]])\nprint(*res)\n"
    v = sp(res)
    mins = [min(xs[i:i + k]) for i in range(len(xs) - k + 1)]
    k1 = [max(xs[i:i + k + 1]) for i in range(len(xs) - k)]
    wrong = [sp(mins), sp(k1), sp(res[1:] + [max(xs)]), sp([max(xs[:i + k]) for i in range(len(xs) - k + 1)])]
    return Candidate(T_SQ, "Hard", "sq_sliding_max", "Monotonic deque", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"The deque keeps indices of a decreasing run of values inside the current window; its front is the window maximum. Maxima of each window of size {k}: {v}.")


@fam(T_SQ, "Hard")
def sq_infix_to_postfix(rng):
    ops = "+-*/"
    prec = {"+": 1, "-": 1, "*": 2, "/": 2}
    letters = "abcdefgh"
    n = rng.randint(3, 5)
    toks = [letters[0]]
    for i in range(1, n):
        toks += [rng.choice(ops), letters[i]]
    if rng.random() < 0.5:
        i = rng.randrange(0, len(toks) - 2, 2)
        j = rng.randrange(i + 2, len(toks), 2)
        toks = toks[:i] + ["("] + toks[i:j + 1] + [")"] + toks[j + 1:]
    expr = "".join(toks)
    out, st = [], []
    for t in toks:
        if t.isalpha(): out.append(t)
        elif t == "(": st.append(t)
        elif t == ")":
            while st[-1] != "(": out.append(st.pop())
            st.pop()
        else:
            while st and st[-1] != "(" and prec[st[-1]] >= prec[t]: out.append(st.pop())
            st.append(t)
    while st: out.append(st.pop())
    v = "".join(out)
    code = (f"expr = \"{expr}\"\nprec = {{'+': 1, '-': 1, '*': 2, '/': 2}}\nout, st = [], []\nfor t in expr:\n    if t.isalpha():\n        out.append(t)\n    elif t == '(':\n        st.append(t)\n    elif t == ')':\n        while st[-1] != '(':\n            out.append(st.pop())\n        st.pop()\n"
            "    else:\n        while st and st[-1] != '(' and prec[st[-1]] >= prec[t]:\n            out.append(st.pop())\n        st.append(t)\nwhile st:\n    out.append(st.pop())\nprint(\"\".join(out))\n")
    # right-assoc variant distractor (> instead of >=)
    out2, st = [], []
    for t in toks:
        if t.isalpha(): out2.append(t)
        elif t == "(": st.append(t)
        elif t == ")":
            while st[-1] != "(": out2.append(st.pop())
            st.pop()
        else:
            while st and st[-1] != "(" and prec[st[-1]] > prec[t]: out2.append(st.pop())
            st.append(t)
    while st: out2.append(st.pop())
    letters_only = "".join(t for t in toks if t.isalpha())
    opers = [t for t in toks if t in ops]
    wrong = ["".join(out2), letters_only + "".join(opers), letters_only + "".join(opers[::-1]), v[:-2] + v[-1] + v[-2] if v[-1] != v[-2] else v[::-1]]
    return Candidate(T_SQ, "Hard", "sq_infix_postfix", "Infix to postfix (shunting-yard)", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Operators wait on the stack until an operator of lower or equal precedence (or a closing parenthesis) arrives, giving left-to-right associativity. \"{expr}\" becomes {v}.")


# ------------------------------------------------------------------------------------------- Sorting & Searching
def arr(rng, n=None, lo=1, hi=50):
    return rng.sample(range(lo, hi), n or rng.randint(6, 8))


@fam(T_SS, "Easy")
def ss_linear_search(rng):
    xs = [rng.randint(1, 15) for _ in range(rng.randint(6, 9))]
    t = rng.choice(xs + [rng.randint(16, 20)])
    idx = xs.index(t) if t in xs else -1
    comps = idx + 1 if idx >= 0 else len(xs)
    lang = rng.choice(["python", "c", "java", "cpp"])
    body = f"int pos = -1, comps = 0;\nfor (int i = 0; i < n; i++) {{\n    comps++;\n    if (a[i] == {t}) {{ pos = i; break; }}\n}}"
    if lang == "python":
        code = f"a = {py_list(xs)}\npos, comps = -1, 0\nfor i in range(len(a)):\n    comps += 1\n    if a[i] == {t}:\n        pos = i\n        break\nprint(pos, comps)\n"
    elif lang == "c":
        code = c_main(f"    int a[] = {c_array(xs)};\n    int n = {len(xs)};\n" + ind(body, 4) + "\n    printf(\"%d %d\\n\", pos, comps);")
    elif lang == "cpp":
        code = cpp_main(f"    int a[] = {c_array(xs)};\n    int n = {len(xs)};\n" + ind(body, 4) + "\n    cout << pos << \" \" << comps << endl;")
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n        int n = a.length;\n" + ind(body, 8) + "\n        System.out.println(pos + \" \" + comps);")
    v = f"{idx} {comps}"
    last = len(xs) - 1 - xs[::-1].index(t) if t in xs else -1
    wrong = [f"{idx} {comps - 1 if comps > 1 else comps + 1}", f"{idx + 1} {comps}", f"{last} {last + 1}" if last != idx else f"{idx} {len(xs)}", f"{idx} {len(xs)}" if comps != len(xs) else f"{-1} {len(xs) - 1}"]
    return Candidate(T_SS, "Easy", "ss_linear_search", "Linear search", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"The scan stops at the first match. {t} {'is first found at index ' + str(idx) if idx >= 0 else 'is not present'} after {comps} comparison(s).")


@fam(T_SS, "Easy")
def ss_bubble_pass(rng):
    xs = arr(rng)
    k = rng.randint(1, 3)
    ys = xs[:]
    swaps = 0
    for p in range(k):
        for j in range(len(ys) - 1 - p):
            if ys[j] > ys[j + 1]:
                ys[j], ys[j + 1] = ys[j + 1], ys[j]; swaps += 1
    lang = rng.choice(["python", "c", "java"])
    n = len(xs)
    if lang == "python":
        code = f"a = {py_list(xs)}\nfor p in range({k}):\n    for j in range(len(a) - 1 - p):\n        if a[j] > a[j + 1]:\n            a[j], a[j + 1] = a[j + 1], a[j]\nprint(*a)\n"
    elif lang == "c":
        code = c_main(f"    int a[] = {c_array(xs)};\n    int n = {n};\n    for (int p = 0; p < {k}; p++)\n        for (int j = 0; j < n - 1 - p; j++)\n            if (a[j] > a[j + 1]) {{ int t = a[j]; a[j] = a[j + 1]; a[j + 1] = t; }}\n    for (int i = 0; i < n; i++) printf(\"%d \", a[i]);\n    printf(\"\\n\");")
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n        int n = a.length;\n        for (int p = 0; p < {k}; p++)\n            for (int j = 0; j < n - 1 - p; j++)\n                if (a[j] > a[j + 1]) {{ int t = a[j]; a[j] = a[j + 1]; a[j + 1] = t; }}\n        StringBuilder sb = new StringBuilder();\n        for (int x : a) sb.append(x).append(' ');\n        System.out.println(sb.toString().trim());")
    v = sp(ys)
    def bub(z, kk):
        z = z[:]
        for p in range(kk):
            for j in range(len(z) - 1 - p):
                if z[j] > z[j + 1]: z[j], z[j + 1] = z[j + 1], z[j]
        return z
    sel = xs[:]
    for i in range(k):
        m = min(range(i, len(sel)), key=lambda q: sel[q]); sel[i], sel[m] = sel[m], sel[i]
    wrong = [sp(bub(xs, k + 1)), sp(bub(xs, k - 1)) if k > 1 else sp(xs), sp(sorted(xs)), sp(sel)]
    return Candidate(T_SS, "Easy", "ss_bubble_pass", "Bubble sort", lang, f"What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Each pass of bubble sort carries the largest remaining element to the end. After {k} pass(es) the array is {v}.")


@fam(T_SS, "Easy")
def ss_builtin_sort(rng):
    words = rng.sample(["pear", "fig", "banana", "kiwi", "apple", "date", "cherry", "plum", "mango", "lime", "grape", "melon"], rng.randint(4, 6))
    mode = rng.choice(["len", "rev", "last"])
    if mode == "len":
        ys = sorted(words, key=len); code = f"words = {words!r}\nprint(sorted(words, key=len))\n"
        expl = "sorted with key=len orders by length; Python's sort is stable, so words of equal length keep their original order."
        wrong = [sorted(words), sorted(words, key=lambda w: (len(w), w)), sorted(words, key=len, reverse=True), words]
    elif mode == "rev":
        ys = sorted(words, reverse=True); code = f"words = {words!r}\nwords.sort(reverse=True)\nprint(words)\n"
        expl = "Strings sort lexicographically; reverse=True gives descending order."
        wrong = [sorted(words), words[::-1], sorted(words, key=len, reverse=True), sorted(words, key=lambda w: w[-1], reverse=True)]
    else:
        ys = sorted(words, key=lambda w: w[-1]); code = f"words = {words!r}\nprint(sorted(words, key=lambda w: w[-1]))\n"
        expl = "The key is the last character; ties keep their original relative order because the sort is stable."
        wrong = [sorted(words), sorted(words, key=lambda w: (w[-1], w)), sorted(words, key=lambda w: w[0]), sorted(words, key=lambda w: w[-1], reverse=True)]
    v = repr(ys)
    return Candidate(T_SS, "Easy", f"ss_builtin_{mode}", "Built-in sorting", "python", "What does this Python code print?", code, v, distinct_distractors(v, [repr(w) for w in wrong], rng), expl)


@fam(T_SS, "Medium")
def ss_binary_search_trace(rng):
    xs = sorted(rng.sample(range(1, 60), rng.randint(8, 12)))
    t = rng.choice(xs + [rng.randint(1, 60)])
    lo, hi, mids = 0, len(xs) - 1, []
    found = -1
    while lo <= hi:
        mid = (lo + hi) // 2
        mids.append(mid)
        if xs[mid] == t: found = mid; break
        if xs[mid] < t: lo = mid + 1
        else: hi = mid - 1
    lang = rng.choice(["python", "c", "java", "cpp"])
    body = f"int lo = 0, hi = n - 1, found = -1, steps = 0;\nwhile (lo <= hi) {{\n    int mid = (lo + hi) / 2;\n    steps++;\n    if (a[mid] == {t}) {{ found = mid; break; }}\n    if (a[mid] < {t}) lo = mid + 1;\n    else hi = mid - 1;\n}}"
    if lang == "python":
        code = f"a = {py_list(xs)}\nlo, hi, found, steps = 0, len(a) - 1, -1, 0\nwhile lo <= hi:\n    mid = (lo + hi) // 2\n    steps += 1\n    if a[mid] == {t}:\n        found = mid\n        break\n    if a[mid] < {t}:\n        lo = mid + 1\n    else:\n        hi = mid - 1\nprint(found, steps)\n"
    elif lang == "c":
        code = c_main(f"    int a[] = {c_array(xs)};\n    int n = {len(xs)};\n" + ind(body, 4) + "\n    printf(\"%d %d\\n\", found, steps);")
    elif lang == "cpp":
        code = cpp_main(f"    int a[] = {c_array(xs)};\n    int n = {len(xs)};\n" + ind(body, 4) + "\n    cout << found << \" \" << steps << endl;")
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n        int n = a.length;\n" + ind(body, 8) + "\n        System.out.println(found + \" \" + steps);")
    v = f"{found} {len(mids)}"
    wrong = [f"{found} {len(mids) + 1}", f"{found} {len(mids) - 1}" if len(mids) > 1 else f"{found} 3", f"{xs.index(t) + 1 if t in xs else 0} {len(mids)}", f"{-1 if found >= 0 else len(xs) // 2} {len(mids)}"]
    return Candidate(T_SS, "Medium", "ss_binary_search", "Binary search", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"The probed indices are {mids}. {t} {'is found at index ' + str(found) if found >= 0 else 'is not present, so found stays −1'} after {len(mids)} iteration(s).")


@fam(T_SS, "Medium")
def ss_insertion_selection(rng):
    xs = arr(rng)
    k = rng.randint(2, 4)
    alg = rng.choice(["insertion", "selection"])
    ys = xs[:]
    if alg == "insertion":
        for i in range(1, k + 1):
            key, j = ys[i], i - 1
            while j >= 0 and ys[j] > key:
                ys[j + 1] = ys[j]; j -= 1
            ys[j + 1] = key
        code = f"a = {py_list(xs)}\nfor i in range(1, {k + 1}):\n    key, j = a[i], i - 1\n    while j >= 0 and a[j] > key:\n        a[j + 1] = a[j]\n        j -= 1\n    a[j + 1] = key\nprint(*a)\n"
        expl = f"After processing indices 1…{k}, the first {k + 1} elements are sorted among themselves and the rest are untouched."
        alt = xs[:]
        for i in range(k):
            m = min(range(i, len(alt)), key=lambda q: alt[q]); alt[i], alt[m] = alt[m], alt[i]
    else:
        for i in range(k):
            m = min(range(i, len(ys)), key=lambda q: ys[q]); ys[i], ys[m] = ys[m], ys[i]
        code = f"a = {py_list(xs)}\nfor i in range({k}):\n    m = i\n    for j in range(i + 1, len(a)):\n        if a[j] < a[m]:\n            m = j\n    a[i], a[m] = a[m], a[i]\nprint(*a)\n"
        expl = f"Each of the {k} passes swaps the smallest remaining element into position i, so the first {k} positions hold the {k} smallest values."
        alt = sorted(xs[:k + 1]) + xs[k + 1:]
    v = sp(ys)
    wrong = [sp(alt), sp(sorted(xs)), sp(sorted(xs[:k]) + xs[k:]), sp(xs)]
    return Candidate(T_SS, "Medium", f"ss_{alg}_partial", f"{alg.title()} sort", "python", "What is the output?", code, v, distinct_distractors(v, wrong, rng), expl + f" Result: {v}.")


@fam(T_SS, "Medium")
def ss_lower_upper_bound(rng):
    base = sorted(rng.choice(range(1, 20)) for _ in range(rng.randint(8, 11)))
    t = rng.choice(base + [rng.randint(1, 20)])
    import bisect
    lb, ub = bisect.bisect_left(base, t), bisect.bisect_right(base, t)
    lang = rng.choice(["python", "cpp"])
    if lang == "python":
        code = f"import bisect\n\na = {py_list(base)}\nprint(bisect.bisect_left(a, {t}), bisect.bisect_right(a, {t}))\n"
    else:
        code = cpp_main(f"    vector<int> a = {c_array(base)};\n    cout << lower_bound(a.begin(), a.end(), {t}) - a.begin() << \" \"\n         << upper_bound(a.begin(), a.end(), {t}) - a.begin() << endl;", "#include <algorithm>\n#include <iostream>\n#include <vector>\nusing namespace std;")
    v = f"{lb} {ub}"
    wrong = [f"{lb} {ub - 1}" if ub - 1 != lb or True else "", f"{ub} {lb}", f"{lb + 1} {ub}", f"{lb} {ub + 1}"]
    return Candidate(T_SS, "Medium", "ss_bounds", "Lower and upper bound", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"The lower bound is the first index whose value is ≥ {t} ({lb}); the upper bound is the first index whose value is > {t} ({ub}). Their difference, {ub - lb}, is how many times {t} occurs.")


@fam(T_SS, "Medium")
def ss_counting_sort(rng):
    xs = [rng.randint(0, 6) for _ in range(rng.randint(7, 10))]
    cnt = [0] * 7
    for x in xs: cnt[x] += 1
    pre = cnt[:]
    for i in range(1, 7): pre[i] += pre[i - 1]
    lang = rng.choice(["python", "c", "java"])
    if lang == "python":
        code = f"a = {py_list(xs)}\ncount = [0] * 7\nfor x in a:\n    count[x] += 1\nfor i in range(1, 7):\n    count[i] += count[i - 1]\nprint(*count)\n"
    elif lang == "c":
        code = c_main(f"    int a[] = {c_array(xs)};\n    int count[7] = {{0}};\n    for (int i = 0; i < {len(xs)}; i++) count[a[i]]++;\n    for (int i = 1; i < 7; i++) count[i] += count[i - 1];\n    for (int i = 0; i < 7; i++) printf(\"%d \", count[i]);\n    printf(\"\\n\");")
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n        int[] count = new int[7];\n        for (int x : a) count[x]++;\n        for (int i = 1; i < 7; i++) count[i] += count[i - 1];\n        StringBuilder sb = new StringBuilder();\n        for (int c : count) sb.append(c).append(' ');\n        System.out.println(sb.toString().trim());")
    v = sp(pre)
    excl = [0] + pre[:-1]
    wrong = [sp(cnt), sp(excl), sp(sorted(xs)[:7]) if len(xs) >= 7 else sp(pre[::-1]), sp([p + 1 for p in pre])]
    return Candidate(T_SS, "Medium", "ss_counting_sort", "Counting sort", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"First count[v] holds how many times v occurs ({cnt}); the prefix-sum pass turns it into the number of elements ≤ v, which is the end position of each value in the sorted output: {v}.")


@fam(T_SS, "Hard")
def ss_lomuto_partition(rng):
    xs = arr(rng)
    lang = rng.choice(["python", "c", "java", "cpp"])
    ys = xs[:]
    pivot = ys[-1]; i = -1
    for j in range(len(ys) - 1):
        if ys[j] <= pivot:
            i += 1; ys[i], ys[j] = ys[j], ys[i]
    ys[i + 1], ys[-1] = ys[-1], ys[i + 1]
    p = i + 1
    body = "int pivot = a[n - 1], i = -1;\nfor (int j = 0; j < n - 1; j++)\n    if (a[j] <= pivot) { i++; int t = a[i]; a[i] = a[j]; a[j] = t; }\nint t = a[i + 1]; a[i + 1] = a[n - 1]; a[n - 1] = t;"
    if lang == "python":
        code = f"a = {py_list(xs)}\npivot, i = a[-1], -1\nfor j in range(len(a) - 1):\n    if a[j] <= pivot:\n        i += 1\n        a[i], a[j] = a[j], a[i]\na[i + 1], a[-1] = a[-1], a[i + 1]\nprint(i + 1, *a)\n"
    elif lang == "c":
        code = c_main(f"    int a[] = {c_array(xs)};\n    int n = {len(xs)};\n" + ind(body, 4) + "\n    printf(\"%d\", i + 1);\n    for (int k = 0; k < n; k++) printf(\" %d\", a[k]);\n    printf(\"\\n\");")
    elif lang == "cpp":
        code = cpp_main(f"    int a[] = {c_array(xs)};\n    int n = {len(xs)};\n" + ind(body, 4) + "\n    cout << i + 1;\n    for (int k = 0; k < n; k++) cout << ' ' << a[k];\n    cout << endl;")
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n        int n = a.length;\n" + ind(body, 8) + "\n        StringBuilder sb = new StringBuilder(String.valueOf(i + 1));\n        for (int x : a) sb.append(' ').append(x);\n        System.out.println(sb);")
    v = f"{p} " + sp(ys)
    stable = [x for x in xs[:-1] if x <= pivot] + [pivot] + [x for x in xs[:-1] if x > pivot]
    wrong = [f"{p} " + sp(stable) if stable != ys else f"{p} " + sp(sorted(xs)), f"{p} " + sp(sorted(xs)), f"{p + 1} " + sp(ys), f"{p} " + sp(ys[:p] + ys[p + 1:] + [ys[p]])]
    return Candidate(T_SS, "Hard", "ss_lomuto", "Quicksort partition (Lomuto)", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"With pivot {pivot} (the last element), i marks the end of the ≤-pivot region. After the scan the pivot is swapped to index {p}; elements left of it are ≤ {pivot}, those to the right are larger, but neither side is sorted.")


@fam(T_SS, "Hard")
def ss_inversions_merge(rng):
    xs = arr(rng, rng.randint(6, 9), 1, 30)
    inv = sum(1 for i in range(len(xs)) for j in range(i + 1, len(xs)) if xs[i] > xs[j])
    lang = rng.choice(["python", "java"])
    if lang == "python":
        code = f"def sort_count(a):\n    if len(a) <= 1:\n        return a, 0\n    mid = len(a) // 2\n    left, x = sort_count(a[:mid])\n    right, y = sort_count(a[mid:])\n    merged, i, j, inv = [], 0, 0, x + y\n    while i < len(left) and j < len(right):\n        if left[i] <= right[j]:\n            merged.append(left[i])\n            i += 1\n        else:\n            merged.append(right[j])\n            inv += len(left) - i\n            j += 1\n    merged += left[i:] + right[j:]\n    return merged, inv\n\n\nprint(sort_count({py_list(xs)})[1])\n"
    else:
        extra = "    static long inv = 0;\n\n    static void sort(int[] a, int lo, int hi, int[] tmp) {\n        if (hi - lo < 1) return;\n        int mid = (lo + hi) / 2;\n        sort(a, lo, mid, tmp);\n        sort(a, mid + 1, hi, tmp);\n        int i = lo, j = mid + 1, k = lo;\n        while (i <= mid && j <= hi) {\n            if (a[i] <= a[j]) tmp[k++] = a[i++];\n            else { tmp[k++] = a[j++]; inv += mid - i + 1; }\n        }\n        while (i <= mid) tmp[k++] = a[i++];\n        while (j <= hi) tmp[k++] = a[j++];\n        for (k = lo; k <= hi; k++) a[k] = tmp[k];\n    }\n\n"
        code = java_main(f"        int[] a = {c_array(xs)};\n        sort(a, 0, a.length - 1, new int[a.length]);\n        System.out.println(inv);", extra)
    swaps_adj = inv
    return Candidate(T_SS, "Hard", "ss_inversions", "Merge sort (inversion count)", lang, "What does this program print?", code, str(inv),
                     distinct_distractors(str(inv), numeric_neighbours(inv, rng, (1, 2, 3, len(xs))) + [str(len(xs) * (len(xs) - 1) // 2 - inv)], rng),
                     f"During merging, whenever an element from the right half is taken first, it forms an inversion with every element still waiting in the left half. The total number of pairs i < j with a[i] > a[j] is {inv}.")


@fam(T_SS, "Hard")
def ss_rotated_search(rng):
    xs = sorted(rng.sample(range(1, 80), rng.randint(8, 11)))
    k = rng.randint(1, len(xs) - 1)
    ys = xs[k:] + xs[:k]
    t = rng.choice(ys + [rng.randint(1, 80)])
    lo, hi, steps, found = 0, len(ys) - 1, 0, -1
    while lo <= hi:
        mid = (lo + hi) // 2; steps += 1
        if ys[mid] == t: found = mid; break
        if ys[lo] <= ys[mid]:
            if ys[lo] <= t < ys[mid]: hi = mid - 1
            else: lo = mid + 1
        else:
            if ys[mid] < t <= ys[hi]: lo = mid + 1
            else: hi = mid - 1
    code = f"a = {py_list(ys)}\nt = {t}\nlo, hi, steps, found = 0, len(a) - 1, 0, -1\nwhile lo <= hi:\n    mid = (lo + hi) // 2\n    steps += 1\n    if a[mid] == t:\n        found = mid\n        break\n    if a[lo] <= a[mid]:           # left half is sorted\n        if a[lo] <= t < a[mid]:\n            hi = mid - 1\n        else:\n            lo = mid + 1\n    else:                          # right half is sorted\n        if a[mid] < t <= a[hi]:\n            lo = mid + 1\n        else:\n            hi = mid - 1\nprint(found, steps)\n"
    v = f"{found} {steps}"
    real = ys.index(t) if t in ys else -1
    wrong = [f"{found} {steps + 1}", f"{-1 if found >= 0 else k} {steps}", f"{found} {max(1, steps - 1)}" if steps > 1 else f"{found} {len(ys)}", f"{xs.index(t) if t in xs else 0} {steps}"]
    return Candidate(T_SS, "Hard", "ss_rotated_search", "Search in rotated sorted array", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"At every step one half of the rotated array is sorted; the search continues in that half only if the target lies within its range. {t} {'is found at index ' + str(real) if real >= 0 else 'is absent'} after {steps} step(s).")


@fam(T_SS, "Hard")
def ss_stable_sort_records(rng):
    names = rng.sample(["Asha", "Ravi", "Meena", "Kabir", "Isha", "Arjun", "Neha", "Vikram", "Tara", "Dev"], rng.randint(5, 7))
    marks = [rng.choice([60, 70, 80, 90]) for _ in names]
    recs = list(zip(names, marks))
    mode = rng.choice(["desc_marks", "two_keys"])
    if mode == "desc_marks":
        ys = sorted(recs, key=lambda r: -r[1])
        code = f"records = {recs!r}\nrecords.sort(key=lambda r: -r[1])\nprint([name for name, _ in records])\n"
        alt = sorted(recs, key=lambda r: (-r[1], r[0]))
        expl = "Sorting by −marks puts higher marks first; Python's sort is stable, so students with equal marks stay in their original order."
    else:
        ys = sorted(sorted(recs, key=lambda r: r[0]), key=lambda r: r[1])
        code = f"records = {recs!r}\nrecords.sort(key=lambda r: r[0])   # by name\nrecords.sort(key=lambda r: r[1])   # then by marks\nprint([name for name, _ in records])\n"
        alt = sorted(recs, key=lambda r: r[1])
        expl = "The second sort orders by marks; because it is stable, students with equal marks keep the alphabetical order produced by the first sort."
    v = repr([n for n, _ in ys])
    wrong = [repr([n for n, _ in alt]) if alt != ys else repr([n for n, _ in sorted(recs)]), repr([n for n, _ in ys[::-1]]), repr(sorted(names)), repr([n for n, _ in sorted(recs, key=lambda r: (r[1], r[0]), reverse=True)])]
    return Candidate(T_SS, "Hard", f"ss_stable_{mode}", "Sort stability", "python", "What does this Python code print?", code, v, distinct_distractors(v, wrong, rng), expl)
