#!/usr/bin/env python3
"""UnitCostLab B073 • Python 3.9+ • standard library.

Run without arguments for the public example. No network request is made.
Save it as job.json, substitute a real authorized, de-identified input, then:
  python3 monitor.py create --config job.json --authorized
  python3 monitor.py status --job JOB_ID
  python3 monitor.py tick --job JOB_ID --samples new.json --authorized
  python3 monitor.py claim --job JOB_ID --version 1 --accept-credits EXACT_PRICE
For live requests set UNITCOSTLAB_API_KEY on this host only. Save JOB_ID.
Create once. Schedule only tick, with a fresh {"samples":[...]} file per run.
Inspect reports[].claim_credits before a manual claim. The amount must match.
To inspect included data adapters offline, run python3 monitor.py sources.
"""
import argparse
import datetime as dt
import json
import os
import re
import time
import urllib.error
import urllib.request

EXAMPLE = json.loads("{\"product\":\"geo-vs-seo-visibility-monitor\",\"input\":{\"site_domain\":\"guide.example\",\"low_backlink_max\":5,\"samples\":[{\"observed_at\":\"2026-06-01T09:00:00Z\",\"query_id\":\"carry-on\",\"market\":\"US-en\",\"model\":\"google-overview\",\"coverage_complete\":false,\"organic_results\":[{\"position\":1,\"link\":\"https://shop.example/bags\"},{\"position\":2,\"link\":\"https://guide.example/bags\"}],\"answer\":{\"source\":\"litescrape\",\"ai_overview\":{\"references\":[{\"link\":\"https://guide.example/bags\"}]}},\"ahrefs\":{\"target\":\"guide.example\",\"date\":\"2026-06-01\",\"mode\":\"subdomains\",\"protocol\":\"both\",\"metrics\":{\"live\":0}}},{\"observed_at\":\"2026-06-01T09:00:00Z\",\"query_id\":\"daypack\",\"market\":\"US-en\",\"model\":\"google-overview\",\"coverage_complete\":false,\"organic_results\":[{\"position\":1,\"link\":\"https://shop.example/bags\"},{\"position\":2,\"link\":\"https://guide.example/bags\"}],\"answer\":{\"source\":\"litescrape\",\"ai_overview\":{\"references\":[{\"link\":\"https://guide.example/bags\"}]}},\"ahrefs\":{\"target\":\"guide.example\",\"date\":\"2026-06-01\",\"mode\":\"subdomains\",\"protocol\":\"both\",\"metrics\":{\"live\":0}}},{\"observed_at\":\"2026-06-01T09:00:00Z\",\"query_id\":\"duffel\",\"market\":\"US-en\",\"model\":\"google-overview\",\"coverage_complete\":false,\"organic_results\":[{\"position\":1,\"link\":\"https://shop.example/bags\"},{\"position\":2,\"link\":\"https://guide.example/bags\"}],\"answer\":{\"source\":\"litescrape\",\"ai_overview\":{\"references\":[{\"link\":\"https://shop.example/bags\"}]}},\"ahrefs\":{\"target\":\"guide.example\",\"date\":\"2026-06-01\",\"mode\":\"subdomains\",\"protocol\":\"both\",\"metrics\":{\"live\":0}}},{\"observed_at\":\"2026-06-02T09:00:00Z\",\"query_id\":\"carry-on\",\"market\":\"US-en\",\"model\":\"google-overview\",\"coverage_complete\":false,\"organic_results\":[{\"position\":1,\"link\":\"https://shop.example/bags\"},{\"position\":2,\"link\":\"https://guide.example/bags\"}],\"answer\":{\"source\":\"litescrape\",\"ai_overview\":{\"references\":[{\"link\":\"https://guide.example/bags\"}]}},\"ahrefs\":{\"target\":\"guide.example\",\"date\":\"2026-06-02\",\"mode\":\"subdomains\",\"protocol\":\"both\",\"metrics\":{\"live\":3}}},{\"observed_at\":\"2026-06-02T09:00:00Z\",\"query_id\":\"daypack\",\"market\":\"US-en\",\"model\":\"google-overview\",\"coverage_complete\":false,\"organic_results\":[{\"position\":1,\"link\":\"https://shop.example/bags\"},{\"position\":2,\"link\":\"https://guide.example/bags\"}],\"answer\":{\"source\":\"litescrape\",\"ai_overview\":{\"references\":[{\"link\":\"https://guide.example/bags\"}]}},\"ahrefs\":{\"target\":\"guide.example\",\"date\":\"2026-06-02\",\"mode\":\"subdomains\",\"protocol\":\"both\",\"metrics\":{\"live\":3}}},{\"observed_at\":\"2026-06-02T09:00:00Z\",\"query_id\":\"duffel\",\"market\":\"US-en\",\"model\":\"google-overview\",\"coverage_complete\":false,\"organic_results\":[{\"position\":1,\"link\":\"https://shop.example/bags\"},{\"position\":2,\"link\":\"https://guide.example/bags\"}],\"answer\":{\"source\":\"litescrape\",\"ai_overview\":{\"references\":[{\"link\":\"https://shop.example/bags\"}]}},\"ahrefs\":{\"target\":\"guide.example\",\"date\":\"2026-06-02\",\"mode\":\"subdomains\",\"protocol\":\"both\",\"metrics\":{\"live\":3}}}]},\"report_mode\":\"changes_only\",\"max_credits\":24,\"interval_hours\":24,\"retention_days\":14}")
PRODUCT = EXAMPLE["product"]
API = "https://api.unitcostlab.com/v1/monitors/jobs"
LIMIT = 65536
UTC = dt.timezone.utc


