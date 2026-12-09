#!/usr/bin/env python3
"""Deterministic, narrowing scholarly discovery collector.

All online results remain pending_review. This collector never edits simulation files,
extracts coefficients, or promotes candidates. Crossref is a metadata provider, not an
automatic bibliographic verifier. Relevance screening controls research yield only; it
is not methodological review or evidence approval.
"""
import argparse
import datetime as dt
import hashlib
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
USER_AGENT = "PoliSimEvidenceObservatory/0.1 (research metadata collector)"
METHOD_TERMS = {
    "model", "theory", "identity", "accounting", "dynamics", "mechanism",
    "causal", "experiment", "experimental", "quasi-experimental", "identification",
    "regression", "discontinuity", "difference-in-differences", "systematic review",
    "meta-analysis", "official", "dataset", "measurement", "survey", "replication",
    "robustness", "calibration", "validation", "synthesis", "incidence", "elasticity"
}
STOPWORDS = {
    "a", "an", "and", "as", "at", "by", "for", "from", "in", "into", "of", "on",
    "or", "the", "to", "with", "research", "study", "studies", "evidence", "paper",
    "foundational", "original", "effects", "effect", "outcomes", "policy", "policies",
    "economic", "general", "review"
}


def normalize_title(value):
    return re.sub(r"[^a-z0-9]+", " ", (value or "").lower()).strip()


def normalize_doi(value):
    value = (value or "").strip().lower()
    value = re.sub(r"^https?://(?:dx\.)?doi\.org/", "", value)
    return value or None


def record_keys(record):
    keys = set()
    doi = normalize_doi(record.get("doi"))
    if doi:
        keys.add("doi:" + doi)
    title = normalize_title(record.get("title"))
    year = record.get("year")
    if title and year:
        keys.add(f"title-year:{title}|{year}")
    return keys


def stable_id(doi, title, year):
    key = normalize_doi(doi) or f"{normalize_title(title)}|{year or ''}"
    return "crossref-" + hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]


def get_year(item):
    for field in ("published-print", "published-online", "published", "issued"):
        parts = item.get(field, {}).get("date-parts", [])
        if parts and parts[0]:
            return parts[0][0]
    return None


