"""Shared helpers for the coding question templates."""
from __future__ import annotations

import random
import re
from dataclasses import dataclass, field
from typing import Callable

LANG_LABEL = {"python": "Python", "c": "C", "cpp": "C++", "java": "Java"}
FENCE = {"python": "python", "c": "c", "cpp": "cpp", "java": "java"}


@dataclass
class Candidate:
    topic: str
    difficulty: str
    family: str  # template family id (used to keep variety)
    subtopic: str
    language: str | None  # None for questions without code
    stem: str  # question text without the code block
    code: str | None
    expected: str  # answer computed independently by the template (cross-checked with execution)
    distractors: list[str]
    explanation: str
    # For questions whose answer is not program output (e.g. "which fix is correct"), a checker
    # program per option: exactly the correct one must print `checker_pass`.
    option_programs: list[tuple[str, str]] | None = None
    checker_pass: str = "PASS"
    meta: dict = field(default_factory=dict)


def fmt_list(xs, sep=" "):
    return sep.join(str(x) for x in xs)


def c_array(xs):
    return "{" + ", ".join(str(x) for x in xs) + "}"


def py_list(xs):
    return "[" + ", ".join(str(x) for x in xs) + "]"


def distinct_distractors(correct: str, cands: list[str], rng: random.Random, fallback: Callable[[], str] | None = None, n: int = 3) -> list[str]:
    out: list[str] = []
    seen = {norm(correct)}
    for c in cands:
        c = str(c).strip()
        if c and norm(c) not in seen:
            out.append(c)
            seen.add(norm(c))
        if len(out) == n:
            return out
    tries = 0
    while len(out) < n and fallback and tries < 200:
        c = str(fallback()).strip()
        tries += 1
        if c and norm(c) not in seen:
            out.append(c)
            seen.add(norm(c))
    return out


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", str(s).strip().lower())


def numeric_neighbours(v: int, rng: random.Random, spread=(1, 2, 3, 4, 5, 10)):
    c = [v + d for d in spread] + [v - d for d in spread] + [v * 2, v // 2 if v else 1]
    rng.shuffle(c)
    return [str(x) for x in c]


def out_lines(s: str) -> str:
    """Program output as shown in options: lines joined with ' | ' when there are several."""
    lines = [l.rstrip() for l in s.strip("\n").split("\n")]
    return " | ".join(lines) if len(lines) > 1 else lines[0] if lines else ""


def registry():
    """Returns (FAMILIES, fam) for a topic module."""
    families: list = []

    def fam(topic, difficulty):
        def deco(fn):
            families.append((topic, difficulty, fn))
            return fn
        return deco

    return families, fam


def ind(s: str, k: int) -> str:
    return "\n".join((" " * k + l) if l else l for l in s.split("\n"))


def c_main(body: str, includes="#include <stdio.h>") -> str:
    return f"{includes}\n\nint main(void) {{\n{body}\n    return 0;\n}}\n"


def cpp_main(body: str, includes="#include <iostream>\nusing namespace std;") -> str:
    return f"{includes}\n\nint main() {{\n{body}\n    return 0;\n}}\n"


def java_main(body: str, extra="", imports="") -> str:
    head = f"{imports}\n\n" if imports else ""
    return f"{head}public class Main {{\n{extra}    public static void main(String[] args) {{\n{body}\n    }}\n}}\n"


def scalar_program(lang: str, setup_c: str, var: str, py_code: str | None = None, arr: list | None = None) -> str:
    """C-like body (statements using int array `a` if arr given) printing int `var`, in c/cpp/java;
    python uses py_code verbatim."""
    if lang == "python":
        return py_code
    if lang == "c":
        pre = f"    int a[] = {c_array(arr)};\n    int n = {len(arr)};\n" if arr is not None else ""
        return c_main(pre + ind(setup_c, 4) + f"\n    printf(\"%d\\n\", {var});")
    if lang == "cpp":
        pre = f"    int a[] = {c_array(arr)};\n    int n = {len(arr)};\n" if arr is not None else ""
        return cpp_main(pre + ind(setup_c, 4) + f"\n    cout << {var} << endl;")
    pre = f"        int[] a = {c_array(arr)};\n        int n = a.length;\n" if arr is not None else ""
    return java_main(pre + ind(setup_c, 8) + f"\n        System.out.println({var});")
