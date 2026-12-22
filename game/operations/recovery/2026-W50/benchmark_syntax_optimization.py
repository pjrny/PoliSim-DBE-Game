#!/usr/bin/env python3
"""Verify and benchmark batched diagnostic syntax checks without editing production source."""
from __future__ import annotations

import ctypes
from ctypes import wintypes
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import shutil
import statistics
import subprocess
import time

WORKSPACE = Path(__file__).resolve().parent
REPO = WORKSPACE / "repo"
GAME = REPO / "game"
OBS = GAME / "observatory"
OUT = GAME / "calibration" / "2026-W50" / "optimization"
NODE = shutil.which("node") or "node"
NODE_EXECUTABLE = subprocess.run(
    [NODE, "-p", "process.execPath"], capture_output=True, text=True, check=True,
).stdout.strip()
CHECKER = WORKSPACE / "batch_syntax_check.js"
ITERATIONS = 5


class PROCESS_MEMORY_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("cb", wintypes.DWORD),
        ("PageFaultCount", wintypes.DWORD),
        ("PeakWorkingSetSize", ctypes.c_size_t),
        ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
        ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t),
        ("PeakPagefileUsage", ctypes.c_size_t),
    ]


def utc_now():
    return dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z")


def write_json(path: Path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2) + "\n", encoding="utf-8")


