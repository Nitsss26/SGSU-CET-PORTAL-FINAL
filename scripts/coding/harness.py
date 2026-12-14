"""Compiles and runs code snippets in Python, C, C++ and Java, returning stdout.

Every coding question's answer is the real output of its program, produced here. Programs run
with a timeout in a temporary directory; nothing from the network is used.
"""
from __future__ import annotations

import hashlib
import os
import subprocess
import sys
import tempfile
from dataclasses import dataclass

TIMEOUT = 10
VERSIONS: dict[str, str] = {}


def _version(cmd: list[str]) -> str:
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
        return (out.stdout or out.stderr).strip().splitlines()[0]
    except Exception:  # pragma: no cover
        return "unknown"


def toolchain() -> dict[str, str]:
    if not VERSIONS:
        VERSIONS.update(
            python=sys.version.split()[0],
            c=_version(["gcc", "--version"]),
            cpp=_version(["g++", "--version"]),
            java=_version(["javac", "-version"]).replace("Picked up JAVA_TOOL_OPTIONS", "").strip() or _version(["java", "-version"]),
        )
    return VERSIONS


@dataclass
class RunResult:
    ok: bool
    stdout: str
    error: str = ""


def run(language: str, code: str) -> RunResult:
    env = {k: v for k, v in os.environ.items() if k != "JAVA_TOOL_OPTIONS"}
    with tempfile.TemporaryDirectory() as d:
        try:
            if language == "python":
                p = os.path.join(d, "main.py")
                open(p, "w").write(code)
                r = subprocess.run([sys.executable, "-I", p], capture_output=True, text=True, timeout=TIMEOUT, cwd=d, env=env)
            elif language in ("c", "cpp"):
                src = os.path.join(d, "main.c" if language == "c" else "main.cpp")
                exe = os.path.join(d, "main")
                open(src, "w").write(code)
                cc = ["gcc", "-std=c11", "-O0", "-Wall", "-Werror=implicit-function-declaration", src, "-o", exe, "-lm"] if language == "c" else ["g++", "-std=c++17", "-O0", src, "-o", exe]
                c = subprocess.run(cc, capture_output=True, text=True, timeout=60, env=env)
                if c.returncode != 0:
                    return RunResult(False, "", "compile: " + c.stderr[-800:])
                r = subprocess.run([exe], capture_output=True, text=True, timeout=TIMEOUT, cwd=d, env=env)
            elif language == "java":
                src = os.path.join(d, "Main.java")
                open(src, "w").write(code)
                c = subprocess.run(["javac", "-encoding", "UTF-8", src], capture_output=True, text=True, timeout=120, env=env)
                if c.returncode != 0:
                    return RunResult(False, "", "compile: " + c.stderr[-800:])
                r = subprocess.run(["java", "-cp", d, "Main"], capture_output=True, text=True, timeout=TIMEOUT, cwd=d, env=env)
            else:
                return RunResult(False, "", f"unknown language {language}")
        except subprocess.TimeoutExpired:
            return RunResult(False, "", "timeout")
        if r.returncode != 0:
            return RunResult(False, r.stdout, f"exit {r.returncode}: {r.stderr[-800:]}")
        return RunResult(True, r.stdout)


def code_hash(language: str, code: str) -> str:
    return hashlib.sha256(f"{language}\n{code}".encode()).hexdigest()