class WorkflowError(ValueError):
    pass


def check(ok, message):
    if not ok:
        raise WorkflowError(message)


def encode(data):
    return json.dumps(data, separators=(",", ":"), allow_nan=False, ensure_ascii=False).encode()


def read_json(stream, cap):
    raw = stream.read(cap + 1)
    check(0 < len(raw) <= cap, "Empty or oversized input")
    return json.loads(raw)


def load(path):
    check(path, "Provide a private JSON file")
    with open(path, "rb") as src:
        data = read_json(src, LIMIT)
    check(isinstance(data, dict), "Expected a JSON object")
    return data


def timestamp(value):
    instant = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    check(instant.tzinfo is not None, "Timestamp must include a UTC offset")
    return instant.astimezone(UTC)


def now():
    return dt.datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


# No source URL comes from a sample. Do not forward credentials to redirects.
CLIENT = urllib.request.build_opener(NoRedirect)


def fetch(url, headers, payload=None, cap=2 * LIMIT):
    body = encode(payload) if payload is not None else None
    check(body is None or len(body) <= LIMIT, "Request exceeds 64 KiB")
    request = urllib.request.Request(url, data=body, headers={"Accept": "application/json", **headers})
    # One retry for idempotent reads. Never replay a write after unknown delivery.
    for attempt in range(2):
        try:
            with CLIENT.open(request, timeout=15) as response:
                value = read_json(response, cap)
                check(isinstance(value, dict), "Invalid upstream response")
                return value
        except urllib.error.HTTPError as error:
            with error:
                delay = error.headers.get("Retry-After", "2")
                if body is None and not attempt and error.code in (429, 502, 503, 504) and delay.isdigit() and int(delay) <= 15:
                    time.sleep(max(2, int(delay)))
                    continue
                raise WorkflowError("HTTP %s. No automatic resubmission. Check job status and access." % error.code) from None
        except (urllib.error.URLError, TimeoutError):
            if body is not None or attempt:
                raise WorkflowError("Network error. Confirm delivery before retrying.") from None
            time.sleep(2)


def private(name):
    # Optional systemd LoadCredential integration for the operator-owned timer.
    directory = os.environ.get("CREDENTIALS_DIRECTORY")
    if directory and os.path.isfile(os.path.join(directory, name)):
        with open(os.path.join(directory, name), "r", encoding="utf8") as src:
            return src.read(512).strip()
    return os.environ.get(name, "")


def api(path, payload=None):
    token = private("UNITCOSTLAB_API_KEY")
    check(re.fullmatch(r"ama_live_[A-Za-z0-9_-]+", token), "Set UNITCOSTLAB_API_KEY privately")
    return fetch(API + path, {"Authorization": "Bearer " + token, "Content-Type": "application/json"}, payload)


def checked_samples(batch):
    check(isinstance(batch, dict) and set(batch) == {"samples"}, "Expected only samples")
    rows = batch["samples"]
    check(isinstance(rows, list) and 1 <= len(rows) <= 64, "Supply 1–64 samples")
    current = dt.datetime.now(UTC)
    for row in rows:
        check(isinstance(row, dict) and timestamp(row["observed_at"]) <= current, "Invalid or future sample")
    check(len(encode(batch)) <= LIMIT, "Samples exceed 64 KiB")
    return batch


