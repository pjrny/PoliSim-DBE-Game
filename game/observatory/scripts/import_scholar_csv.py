#!/usr/bin/env python3
"""Import scholarly discovery CSVs as pending-review records, never reviewed evidence."""
import argparse
import ast
import csv
import datetime as dt
import hashlib
import json
from pathlib import Path

DOMAIN_MAP = {
    "debt": (["macro_fiscal"], ["tax", "infra"], ["debt_credit"]),
    "tax": (["macro_fiscal", "income_distribution"], ["tax", "lvt"], ["debt_credit", "wealth_gap"]),
    "voting": (["electoral_behavior", "political_psychology"], ["democracy", "media"], ["institutional_trust", "polarization"]),
    "housing": (["social_policy"], ["housing", "welfare", "ubi"], ["wealth_gap", "demographics"]),
    "drugs": (["social_policy", "law_institutions"], ["drug", "mental_health", "law"], ["rule_of_law", "institutional_trust"]),
    "china": (["international_system", "macro_fiscal"], ["tax", "infra", "tariffs"], ["debt_credit", "governance", "trade_balance"]),
}

def stable_id(prefix, value):
    return prefix + "-" + hashlib.sha1(value.strip().lower().encode("utf-8")).hexdigest()[:12]

def as_int(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return None

def parse_links(value):
    if not value:
        return []
    try:
        parsed = ast.literal_eval(value)
        return [str(x) for x in parsed] if isinstance(parsed, list) else []
    except (ValueError, SyntaxError):
        return []

def convert(path, source_file, observed_on):
    domain = path.stem
    pillars, acts, determinants = DOMAIN_MAP.get(domain, (["policy_evaluation"], [], []))
    geography = ["China"] if domain == "china" else ["United States"]
    with path.open(encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle))
    records = []
    for row in rows:
        title = (row.get("title") or "").strip()
        if not title:
            continue
        url = (row.get("url") or "").strip() or None
        rid = stable_id("discovery", row.get("result_id") or title + "|" + str(row.get("year") or ""))
        records.append({
            "id": rid,
            "title": title,
            "authors": (row.get("authors") or "Unknown").strip(),
            "year": as_int(row.get("year")),
            "type": "paper",
            "evidenceClass": "discovery",
            "domain": domain,
            "status": "pending_review",
            "venue": (row.get("publication_info") or "").strip() or None,
            "doi": None,
            "url": url,
            "verificationUrl": None,
            "abstractSnippet": (row.get("abstract") or "").strip() or None,
            "pdfLinks": parse_links(row.get("pdf_links")),
            "relevance": "Search-discovered candidate; bibliographic identity, full text, methods and mapping still require review.",
            "cautions": ["Do not infer a causal coefficient from this metadata or abstract snippet.", "Citation count is mutable discovery metadata, not evidence quality."],
            "tags": {
                "pillars": pillars,
                "metrics": [],
                "determinants": determinants,
                "voterBlocs": [],
                "acts": acts,
                "decisions": [],
                "downstreamEffects": [],
                "geography": geography,
                "methods": []
            },
            "quality": {k: None for k in ["provenance", "methodologicalQuality", "dataQuality", "relevance", "independence", "transportability"]},
            "review": {"bibliographic": False, "methodology": False, "mapping": False, "coefficientExtraction": "prohibited"},
            "discovery": {
                "provider": "scholar",
                "sourceFile": source_file,
                "resultId": row.get("result_id") or None,
                "observedOn": observed_on,
                "citationsAtDiscovery": as_int(row.get("citations")),
                "searchTime": row.get("search_time") or None
            }
        })
    return records

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("inputs", nargs="+", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--observed-on", default=dt.date.today().isoformat())
    args = parser.parse_args()
    records = []
    for source in args.inputs:
        files = sorted(source.glob("*.csv")) if source.is_dir() else [source]
        for path in files:
            records.extend(convert(path, str(path), args.observed_on))
    unique = {record["id"]: record for record in records}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(sorted(unique.values(), key=lambda r: (r["domain"], -(r["year"] or 0), r["title"])), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Imported {len(unique)} pending-review discovery records into {args.output}")

if __name__ == "__main__":
    main()
