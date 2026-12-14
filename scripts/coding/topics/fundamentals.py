"""Programming Fundamentals (80) and Arrays (100)."""
from __future__ import annotations

import random

from common import Candidate, c_array, distinct_distractors, numeric_neighbours, py_list

T_PF = "Programming Fundamentals"
T_AR = "Arrays"
FAMILIES: list = []


def fam(topic, difficulty):
    def deco(fn):
        FAMILIES.append((topic, difficulty, fn))
        return fn
    return deco


def c_main(body: str, includes="#include <stdio.h>") -> str:
    return f"{includes}\n\nint main(void) {{\n{body}\n    return 0;\n}}\n"


def cpp_main(body: str, includes="#include <iostream>\nusing namespace std;") -> str:
    return f"{includes}\n\nint main() {{\n{body}\n    return 0;\n}}\n"


def java_main(body: str, extra="") -> str:
    return f"public class Main {{\n{extra}    public static void main(String[] args) {{\n{body}\n    }}\n}}\n"


def trunc_div(a, b):
    q = abs(a) // abs(b)
    return q if (a >= 0) == (b > 0) else -q


def trunc_mod(a, b):
    return a - trunc_div(a, b) * b


# ----------------------------------------------------------------------------------------------
# Programming fundamentals — Easy
# ----------------------------------------------------------------------------------------------
@fam(T_PF, "Easy")
def pf_precedence(rng: random.Random):
    a, b, c, d, e = rng.randint(2, 20), rng.randint(2, 9), rng.randint(2, 9), rng.randint(10, 40), rng.randint(2, 6)
    lang = rng.choice(["python", "c", "java"])
    if lang == "python":
        code = f"a, b, c, d, e = {a}, {b}, {c}, {d}, {e}\nprint(a + b * c - d // e)\n"
    elif lang == "c":
        code = c_main(f"    int a = {a}, b = {b}, c = {c}, d = {d}, e = {e};\n    printf(\"%d\\n\", a + b * c - d / e);")
    else:
        code = java_main(f"        int a = {a}, b = {b}, c = {c}, d = {d}, e = {e};\n        System.out.println(a + b * c - d / e);")
    v = a + b * c - d // e
    wrong = [(a + b) * c - d // e, a + b * c - d / e if False else a + b * c - d // e + 1, a + b * (c - d // e), a + b * c - d]
    return Candidate(T_PF, "Easy", "pf_precedence", "Operator precedence", lang, "What is the output of the following program?", code, str(v),
                     distinct_distractors(str(v), [str(int(x)) for x in wrong], rng, lambda: str(v + rng.choice([-3, -2, 2, 3, 5]))),
                     f"Multiplication and integer division are evaluated before addition and subtraction: {b}×{c} = {b*c}, {d} integer-divided by {e} = {d//e}, so {a} + {b*c} − {d//e} = {v}.")


@fam(T_PF, "Easy")
def pf_loop_sum(rng):
    start, stop, step = rng.randint(0, 5), rng.randint(12, 30), rng.choice([2, 3, 4])
    lang = rng.choice(["python", "c", "java", "cpp"])
    vals = list(range(start, stop, step))
    v = sum(vals)
    if lang == "python":
        code = f"total = 0\nfor i in range({start}, {stop}, {step}):\n    total += i\nprint(total)\n"
    elif lang == "c":
        code = c_main(f"    int total = 0;\n    for (int i = {start}; i < {stop}; i += {step})\n        total += i;\n    printf(\"%d\\n\", total);")
    elif lang == "cpp":
        code = cpp_main(f"    int total = 0;\n    for (int i = {start}; i < {stop}; i += {step})\n        total += i;\n    cout << total << endl;")
    else:
        code = java_main(f"        int total = 0;\n        for (int i = {start}; i < {stop}; i += {step})\n            total += i;\n        System.out.println(total);")
    wrong = [v + stop if stop % step == start % step else v + stop, v - start, sum(range(start, stop + 1, step)), v + step]
    return Candidate(T_PF, "Easy", "pf_loop_sum", "Loops", lang, "What does this program print?", code, str(v),
                     distinct_distractors(str(v), [str(x) for x in wrong], rng, lambda: str(v + rng.randint(-9, 9))),
                     f"The loop visits {', '.join(map(str, vals))} (the end value {stop} is excluded). Their sum is {v}.")


@fam(T_PF, "Easy")
def pf_modulo_branch(rng):
    n = rng.randint(10, 99)
    k = rng.choice([3, 4, 5, 6, 7])
    words = ["zero", "one", "two", "three", "four", "five", "six"]
    r = n % k
    lang = rng.choice(["python", "c", "java"])
    if lang == "python":
        code = f"n = {n}\nr = n % {k}\nif r == 0:\n    print(\"zero\")\nelif r == 1:\n    print(\"one\")\nelif r == 2:\n    print(\"two\")\nelse:\n    print(\"many\")\n"
    elif lang == "c":
        code = c_main(f"    int n = {n};\n    int r = n % {k};\n    if (r == 0) printf(\"zero\\n\");\n    else if (r == 1) printf(\"one\\n\");\n    else if (r == 2) printf(\"two\\n\");\n    else printf(\"many\\n\");")
    else:
        code = java_main(f"        int n = {n};\n        int r = n % {k};\n        if (r == 0) System.out.println(\"zero\");\n        else if (r == 1) System.out.println(\"one\");\n        else if (r == 2) System.out.println(\"two\");\n        else System.out.println(\"many\");")
    v = words[r] if r <= 2 else "many"
    return Candidate(T_PF, "Easy", "pf_modulo_branch", "Conditionals and modulo", lang, "What is printed?", code, v,
                     distinct_distractors(v, ["zero", "one", "two", "many"], rng),
                     f"{n} % {k} = {r}, so the {'branch for ' + str(r) if r <= 2 else 'else branch'} runs and prints \"{v}\".")


@fam(T_PF, "Easy")
def pf_char_arith(rng):
    base = rng.choice(["A", "a"])
    k = rng.randint(2, 20)
    lang = rng.choice(["c", "java", "cpp"])
    if lang == "c":
        code = c_main(f"    char ch = '{base}' + {k};\n    printf(\"%c %d\\n\", ch, ch);")
    elif lang == "cpp":
        code = cpp_main(f"    char ch = '{base}' + {k};\n    cout << ch << ' ' << (int)ch << endl;")
    else:
        code = java_main(f"        char ch = (char) ('{base}' + {k});\n        System.out.println(ch + \" \" + (int) ch);")
    ch = chr(ord(base) + k)
    v = f"{ch} {ord(ch)}"
    wrong = [f"{chr(ord(base) + k - 1)} {ord(ch) - 1}", f"{chr(ord(base) + k + 1)} {ord(ch) + 1}", f"{ch} {ord(ch) + 32 if base == 'A' else ord(ch) - 32}", f"{ch.swapcase()} {ord(ch)}"]
    return Candidate(T_PF, "Easy", "pf_char_arith", "Characters and ASCII", lang, "What is the output?", code, v, distinct_distractors(v, wrong, rng),
                     f"'{base}' has code {ord(base)}; adding {k} gives {ord(ch)}, which is the character '{ch}'.")


# ----------------------------------------------------------------------------------------------
# Programming fundamentals — Medium
# ----------------------------------------------------------------------------------------------
@fam(T_PF, "Medium")
def pf_nested_loops(rng):
    n = rng.randint(4, 7)
    mode = rng.choice(["count", "sum", "cond"])
    lang = rng.choice(["python", "c", "java", "cpp"])
    if mode == "count":
        v = sum(1 for i in range(n) for j in range(i, n))
        body_py = f"count = 0\nfor i in range({n}):\n    for j in range(i, {n}):\n        count += 1\nprint(count)\n"
        body_c = f"int count = 0;\nfor (int i = 0; i < {n}; i++)\n    for (int j = i; j < {n}; j++)\n        count++;"
        expl = f"For each i the inner loop runs {n} − i times: {' + '.join(str(n - i) for i in range(n))} = {v}."
        var = "count"
    elif mode == "sum":
        v = sum(i * j for i in range(1, n) for j in range(1, i + 1))
        body_py = f"s = 0\nfor i in range(1, {n}):\n    for j in range(1, i + 1):\n        s += i * j\nprint(s)\n"
        body_c = f"int s = 0;\nfor (int i = 1; i < {n}; i++)\n    for (int j = 1; j <= i; j++)\n        s += i * j;"
        expl = f"Adding i·j for every 1 ≤ j ≤ i < {n} gives {v}."
        var = "s"
    else:
        v = sum(1 for i in range(1, n + 1) for j in range(1, n + 1) if (i + j) % 3 == 0)
        body_py = f"c = 0\nfor i in range(1, {n + 1}):\n    for j in range(1, {n + 1}):\n        if (i + j) % 3 == 0:\n            c += 1\nprint(c)\n"
        body_c = f"int c = 0;\nfor (int i = 1; i <= {n}; i++)\n    for (int j = 1; j <= {n}; j++)\n        if ((i + j) % 3 == 0) c++;"
        expl = f"Counting pairs (i, j) with 1 ≤ i, j ≤ {n} and i + j divisible by 3 gives {v}."
        var = "c"
    ind = lambda s, k: "\n".join(" " * k + l for l in s.split("\n"))
    if lang == "python":
        code = body_py
    elif lang == "c":
        code = c_main(ind(body_c, 4) + f"\n    printf(\"%d\\n\", {var});")
    elif lang == "cpp":
        code = cpp_main(ind(body_c, 4) + f"\n    cout << {var} << endl;")
    else:
        code = java_main(ind(body_c, 8) + f"\n        System.out.println({var});")
    return Candidate(T_PF, "Medium", f"pf_nested_loops_{mode}", "Nested loops", lang, "What does this program print?", code, str(v),
                     distinct_distractors(str(v), numeric_neighbours(v, rng, (1, 2, n, n - 1)), rng), expl)


@fam(T_PF, "Medium")
def pf_digits(rng):
    n = rng.randint(1000, 98765)
    mode = rng.choice(["reverse", "sum", "count_even"])
    lang = rng.choice(["python", "c", "java"])
    if mode == "reverse":
        v = int(str(n)[::-1])
        py = f"n = {n}\nrev = 0\nwhile n > 0:\n    rev = rev * 10 + n % 10\n    n //= 10\nprint(rev)\n"
        c = f"int n = {n}, rev = 0;\nwhile (n > 0) {{\n    rev = rev * 10 + n % 10;\n    n /= 10;\n}}"
        var = "rev"
        expl = f"Each iteration moves the last digit of n to the end of rev, so the digits of {n} come out reversed: {v}."
    elif mode == "sum":
        v = sum(int(d) for d in str(n))
        py = f"n = {n}\ns = 0\nwhile n > 0:\n    s += n % 10\n    n //= 10\nprint(s)\n"
        c = f"int n = {n}, s = 0;\nwhile (n > 0) {{\n    s += n % 10;\n    n /= 10;\n}}"
        var = "s"
        expl = f"The loop adds the digits of {n}: {' + '.join(str(n))} = {v}."
    else:
        v = sum(1 for d in str(n) if int(d) % 2 == 0)
        py = f"n = {n}\nc = 0\nwhile n > 0:\n    if (n % 10) % 2 == 0:\n        c += 1\n    n //= 10\nprint(c)\n"
        c = f"int n = {n}, c = 0;\nwhile (n > 0) {{\n    if ((n % 10) % 2 == 0) c++;\n    n /= 10;\n}}"
        var = "c"
        expl = f"The loop counts even digits of {n}; there are {v}."
    ind = lambda s, k: "\n".join(" " * k + l for l in s.split("\n"))
    if lang == "python":
        code = py
    elif lang == "c":
        code = c_main(ind(c, 4) + f"\n    printf(\"%d\\n\", {var});")
    else:
        code = java_main(ind(c, 8) + f"\n        System.out.println({var});")
    wrong = [str(n), str(v + 1), str(v - 1), str(int(str(v)[::-1])) if v > 9 else str(v + 2), str(len(str(n)))]
    return Candidate(T_PF, "Medium", f"pf_digits_{mode}", "While loops and digits", lang, "What is the output?", code, str(v),
                     distinct_distractors(str(v), wrong, rng, lambda: str(v + rng.randint(2, 9))), expl)


@fam(T_PF, "Medium")
def pf_negative_division(rng):
    a = -rng.randint(7, 40)
    b = rng.choice([2, 3, 4, 5, 6])
    if a % b == 0:
        a -= 1
    lang = rng.choice(["python", "c", "java"])
    if lang == "python":
        code = f"a, b = {a}, {b}\nprint(a // b, a % b)\n"
        q, r = a // b, a % b
        expl = f"Python's // rounds down (towards −∞): {a} // {b} = {q}, and % has the sign of the divisor: {a} % {b} = {r}."
        alt = (trunc_div(a, b), trunc_mod(a, b))
    elif lang == "c":
        code = c_main(f"    int a = {a}, b = {b};\n    printf(\"%d %d\\n\", a / b, a % b);")
        q, r = trunc_div(a, b), trunc_mod(a, b)
        expl = f"In C, integer division truncates towards zero: {a} / {b} = {q}, and the remainder has the sign of the dividend: {a} % {b} = {r}."
        alt = (a // b, a % b)
    else:
        code = java_main(f"        int a = {a}, b = {b};\n        System.out.println(a / b + \" \" + a % b);")
        q, r = trunc_div(a, b), trunc_mod(a, b)
        expl = f"Java integer division truncates towards zero: {a} / {b} = {q}; % keeps the sign of the dividend: {r}."
        alt = (a // b, a % b)
    v = f"{q} {r}"
    wrong = [f"{alt[0]} {alt[1]}", f"{q} {abs(r)}", f"{alt[0]} {r}", f"{-q} {-r}"]
    return Candidate(T_PF, "Medium", "pf_negative_division", "Integer division and remainder", lang, "What does this print?", code, v, distinct_distractors(v, wrong, rng), expl)


@fam(T_PF, "Medium")
def pf_short_circuit(rng):
    i0, b, c = rng.randint(1, 9), rng.randint(0, 10), rng.randint(0, 12)
    op = rng.choice(["&&", "||"])
    lang = rng.choice(["c", "java", "cpp"])
    i = i0
    left = i > b
    i += 1
    if op == "&&":
        if left:
            right = i < c
            i += 1
            res = left and right
        else:
            res = False
    else:
        if not left:
            right = i < c
            i += 1
            res = right
        else:
            res = True
    expr = f"(i++ > {b}) {op} (i++ < {c})"
    if lang == "c":
        code = c_main(f"    int i = {i0};\n    int r = {expr};\n    printf(\"%d %d\\n\", r, i);")
        v = f"{int(res)} {i}"
    elif lang == "cpp":
        code = cpp_main(f"    int i = {i0};\n    bool r = {expr};\n    cout << r << \" \" << i << endl;")
        v = f"{int(res)} {i}"
    else:
        code = java_main(f"        int i = {i0};\n        boolean r = {expr};\n        System.out.println(r + \" \" + i);")
        v = f"{'true' if res else 'false'} {i}"
    other_i = i0 + 2 if i == i0 + 1 else i0 + 1
    tv = lambda x: ("true" if x else "false") if lang == "java" else str(int(x))
    wrong = [f"{tv(res)} {other_i}", f"{tv(not res)} {i}", f"{tv(not res)} {other_i}", f"{tv(res)} {i0}"]
    evaluated = "both operands are" if i == i0 + 2 else "only the left operand is"
    return Candidate(T_PF, "Medium", "pf_short_circuit", "Short-circuit evaluation", lang, "What is the output?", code, v, distinct_distractors(v, wrong, rng),
                     f"{op} short-circuits: the left test ({i0} > {b}) is {str(left).lower()}, so {evaluated} evaluated. i is incremented once per evaluated operand and ends at {i}; the result is {tv(res)}.")


# ----------------------------------------------------------------------------------------------
# Programming fundamentals — Hard
# ----------------------------------------------------------------------------------------------
@fam(T_PF, "Hard")
def pf_java_increment(rng):
    x0 = rng.randint(2, 15)
    form = rng.choice(["a", "b", "c"])
    x = x0
    if form == "a":
        expr = "x++ + ++x"
        t1 = x; x += 1; x += 1; t2 = x; y = t1 + t2
    elif form == "b":
        expr = "x-- - --x"
        t1 = x; x -= 1; x -= 1; t2 = x; y = t1 - t2
    else:
        expr = "x++ * 2 + x--"
        t1 = x; x += 1; t2 = x; x -= 1; y = t1 * 2 + t2
    code = java_main(f"        int x = {x0};\n        int y = {expr};\n        System.out.println(x + \" \" + y);")
    v = f"{x} {y}"
    wrong = [f"{x} {y + 1}", f"{x} {y - 1}", f"{x0} {y}", f"{x + 1} {y + 2}", f"{x} {y + 2}"]
    return Candidate(T_PF, "Hard", f"pf_java_increment_{form}", "Pre- and post-increment", "java", "In Java, what does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Java evaluates operands left to right. Post-increment/decrement yields the old value, pre- yields the new one. Evaluating {expr} with x = {x0} gives y = {y} and leaves x = {x}.")


@fam(T_PF, "Hard")
def pf_bitwise(rng):
    a, b = rng.randint(5, 60), rng.randint(3, 40)
    k = rng.randint(1, 3)
    lang = rng.choice(["python", "c", "java", "cpp"])
    v = f"{a & b} {a | b} {a ^ b} {(a << k) >> 1}"
    if lang == "python":
        code = f"a, b = {a}, {b}\nprint(a & b, a | b, a ^ b, (a << {k}) >> 1)\n"
    elif lang == "c":
        code = c_main(f"    int a = {a}, b = {b};\n    printf(\"%d %d %d %d\\n\", a & b, a | b, a ^ b, (a << {k}) >> 1);")
    elif lang == "cpp":
        code = cpp_main(f"    int a = {a}, b = {b};\n    cout << (a & b) << ' ' << (a | b) << ' ' << (a ^ b) << ' ' << ((a << {k}) >> 1) << endl;")
    else:
        code = java_main(f"        int a = {a}, b = {b};\n        System.out.println((a & b) + \" \" + (a | b) + \" \" + (a ^ b) + \" \" + ((a << {k}) >> 1));")
    wrong = [f"{a | b} {a & b} {a ^ b} {(a << k) >> 1}", f"{a & b} {a | b} {a + b} {(a << k) >> 1}", f"{a & b} {a | b} {a ^ b} {a << k}", f"{a & b} {a ^ b} {a | b} {(a << k) >> 1}"]
    return Candidate(T_PF, "Hard", "pf_bitwise", "Bitwise operators", lang, "What is the output?", code, v, distinct_distractors(v, wrong, rng),
                     f"In binary a = {a:b}, b = {b:b}. AND = {a & b}, OR = {a | b}, XOR = {a ^ b}; shifting left by {k} then right by 1 gives {(a << k) >> 1}.")


@fam(T_PF, "Hard")
def pf_java_overflow(rng):
    k = rng.randint(1, 1000)
    mode = rng.choice(["add", "mul", "neg"])
    MAX = 2**31 - 1
    wrap = lambda x: (x + 2**31) % 2**32 - 2**31
    if mode == "add":
        code = java_main(f"        int a = Integer.MAX_VALUE;\n        a += {k};\n        System.out.println(a);")
        v = wrap(MAX + k)
        expl = f"int is 32-bit two's complement, so Integer.MAX_VALUE + {k} wraps around to {v}."
        wrong = [MAX + k, MAX, -(MAX + k), -2**31]
    elif mode == "mul":
        m = rng.randint(50000, 90000)
        code = java_main(f"        int a = {m};\n        int b = a * a;\n        long c = (long) a * a;\n        System.out.println(b + \" \" + c);")
        v = f"{wrap(m * m)} {m * m}"
        expl = f"a * a is computed in int and overflows to {wrap(m*m)}; casting one operand to long first gives the exact {m*m}."
        wrong = [f"{m*m} {m*m}", f"{wrap(m*m)} {wrap(m*m)}", f"{-(m*m)} {m*m}", f"{m*m} {wrap(m*m)}"]
        return Candidate(T_PF, "Hard", "pf_java_overflow_mul", "Integer overflow", "java", "What does this Java program print?", code, v, distinct_distractors(v, wrong, rng), expl)
    else:
        code = java_main(f"        int a = Integer.MIN_VALUE;\n        System.out.println(-a == a);\n        System.out.println(Math.abs(a) + {k});")
        v = f"true | {wrap(-2**31 + k)}"
        expl = f"−Integer.MIN_VALUE overflows back to MIN_VALUE, so -a == a is true, and Math.abs(MIN_VALUE) is still {-2**31}; adding {k} gives {wrap(-2**31 + k)}."
        wrong = [f"false | {2**31 + k}", f"true | {2**31 + k}", f"false | {wrap(-2**31 + k)}", f"true | {k}"]
        return Candidate(T_PF, "Hard", "pf_java_overflow_neg", "Integer overflow", "java", "What does this Java program print? (Lines of output are separated by |.)", code, v, distinct_distractors(v, wrong, rng), expl)
    return Candidate(T_PF, "Hard", "pf_java_overflow_add", "Integer overflow", "java", "What does this Java program print?", code, str(v), distinct_distractors(str(v), [str(x) for x in wrong], rng), expl)


@fam(T_PF, "Hard")
def pf_reference_semantics(rng):
    xs = [rng.randint(1, 9) for _ in range(4)]
    k = rng.randint(10, 50)
    lang = rng.choice(["python", "java"])
    if lang == "python":
        code = (f"def change(a, b):\n    a.append({k})\n    b = b + [{k}]\n    a[0] = 0\n\n"
                f"x = {py_list(xs)}\ny = {py_list(xs)}\nchange(x, y)\nprint(len(x), x[0], len(y), y[0])\n")
        v = f"5 0 4 {xs[0]}"
        expl = "The list passed as a is mutated in place (append and item assignment are visible to the caller). b = b + [...] creates a new list and rebinds the local name only, so y is unchanged."
        wrong = [f"5 0 5 0", f"5 0 5 {xs[0]}", f"4 {xs[0]} 4 {xs[0]}", f"5 {xs[0]} 4 {xs[0]}"]
    else:
        extra = (f"    static void change(int[] a, int[] b) {{\n        a[0] = {k};\n        b = new int[] {{ 0, 0, 0, 0 }};\n        b[1] = {k};\n    }}\n\n")
        code = java_main(f"        int[] x = {{{', '.join(map(str, xs))}}};\n        int[] y = {{{', '.join(map(str, xs))}}};\n        change(x, y);\n        System.out.println(x[0] + \" \" + y[0] + \" \" + y[1]);", extra)
        v = f"{k} {xs[0]} {xs[1]}"
        expl = "Java passes the array reference by value: writing a[0] changes the caller's array, but assigning a new array to b only changes the local copy of the reference."
        wrong = [f"{k} 0 {k}", f"{xs[0]} {xs[0]} {xs[1]}", f"{k} {xs[0]} {k}", f"{xs[0]} 0 {k}"]
    return Candidate(T_PF, "Hard", f"pf_reference_{lang}", "Parameter passing", lang, "What is printed?", code, v, distinct_distractors(v, wrong, rng), expl)


# ----------------------------------------------------------------------------------------------
# Arrays
# ----------------------------------------------------------------------------------------------
def arr(rng, n=None, lo=1, hi=30, unique=False):
    n = n or rng.randint(5, 8)
    if unique:
        return rng.sample(range(lo, hi + 1), n)
    return [rng.randint(lo, hi) for _ in range(n)]


@fam(T_AR, "Easy")
def ar_aggregate(rng):
    xs = arr(rng)
    mode = rng.choice(["sum", "max", "min_index", "count_gt"])
    lang = rng.choice(["python", "c", "java", "cpp"])
    t = rng.randint(8, 22)
    n = len(xs)
    if mode == "sum":
        v = sum(xs); py = f"a = {py_list(xs)}\nprint(sum(a))\n"
        c_body = f"int s = 0;\nfor (int i = 0; i < {n}; i++) s += a[i];"; var = "s"
        expl = f"The loop adds all elements: {' + '.join(map(str, xs))} = {v}."
    elif mode == "max":
        v = max(xs); py = f"a = {py_list(xs)}\nbest = a[0]\nfor x in a:\n    if x > best:\n        best = x\nprint(best)\n"
        c_body = f"int best = a[0];\nfor (int i = 1; i < {n}; i++) if (a[i] > best) best = a[i];"; var = "best"
        expl = f"best keeps the largest value seen so far; the maximum of the array is {v}."
    elif mode == "min_index":
        v = xs.index(min(xs)); py = f"a = {py_list(xs)}\nidx = 0\nfor i in range(1, len(a)):\n    if a[i] < a[idx]:\n        idx = i\nprint(idx)\n"
        c_body = f"int idx = 0;\nfor (int i = 1; i < {n}; i++) if (a[i] < a[idx]) idx = i;"; var = "idx"
        expl = f"idx tracks the position of the smallest element (first occurrence, because of the strict <). The minimum {min(xs)} is at index {v}."
    else:
        v = sum(1 for x in xs if x > t); py = f"a = {py_list(xs)}\nc = 0\nfor x in a:\n    if x > {t}:\n        c += 1\nprint(c)\n"
        c_body = f"int c = 0;\nfor (int i = 0; i < {n}; i++) if (a[i] > {t}) c++;"; var = "c"
        expl = f"Elements greater than {t}: {[x for x in xs if x > t]}, so the count is {v}."
    ind = lambda s, k: "\n".join(" " * k + l for l in s.split("\n"))
    if lang == "python":
        code = py
    elif lang == "c":
        code = c_main(f"    int a[] = {c_array(xs)};\n" + ind(c_body, 4) + f"\n    printf(\"%d\\n\", {var});")
    elif lang == "cpp":
        code = cpp_main(f"    int a[] = {c_array(xs)};\n" + ind(c_body, 4) + f"\n    cout << {var} << endl;")
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n" + ind(c_body, 8) + f"\n        System.out.println({var});")
    return Candidate(T_AR, "Easy", f"ar_aggregate_{mode}", "Array traversal", lang, "What does this program print?", code, str(v),
                     distinct_distractors(str(v), numeric_neighbours(v, rng, (1, 2, 3)) + [str(x) for x in xs], rng), expl)


@fam(T_AR, "Easy")
def ar_index_update(rng):
    xs = arr(rng, rng.randint(5, 7))
    i, j = rng.sample(range(len(xs)), 2)
    lang = rng.choice(["python", "c", "java"])
    ys = xs[:]
    ys[i] = ys[i] + ys[j]
    ys[j] = ys[i] - ys[j]
    k = rng.randrange(len(xs))
    v = f"{ys[i]} {ys[j]} {ys[k]}"
    if lang == "python":
        code = f"a = {py_list(xs)}\na[{i}] = a[{i}] + a[{j}]\na[{j}] = a[{i}] - a[{j}]\nprint(a[{i}], a[{j}], a[{k}])\n"
    elif lang == "c":
        code = c_main(f"    int a[] = {c_array(xs)};\n    a[{i}] = a[{i}] + a[{j}];\n    a[{j}] = a[{i}] - a[{j}];\n    printf(\"%d %d %d\\n\", a[{i}], a[{j}], a[{k}]);")
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n        a[{i}] = a[{i}] + a[{j}];\n        a[{j}] = a[{i}] - a[{j}];\n        System.out.println(a[{i}] + \" \" + a[{j}] + \" \" + a[{k}]);")
    wrong = [f"{xs[i]} {xs[j]} {xs[k]}", f"{ys[i]} {xs[j]} {ys[k]}", f"{ys[i]} {ys[j] + 1} {ys[k]}", f"{xs[j]} {xs[i]} {xs[k]}"]
    return Candidate(T_AR, "Easy", "ar_index_update", "Indexing", lang, "What is the output?", code, v, distinct_distractors(v, wrong, rng),
                     f"a[{i}] becomes {xs[i]} + {xs[j]} = {ys[i]}; then a[{j}] becomes {ys[i]} − {xs[j]} = {ys[j]}. a[{k}] is {ys[k]}.")


@fam(T_AR, "Easy")
def ar_python_list_ops(rng):
    xs = arr(rng, rng.randint(4, 6), 1, 20)
    a, b = rng.randint(21, 40), rng.randint(0, len(xs) - 1)
    ys = xs[:]
    ys.append(a)
    ys.insert(b, a + 1)
    popped = ys.pop(0)
    v = f"{len(ys)} {ys[0]} {ys[-1]} {popped}"
    code = f"a = {py_list(xs)}\na.append({a})\na.insert({b}, {a + 1})\nfirst = a.pop(0)\nprint(len(a), a[0], a[-1], first)\n"
    wrong = [f"{len(ys) + 1} {ys[0]} {ys[-1]} {popped}", f"{len(ys)} {xs[0]} {ys[-1]} {popped}", f"{len(ys)} {ys[0]} {a + 1} {popped}", f"{len(ys)} {ys[0]} {ys[-1]} {ys[0]}"]
    return Candidate(T_AR, "Easy", "ar_python_list_ops", "List operations", "python", "What does this Python code print?", code, v, distinct_distractors(v, wrong, rng),
                     f"After append and insert the list is {xs + [a]} with {a + 1} inserted at index {b}; pop(0) removes {popped}, leaving {ys}.")


@fam(T_AR, "Medium")
def ar_prefix_sum(rng):
    xs = arr(rng, rng.randint(6, 8), 1, 15)
    l, r = sorted(rng.sample(range(len(xs)), 2))
    pre = [0]
    for x in xs:
        pre.append(pre[-1] + x)
    v = pre[r + 1] - pre[l]
    lang = rng.choice(["python", "c", "java"])
    n = len(xs)
    if lang == "python":
        code = f"a = {py_list(xs)}\npre = [0] * (len(a) + 1)\nfor i in range(len(a)):\n    pre[i + 1] = pre[i] + a[i]\nprint(pre[{r + 1}] - pre[{l}])\n"
    elif lang == "c":
        code = c_main(f"    int a[] = {c_array(xs)};\n    int pre[{n + 1}];\n    pre[0] = 0;\n    for (int i = 0; i < {n}; i++) pre[i + 1] = pre[i] + a[i];\n    printf(\"%d\\n\", pre[{r + 1}] - pre[{l}]);")
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n        int[] pre = new int[{n + 1}];\n        for (int i = 0; i < {n}; i++) pre[i + 1] = pre[i] + a[i];\n        System.out.println(pre[{r + 1}] - pre[{l}]);")
    wrong = [pre[r] - pre[l], pre[r + 1] - pre[l + 1], pre[r + 1], v + xs[l]]
    return Candidate(T_AR, "Medium", "ar_prefix_sum", "Prefix sums", lang, "What is printed?", code, str(v),
                     distinct_distractors(str(v), [str(x) for x in wrong], rng, lambda: str(v + rng.randint(1, 6))),
                     f"pre[i] holds the sum of the first i elements, so pre[{r + 1}] − pre[{l}] is the sum of a[{l}..{r}] = {xs[l:r + 1]} = {v}.")


@fam(T_AR, "Medium")
def ar_rotate(rng):
    xs = arr(rng, rng.randint(5, 7), 1, 9)
    k = rng.randint(1, len(xs) + 3)
    direction = rng.choice(["left", "right"])
    n = len(xs)
    s = k % n
    ys = xs[s:] + xs[:s] if direction == "left" else xs[n - s:] + xs[:n - s]
    lang = rng.choice(["python", "c", "java"])
    if lang == "python":
        idx = f"(i + {k}) % n" if direction == "left" else f"(i - {k}) % n"
        code = f"a = {py_list(xs)}\nn = len(a)\nb = [a[{idx}] for i in range(n)]\nprint(*b)\n"
    elif lang == "c":
        idx = f"(i + {k}) % n" if direction == "left" else f"((i - {k}) % n + n) % n"
        code = c_main(f"    int a[] = {c_array(xs)};\n    int n = {n};\n    for (int i = 0; i < n; i++)\n        printf(\"%d \", a[{idx}]);\n    printf(\"\\n\");")
    else:
        idx = f"(i + {k}) % n" if direction == "left" else f"((i - {k}) % n + n) % n"
        code = java_main(f"        int[] a = {c_array(xs)};\n        int n = a.length;\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < n; i++) sb.append(a[{idx}]).append(\" \");\n        System.out.println(sb.toString().trim());")
    v = " ".join(map(str, ys))
    other = xs[n - s:] + xs[:n - s] if direction == "left" else xs[s:] + xs[:s]
    s1 = (k + 1) % n
    wrong = [" ".join(map(str, other)), " ".join(map(str, xs[s1:] + xs[:s1])), " ".join(map(str, xs)), " ".join(map(str, ys[::-1]))]
    return Candidate(T_AR, "Medium", f"ar_rotate_{direction}", "Array rotation", lang, "What does this program output?", code, v, distinct_distractors(v, wrong, rng),
                     f"Reading a at index ({'i + ' if direction == 'left' else 'i − '}{k}) mod {n} rotates the array {direction} by {k} mod {n} = {s} places: {v}.")


@fam(T_AR, "Medium")
def ar_two_pointer_pairs(rng):
    xs = sorted(arr(rng, rng.randint(6, 9), 1, 20, unique=True))
    target = rng.choice([xs[i] + xs[j] for i in range(len(xs)) for j in range(i + 1, len(xs))])
    cnt = 0
    i, j = 0, len(xs) - 1
    while i < j:
        s = xs[i] + xs[j]
        if s == target:
            cnt += 1; i += 1; j -= 1
        elif s < target:
            i += 1
        else:
            j -= 1
    lang = rng.choice(["python", "c", "java", "cpp"])
    py = f"a = {py_list(xs)}\ni, j, count = 0, len(a) - 1, 0\nwhile i < j:\n    s = a[i] + a[j]\n    if s == {target}:\n        count += 1\n        i += 1\n        j -= 1\n    elif s < {target}:\n        i += 1\n    else:\n        j -= 1\nprint(count)\n"
    body = f"int i = 0, j = {len(xs) - 1}, count = 0;\nwhile (i < j) {{\n    int s = a[i] + a[j];\n    if (s == {target}) {{ count++; i++; j--; }}\n    else if (s < {target}) i++;\n    else j--;\n}}"
    ind = lambda s, k: "\n".join(" " * k + l for l in s.split("\n"))
    if lang == "python":
        code = py
    elif lang == "c":
        code = c_main(f"    int a[] = {c_array(xs)};\n" + ind(body, 4) + "\n    printf(\"%d\\n\", count);")
    elif lang == "cpp":
        code = cpp_main(f"    int a[] = {c_array(xs)};\n" + ind(body, 4) + "\n    cout << count << endl;")
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n" + ind(body, 8) + "\n        System.out.println(count);")
    pairs = [(x, y) for a_, x in enumerate(xs) for y in xs[a_ + 1:] if x + y == target]
    return Candidate(T_AR, "Medium", "ar_two_pointer_pairs", "Two pointers", lang, "What is printed?", code, str(cnt),
                     distinct_distractors(str(cnt), [str(cnt + 1), str(cnt - 1) if cnt > 0 else "3", str(cnt * 2), "0", str(len(xs) // 2)], rng, lambda: str(cnt + rng.randint(2, 4))),
                     f"The two pointers move inward over the sorted array; pairs summing to {target} are {pairs}, so count = {cnt}.")


@fam(T_AR, "Medium")
def ar_reverse_segment(rng):
    xs = arr(rng, rng.randint(6, 8), 1, 9)
    l, r = sorted(rng.sample(range(len(xs)), 2))
    ys = xs[:l] + xs[l:r + 1][::-1] + xs[r + 1:]
    lang = rng.choice(["python", "c", "java"])
    if lang == "python":
        code = f"a = {py_list(xs)}\nl, r = {l}, {r}\nwhile l < r:\n    a[l], a[r] = a[r], a[l]\n    l += 1\n    r -= 1\nprint(*a)\n"
    elif lang == "c":
        code = c_main(f"    int a[] = {c_array(xs)};\n    int l = {l}, r = {r};\n    while (l < r) {{\n        int t = a[l]; a[l] = a[r]; a[r] = t;\n        l++; r--;\n    }}\n    for (int i = 0; i < {len(xs)}; i++) printf(\"%d \", a[i]);\n    printf(\"\\n\");")
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n        int l = {l}, r = {r};\n        while (l < r) {{\n            int t = a[l]; a[l] = a[r]; a[r] = t;\n            l++; r--;\n        }}\n        StringBuilder sb = new StringBuilder();\n        for (int x : a) sb.append(x).append(' ');\n        System.out.println(sb.toString().trim());")
    v = " ".join(map(str, ys))
    wrong = [" ".join(map(str, xs[::-1])), " ".join(map(str, xs[:l] + xs[l:r][::-1] + xs[r:])), " ".join(map(str, xs)), " ".join(map(str, xs[:l + 1] + xs[l + 1:r + 1][::-1] + xs[r + 1:]))]
    return Candidate(T_AR, "Medium", "ar_reverse_segment", "In-place reversal", lang, "What is the output?", code, v, distinct_distractors(v, wrong, rng),
                     f"Swapping inward from indices {l} and {r} reverses only that segment ({xs[l:r + 1]} → {xs[l:r + 1][::-1]}); the rest is unchanged.")


@fam(T_AR, "Hard")
def ar_kadane(rng):
    xs = [rng.randint(-9, 9) for _ in range(rng.randint(7, 10))]
    if all(x < 0 for x in xs):
        xs[rng.randrange(len(xs))] = rng.randint(1, 9)
    best = cur = xs[0]
    for x in xs[1:]:
        cur = max(x, cur + x)
        best = max(best, cur)
    lang = rng.choice(["python", "c", "java", "cpp"])
    py = f"a = {py_list(xs)}\nbest = cur = a[0]\nfor x in a[1:]:\n    cur = max(x, cur + x)\n    best = max(best, cur)\nprint(best)\n"
    body = f"int best = a[0], cur = a[0];\nfor (int i = 1; i < {len(xs)}; i++) {{\n    cur = (a[i] > cur + a[i]) ? a[i] : cur + a[i];\n    if (cur > best) best = cur;\n}}"
    ind = lambda s, k: "\n".join(" " * k + l for l in s.split("\n"))
    if lang == "python":
        code = py
    elif lang == "c":
        code = c_main(f"    int a[] = {c_array(xs)};\n" + ind(body, 4) + "\n    printf(\"%d\\n\", best);")
    elif lang == "cpp":
        code = cpp_main(f"    int a[] = {c_array(xs)};\n" + ind(body, 4) + "\n    cout << best << endl;")
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n" + ind(body, 8) + "\n        System.out.println(best);")
    wrong = [sum(x for x in xs if x > 0), sum(xs), max(xs), best - min(x for x in xs if x < 0) if any(x < 0 for x in xs) else best + 1]
    return Candidate(T_AR, "Hard", "ar_kadane", "Maximum subarray (Kadane)", lang, "What does this program print?", code, str(best),
                     distinct_distractors(str(best), [str(x) for x in wrong], rng, lambda: str(best + rng.randint(1, 5))),
                     f"cur is the best sum of a subarray ending at the current index (restart when the running sum is worse than the element alone); best is the maximum over all positions: {best}.")


@fam(T_AR, "Hard")
def ar_sliding_window(rng):
    xs = [rng.randint(1, 20) for _ in range(rng.randint(7, 10))]
    k = rng.randint(2, 4)
    sums = [sum(xs[i:i + k]) for i in range(len(xs) - k + 1)]
    best = max(sums)
    pos = sums.index(best)
    lang = rng.choice(["python", "c", "java"])
    n = len(xs)
    if lang == "python":
        code = f"a = {py_list(xs)}\nk = {k}\nwin = sum(a[:k])\nbest, pos = win, 0\nfor i in range(k, len(a)):\n    win += a[i] - a[i - k]\n    if win > best:\n        best, pos = win, i - k + 1\nprint(best, pos)\n"
    elif lang == "c":
        code = c_main(f"    int a[] = {c_array(xs)};\n    int n = {n}, k = {k}, win = 0;\n    for (int i = 0; i < k; i++) win += a[i];\n    int best = win, pos = 0;\n    for (int i = k; i < n; i++) {{\n        win += a[i] - a[i - k];\n        if (win > best) {{ best = win; pos = i - k + 1; }}\n    }}\n    printf(\"%d %d\\n\", best, pos);")
    else:
        code = java_main(f"        int[] a = {c_array(xs)};\n        int n = a.length, k = {k}, win = 0;\n        for (int i = 0; i < k; i++) win += a[i];\n        int best = win, pos = 0;\n        for (int i = k; i < n; i++) {{\n            win += a[i] - a[i - k];\n            if (win > best) {{ best = win; pos = i - k + 1; }}\n        }}\n        System.out.println(best + \" \" + pos);")
    v = f"{best} {pos}"
    last_pos = max(i for i, s in enumerate(sums) if s == best)
    wrong = [f"{best} {pos + k - 1}", f"{best} {last_pos + 1}", f"{sorted(sums)[-2] if len(set(sums)) > 1 else best + 1} {pos}", f"{best} {pos + 1}"]
    return Candidate(T_AR, "Hard", "ar_sliding_window", "Sliding window", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Window sums of size {k} are {sums}. The largest is {best}, first reached at starting index {pos} (a later equal sum does not replace it because of the strict >).")


@fam(T_AR, "Hard")
def ar_dedupe_sorted(rng):
    base = sorted(rng.sample(range(1, 15), rng.randint(3, 5)))
    xs = sorted(x for b in base for x in [b] * rng.randint(1, 3))
    uniq = sorted(set(xs))
    w = 1
    ys = xs[:]
    for r in range(1, len(ys)):
        if ys[r] != ys[w - 1]:
            ys[w] = ys[r]
            w += 1
    lang = rng.choice(["python", "c", "java"])
    if lang == "python":
        code = f"a = {py_list(xs)}\nw = 1\nfor r in range(1, len(a)):\n    if a[r] != a[w - 1]:\n        a[w] = a[r]\n        w += 1\nprint(w, a)\n"
        v = f"{w} {py_list(ys)}"
        wrong = [f"{w} {py_list(uniq)}", f"{len(xs)} {py_list(ys)}", f"{w} {py_list(xs)}", f"{w - 1} {py_list(ys)}"]
    else:
        n = len(xs)
        if lang == "c":
            code = c_main(f"    int a[] = {c_array(xs)};\n    int w = 1;\n    for (int r = 1; r < {n}; r++)\n        if (a[r] != a[w - 1]) a[w++] = a[r];\n    printf(\"%d:\", w);\n    for (int i = 0; i < {n}; i++) printf(\" %d\", a[i]);\n    printf(\"\\n\");")
        else:
            code = java_main(f"        int[] a = {c_array(xs)};\n        int w = 1;\n        for (int r = 1; r < a.length; r++)\n            if (a[r] != a[w - 1]) a[w++] = a[r];\n        StringBuilder sb = new StringBuilder(w + \":\");\n        for (int x : a) sb.append(' ').append(x);\n        System.out.println(sb);")
        v = f"{w}: " + " ".join(map(str, ys))
        wrong = [f"{w}: " + " ".join(map(str, uniq + [0] * (n - w))), f"{n}: " + " ".join(map(str, ys)), f"{w}: " + " ".join(map(str, xs)), f"{w - 1}: " + " ".join(map(str, ys))]
    return Candidate(T_AR, "Hard", "ar_dedupe_sorted", "Removing duplicates in place", lang, "What is printed?", code, v, distinct_distractors(v, wrong, rng),
                     f"The write pointer w copies each new distinct value forward. {w} distinct values {uniq} end up in front; positions after w keep their old contents.")


@fam(T_AR, "Hard")
def ar_matrix_spiral(rng):
    r, c = rng.choice([(3, 3), (3, 4), (4, 3), (4, 4)])
    m = [[rng.randint(1, 9) for _ in range(c)] for _ in range(r)]
    out = []
    top, bot, left, right = 0, r - 1, 0, c - 1
    while top <= bot and left <= right:
        for j in range(left, right + 1): out.append(m[top][j])
        top += 1
        for i in range(top, bot + 1): out.append(m[i][right])
        right -= 1
        if top <= bot:
            for j in range(right, left - 1, -1): out.append(m[bot][j])
            bot -= 1
        if left <= right:
            for i in range(bot, top - 1, -1): out.append(m[i][left])
            left += 1
    v = " ".join(map(str, out))
    code = (f"m = {m}\nout = []\ntop, bot, left, right = 0, len(m) - 1, 0, len(m[0]) - 1\n"
            "while top <= bot and left <= right:\n    for j in range(left, right + 1):\n        out.append(m[top][j])\n    top += 1\n"
            "    for i in range(top, bot + 1):\n        out.append(m[i][right])\n    right -= 1\n    if top <= bot:\n        for j in range(right, left - 1, -1):\n            out.append(m[bot][j])\n        bot -= 1\n"
            "    if left <= right:\n        for i in range(bot, top - 1, -1):\n            out.append(m[i][left])\n        left += 1\nprint(*out)\n")
    flat = [x for row in m for x in row]
    colmajor = [m[i][j] for j in range(c) for i in range(r)]
    wrong = [" ".join(map(str, flat)), " ".join(map(str, colmajor)), " ".join(map(str, out[::-1])), " ".join(map(str, out[:-2] + out[-2:][::-1]))]
    return Candidate(T_AR, "Hard", "ar_matrix_spiral", "2-D arrays (spiral order)", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     "The boundaries shrink after each side is printed: top row left→right, right column downward, bottom row right→left, left column upward, and so on, giving " + v + ".")