def sources():
    if PRODUCT == "funded-hiring-velocity-monitor":
        return {"source": "greenhouse", "board_id": "replace", "location_regions": {"Exact location": ["US-WA"]},
                "instructions": "Verify the employer, complete board and every location. Provide event and historical snapshots in --config."}
    if PRODUCT == "sec-rumor-earnings-clock":
        return {"source": "sec", "cik": "0001000001",
                "subject_by_accession": {"0001000001-26-000021": {"event_id": "deal-7", "event_date": "2026-04-06"}},
                "quarter_by_period_end": {"2026-03-31": "2026-Q1"},
                "instructions": "Set SEC_USER_AGENT to your organization and contact email. Verify each mapping against issuer records."}
    return {"source": "file", "instructions": "Use --samples with an authorized export using the example samples schema. Do not include credentials or personal data."}


def greenhouse(source, scope):
    check(PRODUCT == "funded-hiring-velocity-monitor", "Wrong product for Greenhouse")
    board_id = source["board_id"]
    check(re.fullmatch(r"[A-Za-z0-9_-]{1,80}", board_id) and board_id != "replace", "Invalid board ID")
    regions = source["location_regions"]
    check(isinstance(regions, dict) and regions, "Specify verified location mappings")
    event = scope["event"]
    sample = {"company_id": event["company_id"], "employer_domain": event["employer_domain"]}
    if "usaspending" in event:
        award = event["usaspending"]
        sample["region"] = "US-" + award["place_of_performance"]["state_code"]
        sample["uei"] = award["recipient"]["recipient_uei"]
    else:
        sample["region"] = event["region"]
        if "uei" in event:
            sample["uei"] = event["uei"]
    for old in scope["samples"]:
        if "board" in old:
            check(old["board"]["provider"] == "greenhouse" and old["board"]["board_id"] == board_id, "Board mismatch")
    feed = fetch("https://boards-api.greenhouse.io/v1/boards/" + board_id + "/jobs",
                 {"User-Agent": "UnitCostLabMonitor/1.0"}, cap=4 * 1024 * 1024)
    rows = feed["jobs"]
    check(isinstance(rows, list) and len(rows) == feed["meta"]["total"] <= 1500,
          "Incomplete or oversized job board. No sample sent.")
    check(rows or source.get("allow_empty") is True, "Empty board. Verify the upstream source before allowing an empty sample.")
    jobs = []
    seen = set()
    for row in rows:
        verified = regions.get(row["location"]["name"])
        check(isinstance(verified, list) and verified and all(isinstance(v, str) for v in verified),
              "Unmapped work location. No partial board sent.")
        check(row["id"] not in seen, "Duplicate board entry")
        seen.add(row["id"])
        jobs.append({"id": row["id"], "internal_job_id": row["internal_job_id"], "regions": verified})
    sample.update(observed_at=now(), complete=True, board={"provider": "greenhouse", "board_id": board_id,
                                                           "total": len(jobs), "jobs": jobs})
    return {"samples": [sample]}


def sec(source, scope, since):
    check(PRODUCT == "sec-rumor-earnings-clock", "Wrong product for EDGAR")
    agent = os.environ.get("SEC_USER_AGENT", "")
    check(re.fullmatch(r"[\x20-\x7e]{5,150}", agent) and re.search(r"\S+@\S+\.\S+", agent), "Set SEC_USER_AGENT with a real contact email")
    code = str(source["cik"])
    check(re.fullmatch(r"[0-9]{1,10}", code) and int(code) and int(code) in {int(c) for c in scope["ciks"]}, "CIK mismatch")
    code = code.zfill(10)
    subjects, quarters = source.get("subject_by_accession", {}), source.get("quarter_by_period_end", {})
    check(subjects or quarters, "Supply verified accession or fiscal period mappings")
    feed = fetch("https://data.sec.gov/submissions/CIK" + code + ".json", {"User-Agent": agent}, cap=4 * 1024 * 1024)
    check(int(feed["cik"]) == int(code), "Unexpected EDGAR issuer")
    recent = feed["filings"]["recent"]
    fields = ["accessionNumber", "form", "items", "reportDate", "acceptanceDateTime"]
    n = len(recent["accessionNumber"])
    check(0 < n <= 2000 and all(isinstance(recent[k], list) and len(recent[k]) == n for k in fields),
          "Incomplete EDGAR submission columns")
    filings = []
    seen = set()
    for i in range(n):
        row = {k: recent[k][i] for k in fields}
        accession = row["accessionNumber"]
        check(accession not in seen, "Duplicate EDGAR filing")
        seen.add(accession)
        subject = subjects.get(accession)
        # Never assign an event or fiscal quarter based on the announcement date.
        if subject is None and row["form"] in ("10-K", "10-Q", "20-F", "40-F") and row["reportDate"] in quarters:
            subject = {"fiscal_quarter": quarters[row["reportDate"]]}
        if subject is None:
            continue
        accepted = timestamp(row["acceptanceDateTime"])
        if since and accepted <= since:
            continue
        check(accepted <= dt.datetime.now(UTC), "EDGAR returned a future time")
        row.update(cik=code, subject=subject, reportDate=row["reportDate"] or None)
        filings.append(row)
    check(len(filings) <= 32, "Review EDGAR batch manually. No truncation.")
    if not filings:
        return None
    # Only mapped EDGAR rows were observed, not a complete news/calendar feed.
    return {"samples": [{"observed_at": now(), "filings": filings, "coverage_complete": False}]}