def sha256(path: Path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def production_inventory():
    return sorted(set(
        list(GAME.glob("*.js")) + list((GAME / "js").glob("*.js")) +
        list(OBS.glob("*.js")) + list((OBS / "lib").glob("*.js")) +
        list((OBS / "tests").glob("*.js")) + list((GAME / "scripts").glob("*.js"))
    ))


def baseline(files: list[Path]):
    started = time.perf_counter()
    results = []
    for file in files:
        completed = subprocess.run(
            [NODE, "--check", str(file)], cwd=GAME,
            capture_output=True, text=True, check=False, timeout=30,
        )
        results.append({
            "path": str(file.resolve()),
            "status": "passed" if completed.returncode == 0 else "failed",
            "exit_code": completed.returncode,
            "diagnostic": (completed.stdout + completed.stderr).strip(),
        })
    return time.perf_counter() - started, results


def optimized(files_path: Path, output: Path):
    started = time.perf_counter()
    completed = subprocess.run(
        [NODE, str(CHECKER), "--files", str(files_path), "--output", str(output)],
        cwd=GAME, capture_output=True, text=True, check=False, timeout=120,
    )
    elapsed = time.perf_counter() - started
    if not output.is_file():
        raise RuntimeError("Optimized checker produced no report: " + completed.stdout + completed.stderr)
    return elapsed, json.loads(output.read_text(encoding="utf-8")), completed


def statuses(results):
    return {str(Path(row["path"]).resolve()): row["status"] for row in results}


def summarize(values):
    return {
        "n": len(values),
        "mean_seconds": statistics.mean(values),
        "median_seconds": statistics.median(values),
        "min_seconds": min(values),
        "max_seconds": max(values),
        "stdev_seconds": statistics.stdev(values) if len(values) > 1 else 0,
    }


def peak_working_set(argv):
    """Sample one Windows child process; return None where unsupported."""
    if os.name != "nt":
        return None
    psapi = ctypes.windll.psapi
    get_memory = psapi.GetProcessMemoryInfo
    get_memory.argtypes = [wintypes.HANDLE, ctypes.POINTER(PROCESS_MEMORY_COUNTERS), wintypes.DWORD]
    get_memory.restype = wintypes.BOOL
    process = subprocess.Popen(argv, cwd=GAME, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    peak = 0
    samples = 0
    try:
        while process.poll() is None:
            counters = PROCESS_MEMORY_COUNTERS()
            counters.cb = ctypes.sizeof(counters)
            if get_memory(process._handle, ctypes.byref(counters), counters.cb):
                peak = max(peak, counters.PeakWorkingSetSize)
                samples += 1
            time.sleep(0.001)
        output = process.communicate(timeout=30)[0]
        counters = PROCESS_MEMORY_COUNTERS()
        counters.cb = ctypes.sizeof(counters)
        if get_memory(process._handle, ctypes.byref(counters), counters.cb):
            peak = max(peak, counters.PeakWorkingSetSize)
            samples += 1
    finally:
        if process.poll() is None:
            process.kill()
            process.communicate()
    return {
        "peak_working_set_bytes": peak,
        "samples": samples,
        "exit_code": process.returncode,
        "output_tail": output[-1000:],
        "method": "Windows GetProcessMemoryInfo sampled at approximately 1 ms; one process only, not total system memory.",
    }


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    fixtures = OUT / "fixtures"
    fixtures.mkdir(exist_ok=True)
    invalid = fixtures / "invalid-syntax.js"
    invalid.write_text("const = ;\n", encoding="utf-8")
    shebang = fixtures / "valid-shebang.js"
    shebang.write_text("#!/usr/bin/env node\nconst valid = true;\n", encoding="utf-8")
    production = production_inventory()
    files = production + [shebang, invalid]
    files_path = OUT / "syntax-inventory.json"
    write_json(files_path, {
        "schema_version": "1.0.0",
        "production_file_count": len(production),
        "negative_and_shebang_controls": [str(shebang), str(invalid)],
        "files": [str(file) for file in files],
    })

    baseline_seconds, baseline_results = baseline(files)
    write_json(OUT / "baseline-equivalence.json", {
        "method": "One node --check child process per file",
        "elapsed_seconds": baseline_seconds,
        "results": baseline_results,
    })
    optimized_seconds, optimized_report, optimized_process = optimized(files_path, OUT / "optimized-equivalence.json")
    baseline_map = statuses(baseline_results)
    optimized_map = statuses(optimized_report["results"])
    mismatches = [
        {"path": file, "baseline": baseline_map.get(file), "optimized": optimized_map.get(file)}
        for file in sorted(set(baseline_map) | set(optimized_map))
        if baseline_map.get(file) != optimized_map.get(file)
    ]
    expected_controls = {
        "valid_shebang_passed": baseline_map[str(shebang)] == optimized_map[str(shebang)] == "passed",
        "invalid_syntax_failed_in_both": baseline_map[str(invalid)] == optimized_map[str(invalid)] == "failed",
    }
    equivalent = not mismatches and len(baseline_map) == len(files) and len(optimized_map) == len(files) and all(expected_controls.values())

    measurements = []
    for iteration in range(1, ITERATIONS + 1):
        order = ("baseline", "optimized") if iteration % 2 else ("optimized", "baseline")
        row = {"iteration": iteration, "order": order}
        for method in order:
            if method == "baseline":
                elapsed, results = baseline(files)
                if statuses(results) != baseline_map:
                    raise RuntimeError(f"Baseline status drift in iteration {iteration}")
                row["baseline_seconds"] = elapsed
            else:
                elapsed, report, _ = optimized(files_path, OUT / f"optimized-iteration-{iteration}.json")
                if statuses(report["results"]) != baseline_map:
                    raise RuntimeError(f"Optimized status drift in iteration {iteration}")
                row["optimized_seconds"] = elapsed
                row["optimized_internal_parse_seconds"] = report["elapsedMilliseconds"] / 1000
                row["optimized_max_rss_kilobytes"] = report["maxRssKilobytes"]
        row["speedup"] = row["baseline_seconds"] / row["optimized_seconds"]
        measurements.append(row)
        print(json.dumps(row), flush=True)

    baseline_values = [row["baseline_seconds"] for row in measurements]
    optimized_values = [row["optimized_seconds"] for row in measurements]
    baseline_memory = peak_working_set([NODE_EXECUTABLE, "--check", str(production[0])])
    optimized_memory = peak_working_set([NODE_EXECUTABLE, str(CHECKER), "--files", str(files_path), "--output", str(OUT / "optimized-memory-sample.json")])
    summary = {
        "baseline": summarize(baseline_values),
        "optimized": summarize(optimized_values),
        "mean_speedup": statistics.mean(baseline_values) / statistics.mean(optimized_values),
        "mean_seconds_saved_per_daily_run": statistics.mean(baseline_values) - statistics.mean(optimized_values),
        "mean_percent_runtime_reduction": 100 * (1 - statistics.mean(optimized_values) / statistics.mean(baseline_values)),
    }
    result = {
        "schema_version": "1.0.0",
        "generated_at": utc_now(),
        "scope": "Diagnostic syntax-check orchestration only; no simulator mechanics or coefficients.",
        "node": subprocess.run([NODE, "--version"], capture_output=True, text=True, check=True).stdout.strip(),
        "production_file_count": len(production),
        "equivalence": {
            "identical_pass_fail": equivalent,
            "mismatches": mismatches,
            "controls": expected_controls,
            "comparison": "Normalized absolute path plus passed/failed status; diagnostic wording is not required to match.",
        },
        "equivalence_initial_seconds": {"baseline": baseline_seconds, "optimized": optimized_seconds},
        "optimized_equivalence_exit_code": optimized_process.returncode,
        "benchmark": {"iterations": ITERATIONS, "alternating_order": True, "measurements": measurements, "summary": summary},
        "memory": {
            "measured_node_executable": NODE_EXECUTABLE,
            "baseline_single_file_process": baseline_memory,
            "optimized_batch_process": optimized_memory,
            "optimized_max_rss_kilobytes_by_iteration": [row["optimized_max_rss_kilobytes"] for row in measurements],
            "comparability_note": "Baseline memory is one representative single-file parser process, not the sum of all sequential parser processes. Optimized RSS and working-set metrics use different definitions and are reported without claiming a like-for-like memory reduction.",
        },
        "checker": {"path": str(CHECKER), "sha256": sha256(CHECKER)},
        "integration_decision": "integrate" if equivalent and summary["mean_speedup"] > 1 else "no_change",
        "limitations": [
            "The optimized parser targets the current CommonJS .js inventory; it is not a general ECMAScript-module validator.",
            "Wall timings include process startup and disk reads and vary with cache and machine load.",
            "Syntax equivalence does not establish runtime correctness, empirical validity, or release readiness.",
        ],
    }
    write_json(OUT / "results.json", result)
    print(json.dumps({"equivalent": equivalent, "summary": summary, "decision": result["integration_decision"]}, indent=2), flush=True)
    if not equivalent:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
