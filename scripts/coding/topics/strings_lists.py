"""Strings (90) and Linked Lists (70)."""
from __future__ import annotations

import random

from common import (Candidate, c_main, cpp_main, distinct_distractors, ind, java_main, numeric_neighbours, py_list,
                    registry, scalar_program)

FAMILIES, fam = registry()
T_ST = "Strings"
T_LL = "Linked Lists"

WORDS = ["level", "banana", "rotator", "program", "algorithm", "racecar", "compiler", "keyboard", "madam", "pointer",
         "network", "deified", "structure", "binary", "noon", "abracadabra", "mississippi", "refer", "examination",
         "gurukul", "stack", "queue", "recursion", "palindrome", "civic", "matrix", "variable", "function", "kayak", "letter"]
SENTENCES = ["the quick brown fox", "data structures are fun", "learn to code daily", "practice makes a coder perfect",
             "keep calm and debug", "arrays start at zero", "every loop must end", "trees grow from the root",
             "graphs have nodes and edges", "think before you code", "small steps every day", "code review saves time"]


def mutate_word(rng, w):
    i = rng.randrange(len(w))
    return w[:i] + rng.choice("aeioustr") + w[i + 1:]


# ------------------------------------------------------------------------------------------- Strings Easy
@fam(T_ST, "Easy")
def st_count_vowels(rng):
    s = rng.choice(WORDS + SENTENCES)
    lang = rng.choice(["python", "c", "java", "cpp"])
    v = sum(1 for ch in s if ch in "aeiou")
    if lang == "python":
        code = f"s = \"{s}\"\ncount = 0\nfor ch in s:\n    if ch in \"aeiou\":\n        count += 1\nprint(count)\n"
    elif lang == "c":
        code = c_main(f"    const char *s = \"{s}\";\n    int count = 0;\n    for (int i = 0; s[i] != '\\0'; i++)\n        if (strchr(\"aeiou\", s[i])) count++;\n    printf(\"%d\\n\", count);", "#include <stdio.h>\n#include <string.h>")
    elif lang == "cpp":
        code = cpp_main(f"    string s = \"{s}\";\n    int count = 0;\n    for (char ch : s)\n        if (string(\"aeiou\").find(ch) != string::npos) count++;\n    cout << count << endl;", "#include <iostream>\n#include <string>\nusing namespace std;")
    else:
        code = java_main(f"        String s = \"{s}\";\n        int count = 0;\n        for (char ch : s.toCharArray())\n            if (\"aeiou\".indexOf(ch) >= 0) count++;\n        System.out.println(count);")
    return Candidate(T_ST, "Easy", "st_count_vowels", "Character counting", lang, "What does this program print?", code, str(v),
                     distinct_distractors(str(v), numeric_neighbours(v, rng, (1, 2, 3)) + [str(len(s))], rng),
                     f"The vowels in \"{s}\" are {', '.join(ch for ch in s if ch in 'aeiou')}, so the count is {v}.")