def collect(args, state=None):
    check(bool(args.samples) != bool(args.source), "Choose exactly one of --samples or --source")
    source = load(args.samples or args.source)
    if args.samples or set(source) == {"samples"}:
        batch = checked_samples(source)
    else:
        config = load(args.config)
        check(config["product"] == PRODUCT, "Wrong source configuration")
        scope = config["input"]
        if source.get("source") == "greenhouse":
            batch = greenhouse(source, scope)
        elif source.get("source") == "sec":
            batch = sec(source, scope, timestamp(state["last_at"]) if state else None)
        else:
            raise WorkflowError("Use --samples for normalized exports")
    if not batch:
        return None
    checked_samples(batch)
    if state:
        # One producer per job. Never overwrite a previous snapshot.
        last = timestamp(state["last_at"])
        check(last <= dt.datetime.now(UTC), "Invalid job observation time")
        batch = {"samples": [r for r in batch["samples"] if timestamp(r["observed_at"]) > last]}
        if not batch["samples"]:
            return None
        check(state["sample_count"] + len(batch["samples"]) <= 64, "Sample cap. Review and establish a new baseline.")
    return batch


def run(args):
    if args.action == "example":
        return EXAMPLE
    if args.action == "sources":
        return sources()
    if args.action in ("create", "tick", "collect"):
        check(args.authorized, "Confirm authority and de-identification with --authorized")
    if args.action == "collect":
        return collect(args) or {"status": "NO_NEW_OBSERVATIONS"}
    if args.action == "create":
        config = load(args.config)
        check(config["product"] == PRODUCT, "Wrong product")
        check(config["report_mode"] in ("changes_only", "all_updates"), "Choose a report mode")
        check(type(config["max_credits"]) is int and 1 <= config["max_credits"] <= 1000, "Invalid budget")
        checked_samples({"samples": config["input"]["samples"]})
        return api("", config)
    check(re.fullmatch(r"[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}", args.job), "Invalid job ID")
    path = "/" + args.job
    state = api(path)
    check(state["job_id"] == args.job and state["product"] == PRODUCT, "Unexpected job or product")
    if args.action == "status":
        return state
    if args.action == "claim":
        check(args.version and 1 <= args.version <= 64, "Choose a specific report version")
        report = next((r for r in state["reports"] if r["version"] == args.version), None)
        check(report is not None and type(report["claim_credits"]) is int and
              0 <= report["claim_credits"] == args.accept_credits,
              "Check reports[].claim_credits first and supply --accept-credits with that amount")
        return api(path + "/reports/" + str(args.version) + "/claim", {})
    check(args.action == "tick" and state["state"] == "active" and state["budget_slots_left"] > 0,
          "Job paused or budget reached")
    check(state["sample_count"] < 64, "Sample cap. Review and establish a new baseline.")
    batch = collect(args, state)
    if batch is None:
        return {"status": "NO_NEW_OBSERVATIONS", "reports": state["reports"]}
    return {"upload": api(path + "/samples", batch), "reports_before_upload": state["reports"]}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("action", nargs="?", default="example", choices=["example", "sources", "create", "tick", "collect", "status", "claim"])
    parser.add_argument("--job", default="")
    parser.add_argument("--config", help="Job JSON including the initial authorized input")
    parser.add_argument("--samples", help="New, strictly later, de-identified observations in a samples object")
    parser.add_argument("--source", help="Operator-controlled SEC or Greenhouse JSON configuration")
    parser.add_argument("--authorized", action="store_true", help="I am authorized to use and send the supplied de-identified data")
    parser.add_argument("--version", type=int)
    parser.add_argument("--accept-credits", type=int)
    try:
        args = parser.parse_args()
        if args.action in ("tick", "status", "claim") and not args.job:
            args.job = private("UNITCOSTLAB_JOB_ID")
        print(json.dumps(run(args), indent=2, ensure_ascii=False, allow_nan=False))
    except (ValueError, KeyError, TypeError, AttributeError, OSError, OverflowError) as error:
        # Never echo an upstream URL, token or file body into the scheduler log.
        reason = str(error) if isinstance(error, WorkflowError) else "Check data format, source availability and configuration"
        raise SystemExit(reason)


if __name__ == "__main__":
    main()