def fetch_crossref(query, rows, timeout=30):
    params = urllib.parse.urlencode({
        "query.bibliographic": query,
        "rows": rows,
        "select": "DOI,title,author,published,published-print,published-online,issued,container-title,type,URL,is-referenced-by-count,abstract"
    })
    request = urllib.request.Request(
        "https://api.crossref.org/works?" + params,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"}
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.load(response)["message"]["items"]


def convert_item(item, domain, query, pillars, observed_on):
    titles = item.get("title") or []
    title = titles[0].strip() if titles else "Untitled metadata record"
    year = get_year(item)
    doi = item.get("DOI") or None
    authors = []
    for author in item.get("author") or []:
        name = " ".join(x for x in [author.get("given"), author.get("family")] if x)
        if name:
            authors.append(name)
    venues = item.get("container-title") or []
    return {
        "id": stable_id(doi, title, year),
        "title": title,
        "authors": ", ".join(authors) if authors else "Unknown",
        "year": year,
        "type": item.get("type") or "paper",
        "evidenceClass": "discovery",
        "domain": domain,
        "status": "pending_review",
        "venue": venues[0] if venues else None,
        "doi": doi,
        "url": item.get("URL") or (f"https://doi.org/{doi}" if doi else None),
        "verificationUrl": None,
        "abstractSnippet": item.get("abstract"),
        "relevance": "Search-discovered candidate; exact identity, full text, methods and simulation mapping require review.",
        "cautions": ["Crossref first-hit rank is not verification.", "No coefficient or causal sign may be extracted from metadata."],
        "tags": {"pillars": pillars, "metrics": [], "determinants": [], "voterBlocs": [], "acts": [], "decisions": [], "downstreamEffects": [], "geography": ["general"], "methods": []},
        "quality": {k: None for k in ["provenance", "methodologicalQuality", "dataQuality", "relevance", "independence", "transportability"]},
        "review": {"bibliographic": False, "methodology": False, "mapping": False, "coefficientExtraction": "prohibited"},
        "discovery": {"provider": "crossref", "query": query, "observedOn": observed_on, "citationsAtDiscovery": item.get("is-referenced-by-count")}
    }


def significant_terms(query):
    return [
        token for token in normalize_title(query).split()
        if len(token) > 2 and token not in STOPWORDS and not token.isdigit()
        and token not in METHOD_TERMS
    ]


def phrase_present(phrase, text):
    return normalize_title(phrase) in text


def screen_relevance(record, query_spec):
    """Conservatively classify yield without pretending to review methodology.

    A string query needs a title-topic anchor, at least two distinct query-topic
    matches, and a method/measurement marker in the returned metadata. A mapping query
    may instead declare exactTitle/topicAny/topicAll/methodAny constraints. Records
    failing the screen remain pending-review metadata but cannot reset low-yield state.
    """
    title = normalize_title(record.get("title"))
    abstract = normalize_title(record.get("abstractSnippet"))
    authors = normalize_title(record.get("authors"))
    venue = normalize_title(record.get("venue"))
    text = " ".join(part for part in [title, abstract, authors, venue] if part)
    if isinstance(query_spec, str):
        query_spec = {"query": query_spec}
    query = query_spec.get("query", "")
    exact_title = query_spec.get("exactTitle")
    requested_year = query_spec.get("year")
    years_in_query = re.findall(r"(?<!\d)(?:18|19|20)\d{2}(?!\d)", query)
    if requested_year is None and years_in_query:
        requested_year = int(years_in_query[0])
    if exact_title:
        if title == normalize_title(exact_title) and (not requested_year or str(record.get("year")) == str(requested_year)):
            return {"classification": "exact_title", "reason": "Declared exact title and year constraints matched."}
        return {"classification": "bibliographic_mismatch", "reason": "Declared exact title or year constraint did not match."}
    if requested_year and years_in_query and str(record.get("year")) != str(requested_year):
        return {"classification": "bibliographic_mismatch", "reason": "A year anchored in the query did not match the returned work."}

    topic_all = query_spec.get("topicAll") or []
    topic_any = query_spec.get("topicAny") or []
    method_any = query_spec.get("methodAny")
    if topic_all or topic_any or method_any is not None:
        missing_all = [term for term in topic_all if not phrase_present(term, text)]
        any_ok = not topic_any or any(phrase_present(term, text) for term in topic_any)
        methods = method_any if method_any is not None else sorted(METHOD_TERMS)
        method_hits = [term for term in methods if phrase_present(term, text)]
        if not missing_all and any_ok and method_hits:
            return {"classification": "methodologically_relevant", "reason": "Declared topic and method constraints matched; full review remains pending.", "methodHits": method_hits}
        return {"classification": "insufficient_metadata", "reason": "Declared topic or method constraints were not all visible in metadata.", "missingTopicAll": missing_all, "methodHits": method_hits}

    terms = significant_terms(query)
    title_tokens = set(title.split())
    text_tokens = set(text.split())
    title_hits = [term for term in terms if term in title_tokens]
    text_hits = [term for term in terms if term in text_tokens]
    method_hits = sorted(term for term in METHOD_TERMS if phrase_present(term, text))
    if terms and set(terms).issubset(title_tokens) and len(terms) >= 4:
        classification = "exact_title"
        reason = "All distinctive query terms matched the title; bibliographic review remains pending."
    elif title_hits and len(text_hits) >= 2 and method_hits:
        classification = "methodologically_relevant"
        reason = "Topic and method/measurement markers matched; this is a review candidate, not methodological approval."
    elif not title_hits or len(text_hits) < 2:
        classification = "bibliographic_mismatch"
        reason = "Insufficient topic correspondence between query and returned metadata."
    else:
        classification = "insufficient_metadata"
        reason = "Topic correspondence exists, but no method or measurement marker is visible."
    return {"classification": classification, "reason": reason, "topicTitleHits": title_hits, "topicTextHits": text_hits, "methodHits": method_hits}


def load_json(path, default):
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return default


def save_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def sort_year(record):
    try:
        return -int(record.get("year") or 0)
    except (TypeError, ValueError):
        return 0


def reviewed_targets(program):
    targets = program.get("targetedMode", {}).get("reviewedTargets", [])
    return [
        target for target in targets
        if target.get("reviewStatus") == "reviewed"
        and target.get("gap") and target.get("domain") and target.get("queries")
    ]


def skipped_log(args, mode, domain, reason):
    return {
        "date": args.date, "mode": mode, "domain": domain, "queries": [],
        "newRecords": 0, "relevantNewRecords": 0, "duplicates": 0,
        "screenedOut": 0, "errors": [], "skipped": reason
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["auto", "foundation", "targeted"], default="auto")
    parser.add_argument("--date", default=dt.date.today().isoformat())
    parser.add_argument("--domain", help="Foundation domain, or a reviewed targeted domain/id.")
    parser.add_argument("--program", type=Path, default=ROOT / "data/research_program.json")
    parser.add_argument("--output", type=Path, default=ROOT / "data/discovered_online.json")
    parser.add_argument("--state", type=Path, default=ROOT / "data/discovery_state.json")
    parser.add_argument("--foundations", type=Path, default=ROOT / "data/foundations.json")
    parser.add_argument("--discovery-catalog", type=Path, default=ROOT / "data/discovery_scholar.json")
    parser.add_argument("--fixture", type=Path, help="Offline JSON mapping query strings to Crossref-like item arrays.")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--reactivate", action="store_true", help="Reactivate a stopped domain; requires --review-note.")
    parser.add_argument("--review-note", help="Human review rationale required for explicit reactivation.")
    args = parser.parse_args()

    program = json.loads(args.program.read_text(encoding="utf-8"))
    run_date = dt.date.fromisoformat(args.date)
    start = dt.date.fromisoformat(program["startDate"])
    elapsed = max(0, (run_date - start).days)
    mode = args.mode if args.mode != "auto" else ("foundation" if elapsed < program["foundationDays"] else "targeted")
    state = load_json(args.state, {"schemaVersion": 1, "domains": {}, "runs": []})
    state.setdefault("domains", {})
    state.setdefault("runs", [])

    entry = None
    queries = []
    if mode == "foundation":
        if args.domain:
            entries = [item for item in program["foundationRotation"] if item["domain"] == args.domain]
            if not entries:
                raise SystemExit(f"Unknown foundation domain: {args.domain}")
            entry = entries[0]
        else:
            entry = program["foundationRotation"][elapsed % len(program["foundationRotation"])]
        queries = entry["queries"]
    else:
        targets = reviewed_targets(program)
        if args.domain:
            matches = [target for target in targets if args.domain in {target.get("domain"), target.get("id")}]
            if not matches:
                raise SystemExit("Targeted mode refused: --domain must identify a reviewed target with a documented gap and explicit queries.")
            entry = matches[0]
        else:
            entry = next((target for target in targets if not state["domains"].get(target["domain"], {}).get("stopped")), None)
            if entry is None:
                print(json.dumps(skipped_log(args, mode, args.domain, "No reviewed gap-specific target is available; automatic broadening is prohibited."), indent=2, ensure_ascii=False))
                return
        queries = entry["queries"]

    limit = program["narrowingRules"]["maxQueriesPerDomainPerRun"]
    rows = program["narrowingRules"]["maxResultsPerQuery"]
    queries = queries[:limit]
    fixture = json.loads(args.fixture.read_text(encoding="utf-8")) if args.fixture else None
    existing = load_json(args.output, [])
    by_id = {record["id"]: record for record in existing}
    known_keys = set()
    for catalog_path in [args.foundations, args.discovery_catalog, args.output]:
        for record in load_json(catalog_path, []):
            known_keys.update(record_keys(record))

    domain = entry["domain"]
    domain_state = state["domains"].setdefault(domain, {"lowYieldRuns": 0, "stopped": False, "runs": 0})
    run_log = {
        "date": args.date, "mode": mode, "domain": domain, "queries": [],
        "newRecords": 0, "relevantNewRecords": 0, "duplicates": 0,
        "screenedOut": 0, "errors": []
    }
    if entry.get("id"):
        run_log["targetId"] = entry["id"]
    if entry.get("gap"):
        run_log["reviewedGap"] = entry["gap"]

    if args.reactivate:
        if not args.domain or not args.review_note:
            raise SystemExit("Reactivation requires an explicit --domain and --review-note documenting human review.")
        domain_state["stopped"] = False
        domain_state["lowYieldRuns"] = 0
        domain_state["lastReactivation"] = {"date": args.date, "reviewNote": args.review_note}
        run_log["reactivated"] = True

    if domain_state.get("stopped") and not args.reactivate:
        run_log["skipped"] = "Stopped by narrowing rule; explicit reviewed reactivation is required."
    elif args.dry_run:
        run_log["queries"] = [q.get("query") if isinstance(q, dict) else q for q in queries]
        run_log["skipped"] = "Dry run."
    else:
        for query_spec in queries:
            query = query_spec.get("query", "") if isinstance(query_spec, dict) else query_spec
            query_log = {"query": query, "returned": 0, "new": 0, "relevantNew": 0, "duplicates": 0, "screenedOut": 0}
            try:
                items = fixture.get(query, []) if fixture is not None else fetch_crossref(query, rows)
                if fixture is None:
                    time.sleep(0.2)
                query_log["returned"] = len(items)
                for item in items[:rows]:
                    record = convert_item(item, domain, query, entry.get("pillars", []), args.date)
                    keys = record_keys(record)
                    if record["id"] in by_id or (keys and keys.intersection(known_keys)):
                        query_log["duplicates"] += 1
                        continue
                    screen = screen_relevance(record, query_spec)
                    record["discovery"]["relevanceScreen"] = screen
                    by_id[record["id"]] = record
                    known_keys.update(keys)
                    query_log["new"] += 1
                    if screen["classification"] in {"exact_title", "methodologically_relevant"}:
                        query_log["relevantNew"] += 1
                    else:
                        query_log["screenedOut"] += 1
                run_log["queries"].append(query_log)
            except Exception as exc:
                run_log["queries"].append(query_log)
                run_log["errors"].append({"query": query, "error": f"{type(exc).__name__}: {exc}"})

        run_log["newRecords"] = sum(q["new"] for q in run_log["queries"])
        run_log["relevantNewRecords"] = sum(q["relevantNew"] for q in run_log["queries"])
        run_log["duplicates"] = sum(q["duplicates"] for q in run_log["queries"])
        run_log["screenedOut"] = sum(q["screenedOut"] for q in run_log["queries"])
        domain_state["runs"] += 1
        if run_log["errors"]:
            run_log["yieldEvaluation"] = "inconclusive; low-yield state unchanged because at least one query failed"
        elif run_log["relevantNewRecords"] == 0:
            domain_state["lowYieldRuns"] += 1
            run_log["yieldEvaluation"] = "low yield: no new exact-title or methodologically relevant review candidate"
        else:
            domain_state["lowYieldRuns"] = 0
            run_log["yieldEvaluation"] = "yield: at least one new relevant review candidate; no evidence approved"
        if domain_state["lowYieldRuns"] >= program["narrowingRules"]["stopAfterLowYieldRuns"]:
            domain_state["stopped"] = True
        domain_state["lastRun"] = args.date
        domain_state["stopped"] = bool(domain_state.get("stopped"))
        run_log["lowYieldRuns"] = domain_state["lowYieldRuns"]
        run_log["domainStopped"] = domain_state["stopped"]
        state["runs"].append(run_log)
        save_json(args.output, sorted(by_id.values(), key=lambda r: (r.get("domain") or "", sort_year(r), r["title"])))
        save_json(args.state, state)

    print(json.dumps(run_log, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