@fam(T_ST, "Easy")
def st_python_slicing(rng):
    s = rng.choice(WORDS)
    a, b = sorted(rng.sample(range(len(s) + 1), 2))
    step = rng.choice([1, 2, -1])
    if step == -1:
        expr, v = "s[::-1]", s[::-1]
        wrong = [s, s[1:][::-1], s[:-1][::-1], s[::-2]]
    elif step == 2:
        expr, v = f"s[{a}::2]", s[a::2]
        wrong = [s[a + 1::2], s[a:][:len(s[a:]) // 2], s[a::3], s[::2]]
    else:
        expr, v = f"s[{a}:{b}]", s[a:b]
        wrong = [s[a:b + 1], s[a + 1:b + 1], s[a - 1:b] if a else s[a:b + 2], s[a + 1:b]]
    code = f"s = \"{s}\"\nprint({expr})\n"
    # Empty slices would print a blank line — avoid
    if not v:
        v = "''"
        code = f"s = \"{s}\"\nprint(repr({expr}))\n"
        return None
    return Candidate(T_ST, "Easy", f"st_slicing_{step}", "String slicing", "python", "What does this Python code print?", code, v,
                     distinct_distractors(v, [w for w in wrong if w], rng, lambda: mutate_word(rng, v)),
                     f"{expr} on \"{s}\" gives \"{v}\" (the start index is included, the stop index excluded{', and step −1 walks backwards' if step == -1 else ''}).")


@fam(T_ST, "Easy")
def st_java_methods(rng):
    s = rng.choice([w for w in WORDS if len(w) >= 6])
    i = rng.randint(1, len(s) - 3)
    j = rng.randint(i + 1, len(s))
    ch = rng.choice(sorted(set(s)))
    code = java_main(f"        String s = \"{s}\";\n        System.out.println(s.substring({i}, {j}) + \" \" + s.indexOf('{ch}') + \" \" + s.length());")
    v = f"{s[i:j]} {s.index(ch)} {len(s)}"
    wrong = [f"{s[i:j + 1] if j < len(s) else s[i - 1:j]} {s.index(ch)} {len(s)}", f"{s[i:j]} {s.rindex(ch)} {len(s)}" if s.rindex(ch) != s.index(ch) else f"{s[i:j]} {s.index(ch) + 1} {len(s)}",
             f"{s[i:j]} {s.index(ch)} {len(s) - 1}", f"{s[i + 1:j + 1]} {s.index(ch) + 1} {len(s)}"]
    return Candidate(T_ST, "Easy", "st_java_methods", "String methods", "java", "What does this Java program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"substring({i}, {j}) returns characters at indices {i}…{j - 1} (\"{s[i:j]}\"), indexOf returns the first position of '{ch}' ({s.index(ch)}), and length() is {len(s)}.")


@fam(T_ST, "Easy")
def st_case_convert(rng):
    s = rng.choice(SENTENCES)
    lang = rng.choice(["python", "c", "cpp"])
    mode = rng.choice(["upper_first", "toggle_vowels"])
    if mode == "upper_first":
        v = " ".join(w[0].upper() + w[1:] for w in s.split())
        if lang == "python":
            code = f"s = \"{s}\"\nwords = s.split()\nprint(\" \".join(w[0].upper() + w[1:] for w in words))\n"
        elif lang == "c":
            code = c_main(f"    char s[] = \"{s}\";\n    for (int i = 0; s[i]; i++)\n        if (i == 0 || s[i - 1] == ' ') s[i] = toupper(s[i]);\n    printf(\"%s\\n\", s);", "#include <stdio.h>\n#include <ctype.h>")
        else:
            code = cpp_main(f"    string s = \"{s}\";\n    for (size_t i = 0; i < s.size(); i++)\n        if (i == 0 || s[i - 1] == ' ') s[i] = toupper(s[i]);\n    cout << s << endl;", "#include <iostream>\n#include <string>\n#include <cctype>\nusing namespace std;")
        wrong = [s.upper(), s.capitalize(), " ".join(w[:-1] + w[-1].upper() for w in s.split()), s.title().swapcase()]
        expl = "Every character at the start of the string or right after a space is converted to upper case."
    else:
        v = "".join(ch.upper() if ch in "aeiou" else ch for ch in s)
        if lang == "python":
            code = f"s = \"{s}\"\nout = \"\"\nfor ch in s:\n    out += ch.upper() if ch in \"aeiou\" else ch\nprint(out)\n"
        elif lang == "c":
            code = c_main(f"    char s[] = \"{s}\";\n    for (int i = 0; s[i]; i++)\n        if (strchr(\"aeiou\", s[i])) s[i] = toupper(s[i]);\n    printf(\"%s\\n\", s);", "#include <stdio.h>\n#include <ctype.h>\n#include <string.h>")
        else:
            code = cpp_main(f"    string s = \"{s}\";\n    for (char &ch : s)\n        if (string(\"aeiou\").find(ch) != string::npos) ch = toupper(ch);\n    cout << s << endl;", "#include <iostream>\n#include <string>\n#include <cctype>\nusing namespace std;")
        wrong = [s.upper(), "".join(ch.upper() if ch not in "aeiou " else ch for ch in s), s, "".join(ch.upper() if ch in "aeiou" else ch for ch in s[::-1])]
        expl = "Only the lower-case vowels are converted to upper case; every other character is copied unchanged."
    return Candidate(T_ST, "Easy", f"st_case_{mode}", "Character manipulation", lang, "What is the output?", code, v, distinct_distractors(v, wrong, rng), expl)


# ------------------------------------------------------------------------------------------- Strings Medium
@fam(T_ST, "Medium")
def st_palindrome_two_pointer(rng):
    w = rng.choice(WORDS)
    if rng.random() < 0.4 and w != w[::-1]:
        w = w + w[::-1][1:]
    lang = rng.choice(["python", "c", "java", "cpp"])
    i, j, steps = 0, len(w) - 1, 0
    ok = True
    while i < j:
        steps += 1
        if w[i] != w[j]:
            ok = False
            break
        i += 1
        j -= 1
    res = 1 if ok else 0
    body = f"int i = 0, j = len - 1, steps = 0, ok = 1;\nwhile (i < j) {{\n    steps++;\n    if (s[i] != s[j]) {{ ok = 0; break; }}\n    i++; j--;\n}}"
    if lang == "python":
        code = f"s = \"{w}\"\ni, j, steps, ok = 0, len(s) - 1, 0, 1\nwhile i < j:\n    steps += 1\n    if s[i] != s[j]:\n        ok = 0\n        break\n    i += 1\n    j -= 1\nprint(ok, steps)\n"
    elif lang == "c":
        code = c_main(f"    const char *s = \"{w}\";\n    int len = strlen(s);\n" + ind(body, 4) + "\n    printf(\"%d %d\\n\", ok, steps);", "#include <stdio.h>\n#include <string.h>")
    elif lang == "cpp":
        code = cpp_main(f"    string s = \"{w}\";\n    int len = s.size();\n" + ind(body, 4) + "\n    cout << ok << \" \" << steps << endl;", "#include <iostream>\n#include <string>\nusing namespace std;")
    else:
        code = java_main(f"        String str = \"{w}\";\n        char[] s = str.toCharArray();\n        int len = s.length;\n" + ind(body, 8) + "\n        System.out.println(ok + \" \" + steps);")
    v = f"{res} {steps}"
    wrong = [f"{1 - res} {steps}", f"{res} {steps + 1}", f"{res} {len(w) // 2 + 1}" if steps != len(w) // 2 + 1 else f"{res} {len(w)}", f"{1 - res} {len(w) // 2}"]
    return Candidate(T_ST, "Medium", "st_palindrome", "Palindrome check", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"The pointers compare characters from both ends of \"{w}\". {'All pairs match' if ok else 'A mismatch is found'} after {steps} comparison(s), so the output is {v}.")


@fam(T_ST, "Medium")
def st_reverse_words(rng):
    s = rng.choice(SENTENCES)
    mode = rng.choice(["order", "each"])
    lang = rng.choice(["python", "java"])
    if mode == "order":
        v = " ".join(s.split()[::-1])
        py = f"s = \"{s}\"\nprint(\" \".join(reversed(s.split())))\n"
        jv = f"        String[] w = \"{s}\".split(\" \");\n        StringBuilder sb = new StringBuilder();\n        for (int i = w.length - 1; i >= 0; i--) {{\n            sb.append(w[i]);\n            if (i > 0) sb.append(' ');\n        }}\n        System.out.println(sb);"
        wrong = [s[::-1], " ".join(w[::-1] for w in s.split()), " ".join(s.split()[1:] + s.split()[:1]), " ".join(sorted(s.split()))]
        expl = "The words are kept intact but their order is reversed."
    else:
        v = " ".join(w[::-1] for w in s.split())
        py = f"s = \"{s}\"\nprint(\" \".join(w[::-1] for w in s.split()))\n"
        jv = f"        String[] w = \"{s}\".split(\" \");\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < w.length; i++) {{\n            sb.append(new StringBuilder(w[i]).reverse());\n            if (i < w.length - 1) sb.append(' ');\n        }}\n        System.out.println(sb);"
        wrong = [s[::-1], " ".join(s.split()[::-1]), " ".join(w[::-1] for w in s.split()[::-1][::-1][1:] + s.split()[:1]), " ".join(w[1:] + w[0] for w in s.split())]
        expl = "Each word is reversed in place; the word order stays the same."
    code = py if lang == "python" else java_main(jv)
    return Candidate(T_ST, "Medium", f"st_reverse_words_{mode}", "Word manipulation", lang, "What is printed?", code, v, distinct_distractors(v, wrong, rng), expl)


@fam(T_ST, "Medium")
def st_rle(rng):
    letters = rng.sample("abcdxyz", 3)
    s = "".join(rng.choice(letters) * rng.randint(1, 4) for _ in range(rng.randint(4, 6)))
    out, i = [], 0
    while i < len(s):
        j = i
        while j < len(s) and s[j] == s[i]:
            j += 1
        out.append(f"{s[i]}{j - i}")
        i = j
    v = "".join(out)
    lang = rng.choice(["python", "c", "java"])
    if lang == "python":
        code = f"s = \"{s}\"\nout = \"\"\ni = 0\nwhile i < len(s):\n    j = i\n    while j < len(s) and s[j] == s[i]:\n        j += 1\n    out += s[i] + str(j - i)\n    i = j\nprint(out)\n"
    elif lang == "c":
        code = c_main(f"    const char *s = \"{s}\";\n    int n = strlen(s), i = 0;\n    while (i < n) {{\n        int j = i;\n        while (j < n && s[j] == s[i]) j++;\n        printf(\"%c%d\", s[i], j - i);\n        i = j;\n    }}\n    printf(\"\\n\");", "#include <stdio.h>\n#include <string.h>")
    else:
        code = java_main(f"        String s = \"{s}\";\n        StringBuilder out = new StringBuilder();\n        int i = 0;\n        while (i < s.length()) {{\n            int j = i;\n            while (j < s.length() && s.charAt(j) == s.charAt(i)) j++;\n            out.append(s.charAt(i)).append(j - i);\n            i = j;\n        }}\n        System.out.println(out);")
    from collections import Counter
    cnt = Counter(s)
    wrong = ["".join(f"{k}{cnt[k]}" for k in dict.fromkeys(s)), v.replace("1", ""), "".join(f"{p[0]}{int(p[1:]) + 1}" for p in out), "".join(f"{p[1:]}{p[0]}" for p in out)]
    return Candidate(T_ST, "Medium", "st_rle", "Run-length encoding", lang, "What is the output?", code, v, distinct_distractors(v, wrong, rng),
                     f"Each run of identical consecutive characters in \"{s}\" is written as the character followed by the run length: {v}.")


@fam(T_ST, "Medium")
def st_anagram_freq(rng):
    a = rng.choice([w for w in WORDS if len(w) >= 5])
    b = "".join(rng.sample(a, len(a))) if rng.random() < 0.5 else mutate_word(rng, "".join(rng.sample(a, len(a))))
    ok = sorted(a) == sorted(b)
    lang = rng.choice(["python", "c", "java"])
    diff = sum(abs(a.count(ch) - b.count(ch)) for ch in set(a + b))
    if lang == "python":
        code = f"a, b = \"{a}\", \"{b}\"\nfreq = [0] * 26\nfor ch in a:\n    freq[ord(ch) - ord('a')] += 1\nfor ch in b:\n    freq[ord(ch) - ord('a')] -= 1\nprint(sum(abs(x) for x in freq), all(x == 0 for x in freq))\n"
        v = f"{diff} {ok}"
        wrong = [f"{diff} {not ok}", f"{diff // 2 if diff else 2} {ok}", f"{diff + 2} {ok}", f"{0 if diff else 2} {not ok}"]
    else:
        body = f"int freq[26] = {{0}};\nfor (int i = 0; i < la; i++) freq[a[i] - 'a']++;\nfor (int i = 0; i < lb; i++) freq[b[i] - 'a']--;\nint d = 0, ok = 1;\nfor (int i = 0; i < 26; i++) {{\n    d += freq[i] < 0 ? -freq[i] : freq[i];\n    if (freq[i] != 0) ok = 0;\n}}"
        if lang == "c":
            code = c_main(f"    const char *a = \"{a}\", *b = \"{b}\";\n    int la = strlen(a), lb = strlen(b);\n" + ind(body, 4) + "\n    printf(\"%d %d\\n\", d, ok);", "#include <stdio.h>\n#include <string.h>")
        else:
            code = java_main(f"        char[] a = \"{a}\".toCharArray(), b = \"{b}\".toCharArray();\n        int la = a.length, lb = b.length;\n" + ind(body.replace("int freq[26] = {0};", "int[] freq = new int[26];"), 8) + "\n        System.out.println(d + \" \" + ok);")
        v = f"{diff} {int(ok)}"
        wrong = [f"{diff} {int(not ok)}", f"{diff // 2 if diff else 2} {int(ok)}", f"{diff + 2} {int(ok)}", f"{0 if diff else 2} {int(not ok)}"]
    return Candidate(T_ST, "Medium", "st_anagram_freq", "Frequency arrays and anagrams", lang, "What is the output?", code, v, distinct_distractors(v, wrong, rng),
                     f"freq counts letters of \"{a}\" up and of \"{b}\" down. The total absolute difference is {diff}, so the words {'are' if ok else 'are not'} anagrams.")


@fam(T_ST, "Medium")
def st_c_strcmp(rng):
    a = rng.choice(WORDS)
    b = rng.choice([mutate_word(rng, a), a[:-1], a + "s", rng.choice(WORDS)])
    if a == b:
        b = a + "x"
    sign = lambda x: (x > 0) - (x < 0)
    cmp = sign((a > b) - (a < b))
    lang = rng.choice(["c", "java", "cpp"])
    if lang == "c":
        code = c_main(f"    const char *a = \"{a}\", *b = \"{b}\";\n    int r = strcmp(a, b);\n    printf(\"%d %zu\\n\", (r > 0) - (r < 0), strlen(a) + strlen(b));", "#include <stdio.h>\n#include <string.h>")
    elif lang == "cpp":
        code = cpp_main(f"    string a = \"{a}\", b = \"{b}\";\n    int r = a.compare(b);\n    cout << (r > 0) - (r < 0) << \" \" << (a + b).size() << endl;", "#include <iostream>\n#include <string>\nusing namespace std;")
    else:
        code = java_main(f"        String a = \"{a}\", b = \"{b}\";\n        int r = a.compareTo(b);\n        System.out.println(Integer.signum(r) + \" \" + (a + b).length());")
    v = f"{cmp} {len(a) + len(b)}"
    wrong = [f"{-cmp} {len(a) + len(b)}", f"0 {len(a) + len(b)}", f"{cmp} {len(a) + len(b) - 1}", f"{-cmp} {max(len(a), len(b))}"]
    return Candidate(T_ST, "Medium", "st_compare", "Lexicographic comparison", lang, "What is printed?", code, v, distinct_distractors(v, wrong, rng),
                     f"Comparison is lexicographic, character by character: \"{a}\" comes {'after' if cmp > 0 else 'before'} \"{b}\", so the sign is {cmp}. The combined length is {len(a) + len(b)}.")


# ------------------------------------------------------------------------------------------- Strings Hard
@fam(T_ST, "Hard")
def st_kmp_prefix(rng):
    base = "".join(rng.choice("ab") for _ in range(rng.randint(3, 4)))
    s = (base * 3)[: rng.randint(7, 10)]
    if rng.random() < 0.4:
        s = s[:-1] + rng.choice("abc")
    pi = [0] * len(s)
    for i in range(1, len(s)):
        k = pi[i - 1]
        while k > 0 and s[i] != s[k]:
            k = pi[k - 1]
        if s[i] == s[k]:
            k += 1
        pi[i] = k
    lang = rng.choice(["python", "cpp", "java"])
    if lang == "python":
        code = f"s = \"{s}\"\npi = [0] * len(s)\nfor i in range(1, len(s)):\n    k = pi[i - 1]\n    while k > 0 and s[i] != s[k]:\n        k = pi[k - 1]\n    if s[i] == s[k]:\n        k += 1\n    pi[i] = k\nprint(*pi)\n"
    elif lang == "cpp":
        code = cpp_main(f"    string s = \"{s}\";\n    vector<int> pi(s.size(), 0);\n    for (size_t i = 1; i < s.size(); i++) {{\n        int k = pi[i - 1];\n        while (k > 0 && s[i] != s[k]) k = pi[k - 1];\n        if (s[i] == s[k]) k++;\n        pi[i] = k;\n    }}\n    for (size_t i = 0; i < pi.size(); i++) cout << pi[i] << (i + 1 < pi.size() ? \" \" : \"\\n\");", "#include <iostream>\n#include <string>\n#include <vector>\nusing namespace std;")
    else:
        code = java_main(f"        String s = \"{s}\";\n        int[] pi = new int[s.length()];\n        for (int i = 1; i < s.length(); i++) {{\n            int k = pi[i - 1];\n            while (k > 0 && s.charAt(i) != s.charAt(k)) k = pi[k - 1];\n            if (s.charAt(i) == s.charAt(k)) k++;\n            pi[i] = k;\n        }}\n        StringBuilder sb = new StringBuilder();\n        for (int x : pi) sb.append(x).append(' ');\n        System.out.println(sb.toString().trim());")
    v = " ".join(map(str, pi))
    naive = [max([L for L in range(i + 1) if s[:L] == s[i - L + 1:i + 1] and L <= i] or [0]) for i in range(len(s))]
    wrong = [" ".join(map(str, [0] + pi[:-1])), " ".join(map(str, [x + 1 if x else 0 for x in pi])), " ".join(map(str, naive[:-1] + [naive[-1] + 1])), " ".join(map(str, pi[:-2] + [pi[-1], pi[-2]]))]
    return Candidate(T_ST, "Hard", "st_kmp_prefix", "KMP prefix function", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"pi[i] is the length of the longest proper prefix of s[0..i] that is also a suffix of it. For \"{s}\" this gives {v}.")


@fam(T_ST, "Hard")
def st_longest_unique(rng):
    s = "".join(rng.choice("abcdef"[: rng.randint(3, 6)]) for _ in range(rng.randint(9, 13)))
    seen, left, best, bstart = {}, 0, 0, 0
    for r, ch in enumerate(s):
        if ch in seen and seen[ch] >= left:
            left = seen[ch] + 1
        seen[ch] = r
        if r - left + 1 > best:
            best, bstart = r - left + 1, left
    lang = rng.choice(["python", "java", "cpp"])
    if lang == "python":
        code = f"s = \"{s}\"\nlast = {{}}\nleft = best = start = 0\nfor r, ch in enumerate(s):\n    if ch in last and last[ch] >= left:\n        left = last[ch] + 1\n    last[ch] = r\n    if r - left + 1 > best:\n        best, start = r - left + 1, left\nprint(best, s[start:start + best])\n"
    elif lang == "java":
        code = java_main(f"        String s = \"{s}\";\n        int[] last = new int[128];\n        java.util.Arrays.fill(last, -1);\n        int left = 0, best = 0, start = 0;\n        for (int r = 0; r < s.length(); r++) {{\n            char ch = s.charAt(r);\n            if (last[ch] >= left) left = last[ch] + 1;\n            last[ch] = r;\n            if (r - left + 1 > best) {{ best = r - left + 1; start = left; }}\n        }}\n        System.out.println(best + \" \" + s.substring(start, start + best));")
    else:
        code = cpp_main(f"    string s = \"{s}\";\n    vector<int> last(128, -1);\n    int left = 0, best = 0, start = 0;\n    for (int r = 0; r < (int)s.size(); r++) {{\n        char ch = s[r];\n        if (last[ch] >= left) left = last[ch] + 1;\n        last[ch] = r;\n        if (r - left + 1 > best) {{ best = r - left + 1; start = left; }}\n    }}\n    cout << best << \" \" << s.substr(start, best) << endl;", "#include <iostream>\n#include <string>\n#include <vector>\nusing namespace std;")
    v = f"{best} {s[bstart:bstart + best]}"
    distinct = len(set(s))
    wrong = [f"{best + 1} {s[bstart:bstart + best + 1]}", f"{distinct} {''.join(dict.fromkeys(s))}", f"{best} {s[bstart + 1:bstart + best + 1]}", f"{best - 1} {s[bstart:bstart + best - 1]}"]
    return Candidate(T_ST, "Hard", "st_longest_unique", "Sliding window on strings", lang, "What is printed?", code, v, distinct_distractors(v, wrong, rng),
                     f"The window [left, r] never contains a repeated character; when a repeat appears, left jumps past its previous position. The first longest window is \"{s[bstart:bstart + best]}\" of length {best}.")


@fam(T_ST, "Hard")
def st_caesar_vigenere(rng):
    w = rng.choice(WORDS)
    mode = rng.choice(["caesar", "vigenere"])
    if mode == "caesar":
        k = rng.randint(3, 23)
        v = "".join(chr((ord(c) - 97 + k) % 26 + 97) for c in w)
        lang = rng.choice(["c", "java", "python"])
        if lang == "python":
            code = f"s, k = \"{w}\", {k}\nprint(\"\".join(chr((ord(c) - ord('a') + k) % 26 + ord('a')) for c in s))\n"
        elif lang == "c":
            code = c_main(f"    char s[] = \"{w}\";\n    int k = {k};\n    for (int i = 0; s[i]; i++)\n        s[i] = (s[i] - 'a' + k) % 26 + 'a';\n    printf(\"%s\\n\", s);")
        else:
            code = java_main(f"        char[] s = \"{w}\".toCharArray();\n        int k = {k};\n        for (int i = 0; i < s.length; i++)\n            s[i] = (char) ((s[i] - 'a' + k) % 26 + 'a');\n        System.out.println(new String(s));")
        wrong = ["".join(chr((ord(c) - 97 + k + 1) % 26 + 97) for c in w), "".join(chr((ord(c) - 97 - k) % 26 + 97) for c in w), "".join(chr((ord(c) - 97 + k) % 26 + 97) for c in w[::-1]), "".join(chr(ord(c) + k) if ord(c) + k <= 122 else c for c in w)]
        expl = f"Each letter is shifted {k} places forward, wrapping from z back to a: \"{w}\" → \"{v}\"."
    else:
        key = rng.choice(["key", "abc", "code", "dsa", "sgsu"])
        v = "".join(chr((ord(c) - 97 + ord(key[i % len(key)]) - 97) % 26 + 97) for i, c in enumerate(w))
        lang = "python"
        code = f"s, key = \"{w}\", \"{key}\"\nout = \"\"\nfor i, c in enumerate(s):\n    shift = ord(key[i % len(key)]) - ord('a')\n    out += chr((ord(c) - ord('a') + shift) % 26 + ord('a'))\nprint(out)\n"
        wrong = ["".join(chr((ord(c) - 97 + ord(key[(i + 1) % len(key)]) - 97) % 26 + 97) for i, c in enumerate(w)), "".join(chr((ord(c) - 97 - (ord(key[i % len(key)]) - 97)) % 26 + 97) for i, c in enumerate(w)),
                 "".join(chr((ord(c) - 97 + ord(key[0]) - 97) % 26 + 97) for c in w), "".join(chr((ord(c) - 97 + ord(key[i % len(key)]) - 96) % 26 + 97) for i, c in enumerate(w))]
        expl = f"Character i is shifted by the value of key[i mod {len(key)}] (a = 0, b = 1, …), giving \"{v}\"."
    return Candidate(T_ST, "Hard", f"st_cipher_{mode}", "Character arithmetic (ciphers)", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng), expl)


@fam(T_ST, "Hard")
def st_c_pointer_strings(rng):
    w = rng.choice([x for x in WORDS if len(x) >= 6])
    k = rng.randint(1, len(w) - 3)
    m = rng.randint(1, 3)
    code = c_main(f"    char s[] = \"{w}\";\n    char *p = s + {k};\n    *(p + {m}) = '\\0';\n    printf(\"%s %zu %c\\n\", p, strlen(s), *(s + {k - 1}));", "#include <stdio.h>\n#include <string.h>")
    cut = w[:k + m]
    v = f"{cut[k:]} {len(cut)} {w[k - 1]}"
    wrong = [f"{w[k:k + m + 1]} {len(cut)} {w[k - 1]}", f"{cut[k:]} {len(w)} {w[k - 1]}", f"{cut[k:]} {len(cut)} {w[k]}", f"{cut[k - 1:]} {len(cut) - 1} {w[k - 1]}"]
    return Candidate(T_ST, "Hard", "st_c_pointers", "C strings and pointers", "c", "What does this C program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"p points at index {k}. Writing '\\0' at p + {m} (index {k + m}) ends the string there, so s becomes \"{cut}\" (length {len(cut)}) and p prints \"{cut[k:]}\". s[{k - 1}] is '{w[k - 1]}'.")


# ------------------------------------------------------------------------------------------- Linked lists
PY_NODE = "class Node:\n    def __init__(self, val, nxt=None):\n        self.val = val\n        self.next = nxt\n\n\ndef build(values):\n    head = None\n    for v in reversed(values):\n        head = Node(v, head)\n    return head\n\n\ndef show(head):\n    out = []\n    while head:\n        out.append(str(head.val))\n        head = head.next\n    print(\" -> \".join(out) if out else \"empty\")\n\n\n"
C_NODE = ("#include <stdio.h>\n#include <stdlib.h>\n\nstruct Node {\n    int val;\n    struct Node *next;\n};\n\n"
          "struct Node *push(struct Node *head, int v) {\n    struct Node *n = malloc(sizeof *n);\n    n->val = v;\n    n->next = head;\n    return n;\n}\n\n")
JAVA_NODE = "    static class Node {\n        int val;\n        Node next;\n        Node(int v, Node n) { val = v; next = n; }\n    }\n\n"


def arrow(xs):
    return " -> ".join(map(str, xs)) if xs else "empty"


@fam(T_LL, "Easy")
def ll_traverse(rng):
    xs = [rng.randint(1, 30) for _ in range(rng.randint(4, 7))]
    mode = rng.choice(["sum", "count_even", "last"])
    lang = rng.choice(["python", "c", "java"])
    if mode == "sum":
        v = sum(xs); py_loop = "total = 0\nwhile cur:\n    total += cur.val\n    cur = cur.next\nprint(total)"; c_loop = "int total = 0;\nwhile (cur) {\n    total += cur->val;\n    cur = cur->next;\n}"; var = "total"
    elif mode == "count_even":
        v = sum(1 for x in xs if x % 2 == 0); py_loop = "c = 0\nwhile cur:\n    if cur.val % 2 == 0:\n        c += 1\n    cur = cur.next\nprint(c)"; c_loop = "int c = 0;\nwhile (cur) {\n    if (cur->val % 2 == 0) c++;\n    cur = cur->next;\n}"; var = "c"
    else:
        v = xs[-1]; py_loop = "while cur.next:\n    cur = cur.next\nprint(cur.val)"; c_loop = "while (cur->next) cur = cur->next;\nint last = cur->val;"; var = "last"
    if lang == "python":
        code = PY_NODE + f"head = build({py_list(xs)})\ncur = head\n" + py_loop + "\n"
    elif lang == "c":
        pushes = "".join(f"    head = push(head, {x});\n" for x in reversed(xs))
        code = C_NODE + "int main(void) {\n    struct Node *head = NULL;\n" + pushes + "    struct Node *cur = head;\n" + ind(c_loop, 4) + f"\n    printf(\"%d\\n\", {var});\n    return 0;\n}}\n"
    else:
        build = "        Node head = null;\n" + "".join(f"        head = new Node({x}, head);\n" for x in reversed(xs))
        code = java_main(build + "        Node cur = head;\n" + ind(c_loop.replace("->", ".").replace("while (cur)", "while (cur != null)").replace("while (cur.next)", "while (cur.next != null)"), 8) + f"\n        System.out.println({var});", JAVA_NODE)
    return Candidate(T_LL, "Easy", f"ll_traverse_{mode}", "Traversal", lang, "What does this program print?", code, str(v),
                     distinct_distractors(str(v), numeric_neighbours(v, rng, (1, 2, 3)) + [str(xs[0])], rng),
                     f"The loop walks the list {arrow(xs)} node by node until it reaches the end; the printed value is {v}.")


@fam(T_LL, "Easy")
def ll_insert_ops(rng):
    xs = [rng.randint(1, 9) for _ in range(rng.randint(3, 5))]
    a, b, c = rng.randint(10, 49), rng.randint(50, 99), rng.randint(1, 9)
    pos = rng.randint(1, len(xs) - 1)
    code = PY_NODE + (f"head = build({py_list(xs)})\nhead = Node({a}, head)          # insert at front\n"
                      f"cur = head\nwhile cur.next:\n    cur = cur.next\ncur.next = Node({b})             # insert at end\n"
                      f"cur = head\nfor _ in range({pos}):\n    cur = cur.next\ncur.next = Node({c}, cur.next)  # insert after position {pos}\nshow(head)\n")
    ys = [a] + xs + [b]
    ys.insert(pos + 1, c)
    v = arrow(ys)
    z1 = [a] + xs + [b]; z1.insert(pos, c)
    z2 = xs + [b]; z2.insert(pos, c); z2 = [a] + z2
    wrong = [arrow(z1), arrow([b] + xs + [a][:0] + [a]) if False else arrow(ys[::-1]), arrow([a] + xs + [c, b]), arrow(z2) if z2 != ys else arrow([a, c] + xs + [b])]
    return Candidate(T_LL, "Easy", "ll_insert_ops", "Insertion", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"{a} becomes the new head, {b} is linked after the last node, and {c} is linked after the node at position {pos} (0-based from the new head): {v}.")


@fam(T_LL, "Easy")
def ll_delete_value(rng):
    xs = [rng.randint(1, 9) for _ in range(rng.randint(5, 7))]
    t = rng.choice(xs)
    mode = rng.choice(["first", "all"])
    if mode == "first":
        ys = xs[:]; ys.remove(t)
        code = PY_NODE + f"head = build({py_list(xs)})\ntarget = {t}\nif head.val == target:\n    head = head.next\nelse:\n    cur = head\n    while cur.next and cur.next.val != target:\n        cur = cur.next\n    if cur.next:\n        cur.next = cur.next.next\nshow(head)\n"
        other = [x for x in xs if x != t]
        expl = f"Only the first node holding {t} is unlinked."
    else:
        ys = [x for x in xs if x != t]
        code = PY_NODE + f"head = build({py_list(xs)})\ntarget = {t}\ndummy = Node(0, head)\ncur = dummy\nwhile cur.next:\n    if cur.next.val == target:\n        cur.next = cur.next.next\n    else:\n        cur = cur.next\nshow(dummy.next)\n"
        other = xs[:]; other.remove(t)
        expl = f"With a dummy node in front, every node holding {t} is unlinked; cur only advances when nothing was removed."
    v = arrow(ys)
    wrong = [arrow(other), arrow(xs), arrow(ys[:-1]) if ys else "0", arrow([x for x in xs if x != t][::-1]) if len(ys) > 1 else arrow([t])]
    return Candidate(T_LL, "Easy", f"ll_delete_{mode}", "Deletion", "python", "What is the output?", code, v, distinct_distractors(v, wrong, rng), expl + f" Result: {v}.")


@fam(T_LL, "Medium")
def ll_reverse(rng):
    xs = [rng.randint(1, 30) for _ in range(rng.randint(4, 7))]
    mode = rng.choice(["full", "k_group"])
    lang = rng.choice(["python", "c", "java"]) if mode == "full" else "python"
    if mode == "full":
        ys = xs[::-1]
        if lang == "python":
            code = PY_NODE + f"head = build({py_list(xs)})\nprev = None\ncur = head\nwhile cur:\n    nxt = cur.next\n    cur.next = prev\n    prev = cur\n    cur = nxt\nshow(prev)\n"
        elif lang == "c":
            pushes = "".join(f"    head = push(head, {x});\n" for x in reversed(xs))
            code = C_NODE + "int main(void) {\n    struct Node *head = NULL;\n" + pushes + "    struct Node *prev = NULL, *cur = head;\n    while (cur) {\n        struct Node *nxt = cur->next;\n        cur->next = prev;\n        prev = cur;\n        cur = nxt;\n    }\n    for (cur = prev; cur; cur = cur->next)\n        printf(\"%d%s\", cur->val, cur->next ? \" -> \" : \"\\n\");\n    return 0;\n}\n"
        else:
            build = "        Node head = null;\n" + "".join(f"        head = new Node({x}, head);\n" for x in reversed(xs))
            code = java_main(build + "        Node prev = null, cur = head;\n        while (cur != null) {\n            Node nxt = cur.next;\n            cur.next = prev;\n            prev = cur;\n            cur = nxt;\n        }\n        StringBuilder sb = new StringBuilder();\n        for (cur = prev; cur != null; cur = cur.next)\n            sb.append(cur.val).append(cur.next != null ? \" -> \" : \"\");\n        System.out.println(sb);", JAVA_NODE)
        wrong = [arrow(xs), arrow(xs[1:][::-1] + xs[:1]) if False else arrow(xs[-1:] + xs[:-1]), arrow(xs[::-1][1:]), arrow(xs[::-1][:-1] + [xs[-1]])]
        expl = "Each node's next pointer is turned to point at the previous node; prev ends at the old tail, which is the new head."
    else:
        k = rng.choice([2, 3])
        ys = []
        for i in range(0, len(xs), k):
            g = xs[i:i + k]
            ys += g[::-1] if len(g) == k else g
        code = PY_NODE + f"def reverse_k(head, k):\n    # check that k nodes remain\n    cur, count = head, 0\n    while cur and count < k:\n        cur = cur.next\n        count += 1\n    if count < k:\n        return head\n    prev, cur = reverse_k(cur, k), head\n    for _ in range(k):\n        nxt = cur.next\n        cur.next = prev\n        prev = cur\n        cur = nxt\n    return prev\n\n\nshow(reverse_k(build({py_list(xs)}), {k}))\n"
        full = []
        for i in range(0, len(xs), k):
            full += xs[i:i + k][::-1]
        wrong = [arrow(full) if full != ys else arrow(xs[::-1]), arrow(xs[::-1]), arrow(xs), arrow(ys[1:] + ys[:1])]
        expl = f"Nodes are reversed in groups of {k}; a final group with fewer than {k} nodes is left as it is."
    v = arrow(ys)
    return Candidate(T_LL, "Medium", f"ll_reverse_{mode}", "Reversal", lang, "What does this program print?", code, v, distinct_distractors(v, wrong, rng), expl + f" Result: {v}.")


@fam(T_LL, "Medium")
def ll_middle_nth(rng):
    xs = [rng.randint(1, 50) for _ in range(rng.randint(5, 8))]
    mode = rng.choice(["middle", "nth_end"])
    if mode == "middle":
        v = xs[len(xs) // 2]
        code = PY_NODE + f"head = build({py_list(xs)})\nslow = fast = head\nwhile fast and fast.next:\n    slow = slow.next\n    fast = fast.next.next\nprint(slow.val)\n"
        wrong = [xs[(len(xs) - 1) // 2], xs[len(xs) // 2 + 1], xs[-1], xs[len(xs) // 2 - 1]]
        expl = f"fast moves two steps for each step of slow, so slow stops at index {len(xs) // 2} of the {len(xs)}-node list (the second middle when the length is even): {v}."
    else:
        n = rng.randint(1, len(xs))
        v = xs[-n]
        code = PY_NODE + f"head = build({py_list(xs)})\nlead = trail = head\nfor _ in range({n}):\n    lead = lead.next\nwhile lead:\n    lead = lead.next\n    trail = trail.next\nprint(trail.val)\n"
        wrong = [xs[-n - 1] if n < len(xs) else xs[1], xs[-n + 1] if n > 1 else xs[-2], xs[n - 1], xs[n] if n < len(xs) else xs[0]]
        expl = f"lead starts {n} nodes ahead; when it falls off the end, trail is the {n}-th node from the end: {v}."
    return Candidate(T_LL, "Medium", f"ll_{mode}", "Two-pointer techniques", "python", "What is printed?", code, str(v),
                     distinct_distractors(str(v), [str(x) for x in wrong] + [str(x) for x in xs], rng), expl)


@fam(T_LL, "Medium")
def ll_merge_sorted(rng):
    a = sorted(rng.sample(range(1, 40), rng.randint(3, 5)))
    b = sorted(rng.sample(range(1, 40), rng.randint(3, 5)))
    ys = sorted(a + b)
    lang = rng.choice(["python", "java"])
    if lang == "python":
        code = PY_NODE + f"def merge(a, b):\n    dummy = tail = Node(0)\n    while a and b:\n        if a.val <= b.val:\n            tail.next, a = a, a.next\n        else:\n            tail.next, b = b, b.next\n        tail = tail.next\n    tail.next = a or b\n    return dummy.next\n\n\nshow(merge(build({py_list(a)}), build({py_list(b)})))\n"
    else:
        ba = "        Node a = null;\n" + "".join(f"        a = new Node({x}, a);\n" for x in reversed(a))
        bb = "        Node b = null;\n" + "".join(f"        b = new Node({x}, b);\n" for x in reversed(b))
        code = java_main(ba + bb + "        Node dummy = new Node(0, null), tail = dummy;\n        while (a != null && b != null) {\n            if (a.val <= b.val) { tail.next = a; a = a.next; }\n            else { tail.next = b; b = b.next; }\n            tail = tail.next;\n        }\n        tail.next = (a != null) ? a : b;\n        StringBuilder sb = new StringBuilder();\n        for (Node c = dummy.next; c != null; c = c.next)\n            sb.append(c.val).append(c.next != null ? \" -> \" : \"\");\n        System.out.println(sb);", JAVA_NODE)
    v = arrow(ys)
    wrong = [arrow(a + b), arrow(sorted(set(a + b))) if len(set(a + b)) != len(a + b) else arrow(ys[::-1]), arrow([x for p in zip(a, b) for x in p] + a[len(b):] + b[len(a):]), arrow(ys[:-1])]
    return Candidate(T_LL, "Medium", "ll_merge_sorted", "Merging sorted lists", lang, "What is the output?", code, v, distinct_distractors(v, wrong, rng),
                     f"At each step the smaller head is linked to the tail; when one list runs out the remainder of the other is attached: {v}.")


@fam(T_LL, "Hard")
def ll_cycle(rng):
    n = rng.randint(5, 9)
    xs = rng.sample(range(10, 99), n)
    entry = rng.randint(0, n - 2)
    # Floyd: steps until meeting, then cycle entry value and cycle length
    code = PY_NODE + (f"nodes = [Node(v) for v in {py_list(xs)}]\nfor i in range(len(nodes) - 1):\n    nodes[i].next = nodes[i + 1]\nnodes[-1].next = nodes[{entry}]   # creates a cycle\n\n"
                      "slow = fast = nodes[0]\nwhile True:\n    slow = slow.next\n    fast = fast.next.next\n    if slow is fast:\n        break\nptr = nodes[0]\nwhile ptr is not slow:\n    ptr = ptr.next\n    slow = slow.next\nlength, cur = 1, ptr.next\nwhile cur is not ptr:\n    cur = cur.next\n    length += 1\nprint(ptr.val, length)\n")
    v = f"{xs[entry]} {n - entry}"
    wrong = [f"{xs[entry + 1]} {n - entry}", f"{xs[entry]} {n}", f"{xs[-1]} {n - entry}", f"{xs[entry]} {n - entry + 1}"]
    return Candidate(T_LL, "Hard", "ll_cycle_floyd", "Cycle detection (Floyd)", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"After the pointers meet inside the cycle, moving one pointer from the head and one from the meeting point at equal speed makes them meet at the cycle's entry, node {xs[entry]}. The cycle contains the {n - entry} nodes from index {entry} to the tail.")


@fam(T_LL, "Hard")
def ll_partition_oddeven(rng):
    xs = [rng.randint(1, 30) for _ in range(rng.randint(5, 8))]
    mode = rng.choice(["oddeven", "partition"])
    if mode == "oddeven":
        ys = xs[0::2] + xs[1::2]
        code = PY_NODE + f"head = build({py_list(xs)})\nodd, even = head, head.next\neven_head = even\nwhile even and even.next:\n    odd.next = even.next\n    odd = odd.next\n    even.next = odd.next\n    even = even.next\nodd.next = even_head\nshow(head)\n"
        wrong = [arrow(xs[1::2] + xs[0::2]), arrow([x for x in xs if x % 2] + [x for x in xs if x % 2 == 0]), arrow(xs), arrow(xs[0::2] + xs[1::2][::-1])]
        expl = "Nodes at odd positions (1st, 3rd, …) are linked together, followed by the nodes at even positions, each group in original order."
    else:
        p = rng.choice(xs)
        ys = [x for x in xs if x < p] + [x for x in xs if x >= p]
        code = PY_NODE + f"head = build({py_list(xs)})\nless = Node(0)\nmore = Node(0)\nl, m = less, more\nwhile head:\n    if head.val < {p}:\n        l.next = head\n        l = l.next\n    else:\n        m.next = head\n        m = m.next\n    head = head.next\nm.next = None\nl.next = more.next\nshow(less.next)\n"
        wrong = [arrow(sorted(xs)), arrow([x for x in xs if x <= p] + [x for x in xs if x > p]), arrow([x for x in xs if x >= p] + [x for x in xs if x < p]), arrow([x for x in xs if x < p][::-1] + [x for x in xs if x >= p])]
        expl = f"Nodes smaller than {p} go to the first chain and the rest to the second, preserving relative order; the chains are then joined."
    v = arrow(ys)
    return Candidate(T_LL, "Hard", f"ll_{mode}", "Re-linking nodes", "python", "What is printed?", code, v, distinct_distractors(v, wrong, rng), expl + f" Result: {v}.")


@fam(T_LL, "Hard")
def ll_doubly_ops(rng):
    xs = rng.sample(range(1, 60), rng.randint(4, 6))
    i = rng.randint(1, len(xs) - 2)
    k = rng.randint(61, 99)
    code = ("class DNode:\n    def __init__(self, val):\n        self.val = val\n        self.prev = self.next = None\n\n\n"
            f"nodes = [DNode(v) for v in {py_list(xs)}]\nfor a, b in zip(nodes, nodes[1:]):\n    a.next, b.prev = b, a\nhead, tail = nodes[0], nodes[-1]\n\n"
            f"# remove the node at index {i}\nx = nodes[{i}]\nx.prev.next = x.next\nx.next.prev = x.prev\n\n# insert {k} before the tail\nn = DNode({k})\nn.prev, n.next = tail.prev, tail\ntail.prev.next = n\ntail.prev = n\n\n"
            "fwd, cur = [], head\nwhile cur:\n    fwd.append(cur.val)\n    cur = cur.next\nback, cur = [], tail\nwhile cur:\n    back.append(cur.val)\n    cur = cur.prev\nprint(*fwd, \"|\", *back)\n")
    ys = xs[:i] + xs[i + 1:]
    ys.insert(len(ys) - 1, k)
    v = " ".join(map(str, ys)) + " | " + " ".join(map(str, ys[::-1]))
    zs = xs[:i] + xs[i + 1:] + [k]
    wrong = [" ".join(map(str, zs)) + " | " + " ".join(map(str, zs[::-1])), " ".join(map(str, ys)) + " | " + " ".join(map(str, xs[::-1])),
             " ".join(map(str, xs[:i] + [k] + xs[i + 1:])) + " | " + " ".join(map(str, (xs[:i] + [k] + xs[i + 1:])[::-1])), " ".join(map(str, ys)) + " | " + " ".join(map(str, ys))]
    return Candidate(T_LL, "Hard", "ll_doubly", "Doubly linked lists", "python", "What does this program print?", code, v, distinct_distractors(v, wrong, rng),
                     f"Removing index {i} relinks its neighbours in both directions; {k} is spliced in between the old second-last node and the tail. Forward and backward traversals agree: {v}.")
