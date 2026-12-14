"""Independent re-check of the shipped coding bank: re-extracts each program from the question
text, runs it, and confirms the marked correct option equals the real output."""
import json, os, re, sys
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from harness import run  # noqa: E402

PATH = os.path.join(os.path.dirname(__file__), "..", "..", "src", "data", "coding", "sgsu_coding_verified.jsonl")
LANG = {"python": "python", "c": "c", "cpp": "cpp", "java": "java"}


def check(rec):
    if rec["verification"]["method"] != "code_execution":
        return None
    m = re.search(r"```(\w+)\n(.*)\n```", rec["question"], re.S)
    r = run(LANG[m.group(1)], m.group(2) + "\n")
    lines = [l.rstrip() for l in r.stdout.strip("\n").split("\n")]
    out = " | ".join(lines) if len(lines) > 1 else lines[0]
    want = rec[f"option_{rec['correct_option']}"]
    ok = r.ok and re.sub(r"\s+", " ", out.strip()) == re.sub(r"\s+", " ", want.strip())
    return None if ok else (rec["question_id"], out[:80], want[:80])


recs = [json.loads(l) for l in open(PATH)]
with ThreadPoolExecutor(12) as ex:
    bad = [b for b in ex.map(check, recs) if b]
ids = [r["question_id"] for r in recs]
opts_ok = all(len({r[f"option_{i}"].strip().lower() for i in range(1, 5)}) == 4 for r in recs)
print(f"records={len(recs)} unique_ids={len(set(ids))} distinct_options={opts_ok} mismatches={len(bad)}")
for b in bad[:10]:
    print(b)
sys.exit(1 if bad or not opts_ok or len(set(ids)) != len(recs) else 0)
