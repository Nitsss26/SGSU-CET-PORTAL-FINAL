"""Builds the SGSU coding MCQ bank: every question is verified by executing its program.

Usage: python3 scripts/coding/build.py [--only TOPIC] [--dry]

For each question:
  1. a template produces the code, the question and an answer computed independently in Python;
  2. the program is compiled/run in its own language (Python, C, C++ or Java);
  3. the real output must equal the independently computed answer, the four options must be
     distinct, and exact or structural duplicates are rejected.
Only questions that pass every check are written, as verified, to
src/data/coding/sgsu_coding_verified.jsonl. A report with generated/verified/rejected counts is
written next to it.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import random
import re
import sys
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "topics"))

from common import FENCE, LANG_LABEL, Candidate, norm, out_lines  # noqa: E402
from harness import run, toolchain  # noqa: E402

import fundamentals  # noqa: E402

MODULES = [fundamentals]
for name in ["strings_lists", "stacks_sorting", "trees_graphs", "recursion_dp", "hashing_complexity"]:
    try:
        MODULES.append(__import__(name))
    except ModuleNotFoundError:
        pass

TARGET = {
    "Programming Fundamentals": 80,
    "Arrays": 100,
    "Strings": 90,
    "Linked Lists": 70,
    "Stacks & Queues": 70,
    "Sorting & Searching": 100,
    "Trees & Binary Search Trees": 90,
    "Graphs": 90,
    "Recursion & Backtracking": 70,
    "Dynamic Programming & Greedy": 80,
    "Hashing & Heaps": 80,
    "Complexity Analysis & Debugging": 80,
}
SPLIT = {"Easy": 0.3, "Medium": 0.4, "Hard": 0.3}
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "src", "data", "coding")


def cell_targets():
    out = {}
    for t, n in TARGET.items():
        e, m = round(n * 0.3), round(n * 0.4)
        out[(t, "Easy")], out[(t, "Medium")], out[(t, "Hard")] = e, m, n - e - m
    return out


def structure_key(c: Candidate) -> str:
    """Code/stem with literals removed: same structure + same answer = near-duplicate."""
    body = (c.stem + "\n" + (c.code or "")).lower()
    body = re.sub(r"\d+", "#", body)
    body = re.sub(r"\s+", " ", body)
    return hashlib.sha1(f"{c.family}|{body}|{norm(c.expected)}".encode()).hexdigest()


def content_hash(c: Candidate) -> str:
    return hashlib.sha256(f"{c.language}|{norm(c.stem)}|{(c.code or '').strip()}".encode()).hexdigest()


def clean_output(s: str) -> str:
    return out_lines("\n".join(l.rstrip() for l in s.replace("\r\n", "\n").split("\n")))


def verify(c: Candidate):
    """Returns (ok, reason)."""
    opts = [c.expected] + c.distractors
    if len(c.distractors) != 3:
        return False, "fewer than four options"
    if len({norm(o) for o in opts}) != 4:
        return False, "options not distinct"
    if any(not str(o).strip() for o in opts):
        return False, "empty option"
    # The importer reads these tokens as "no value", so an option must never be exactly one of them.
    if any(norm(o) in {"none", "null", "nan", "undefined", "n/a", "na"} for o in opts):
        return False, "option is a null token"
    if c.option_programs:
        passing = []
        for i, (lang, prog) in enumerate(c.option_programs):
            r = run(lang, prog)
            if r.ok and r.stdout.strip() == c.checker_pass:
                passing.append(i)
        if passing != [0]:
            return False, f"fix check: passing options {passing}"
        if c.code:
            r = run(c.language, c.code)
            if not r.ok:
                return False, "reference program failed: " + r.error[:200]
        return True, ""
    if not c.code or not c.language:
        return False, "no program to verify"
    r = run(c.language, c.code)
    if not r.ok:
        return False, "execution failed: " + r.error[:300]
    got = clean_output(r.stdout)
    if re.sub(r"\s+", " ", got.strip()) != re.sub(r"\s+", " ", str(c.expected).strip()):
        return False, f"output mismatch: program printed {got!r}, template expected {c.expected!r}"
    return True, ""


def main():
    only = None
    if "--only" in sys.argv:
        only = sys.argv[sys.argv.index("--only") + 1]
    dry = "--dry" in sys.argv
    families = defaultdict(list)
    for m in MODULES:
        for topic, diff, fn in m.FAMILIES:
            families[(topic, diff)].append(fn)
    targets = cell_targets()
    report = {"generated": 0, "verified": 0, "rejected": 0, "duplicates": 0, "rejections": Counter(), "cells": {}}
    selected: list[tuple[Candidate, dict]] = []
    seen_hash: set[str] = set()
    seen_struct: set[str] = set()
    t0 = time.time()

    for (topic, diff), need in targets.items():
        if only and topic != only:
            continue
        fams = families.get((topic, diff), [])
        if not fams:
            report["cells"][f"{topic} / {diff}"] = {"target": need, "verified": 0, "note": "no templates"}
            continue
        rng = random.Random(f"sgsu-coding|{topic}|{diff}")
        cap = math.ceil(need / len(fams)) + 3
        per_family = Counter()
        cands: list[Candidate] = []
        attempts = 0
        # Generate ~1.6x what is needed, round-robin over families for variety.
        while len(cands) < need * 1.6 and attempts < need * 60:
            attempts += 1
            fn = fams[attempts % len(fams)]
            if per_family[fn.__name__] >= cap * 1.6:
                if all(per_family[f.__name__] >= cap * 1.6 for f in fams):
                    break
                continue
            try:
                c = fn(rng)
            except Exception as e:  # template bug: count and continue
                report["rejections"][f"template error {fn.__name__}: {type(e).__name__}"] += 1
                continue
            if c is None:
                continue
            report["generated"] += 1
            h, sk = content_hash(c), structure_key(c)
            if h in seen_hash or sk in seen_struct:
                report["duplicates"] += 1
                continue
            seen_hash.add(h)
            seen_struct.add(sk)
            per_family[fn.__name__] += 1
            cands.append(c)
        with ThreadPoolExecutor(max_workers=12) as ex:
            results = list(ex.map(verify, cands))
        ok = []
        for c, (good, why) in zip(cands, results):
            if good:
                ok.append(c)
            else:
                report["rejected"] += 1
                report["rejections"][why.split(":")[0]] += 1
                if os.environ.get("VERBOSE"):
                    print(f"  REJECT {c.family}: {why}")
        # Balanced pick across families.
        by_fam = defaultdict(list)
        for c in ok:
            by_fam[c.family.split("_")[0] + "_" + c.family.split("_")[1] if c.family.count("_") > 1 else c.family].append(c)
        pick: list[Candidate] = []
        pools = list(by_fam.values())
        i = 0
        while len(pick) < need and any(pools):
            pool = pools[i % len(pools)]
            if pool:
                pick.append(pool.pop(0))
            i += 1
        report["verified"] += len(ok)
        report["cells"][f"{topic} / {diff}"] = {"target": need, "candidates": len(cands), "verified": len(ok), "selected": len(pick), "families": len(fams)}
        print(f"{topic:32s} {diff:6s} target {need:3d}  candidates {len(cands):3d}  verified {len(ok):3d}  selected {len(pick):3d}  ({time.time() - t0:.0f}s)")
        for c in pick:
            selected.append((c, {}))

    if dry:
        print(json.dumps({k: v for k, v in report.items() if k != "rejections"}, indent=1, default=str))
        print(report["rejections"].most_common(20))
        return

    os.makedirs(OUT_DIR, exist_ok=True)
    tc = toolchain()
    stamp = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    counters = Counter()
    lines = []
    order_rng = random.Random("sgsu-coding-options")
    for c, _ in selected:
        counters["n"] += 1
        qid = f"SGSU-CD-{counters['n']:04d}"
        opts = [c.expected] + c.distractors
        perm = list(range(4))
        order_rng.shuffle(perm)
        shown = [opts[p] for p in perm]
        correct = perm.index(0) + 1
        text = c.stem
        if c.code:
            text += f"\n\n```{FENCE[c.language]}\n{c.code.rstrip()}\n```"
        lines.append({
            "question_id": qid,
            "question": text,
            "question_images": [],
            "option_1": shown[0], "option_2": shown[1], "option_3": shown[2], "option_4": shown[3],
            "correct_option": correct,
            "numerical_answer": None,
            "solution": c.explanation,
            "solution_images": [],
            "subject": "Coding",
            "topic": c.topic,
            "subtopic": c.subtopic,
            "difficulty": c.difficulty,
            "question_type": "single_correct",
            "has_image": False,
            "language": c.language or "",
            "marks": 4,
            "negative_marks": 1,
            "exam": "SGSU Coding Assessment",
            "source_paper": "SGSU Coding Question Generator v1 (answers verified by executing the code)",
            "license": "Original work of SGSU (generated and verified in-house)",
            "verification": {
                "method": c.meta.get("method", "code_execution"),
                "language": c.language,
                "toolchain": tc.get(c.language or "python"),
                "verified_at": stamp,
                "expected_output": c.expected,
            },
        })
    path = os.path.join(OUT_DIR, "sgsu_coding_verified.jsonl")
    with open(path, "w") as f:
        for l in lines:
            f.write(json.dumps(l, ensure_ascii=False) + "\n")
    by_topic = Counter(l["topic"] for l in lines)
    by_diff = Counter(l["difficulty"] for l in lines)
    by_lang = Counter(l["language"] for l in lines)
    rep = {
        "generated_at": stamp,
        "toolchain": tc,
        "candidates_generated": report["generated"],
        "duplicates_rejected": report["duplicates"],
        "failed_verification": report["rejected"],
        "verified_and_written": len(lines),
        "by_topic": by_topic,
        "by_difficulty": by_diff,
        "by_language": by_lang,
        "cells": report["cells"],
        "rejection_reasons": dict(report["rejections"]),
    }
    os.makedirs(os.path.join(ROOT, "docs"), exist_ok=True)
    with open(os.path.join(ROOT, "docs", "CODING_BANK_REPORT.json"), "w") as f:
        json.dump(rep, f, indent=2, default=dict)
    print(f"\nWrote {len(lines)} verified questions to {path}")
    print("By difficulty:", dict(by_diff))
    print("By language:", dict(by_lang))


if __name__ == "__main__":
    main()
