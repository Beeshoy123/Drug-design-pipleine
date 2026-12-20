#!/usr/bin/env python3
"""Record real pipeline runs from a RUNNING backend into one JSON file.

The public site (GitHub Pages) cannot run FastAPI, so its "Recorded runs" mode
replays this file. Nothing in it is invented: every value is the backend's own
response, saved as-is. Standard library only.

    # 1. start the app (see README), then in another shell:
    python3 scripts/export_snapshot.py --base http://localhost:8080 --out site/snapshot.json
    # include one RL-steered run (about 2.5 min on CPU):
    python3 scripts/export_snapshot.py --rl
    # 2. commit site/snapshot.json; the Pages workflow publishes it.
"""
import argparse, json, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timezone
from pathlib import Path

CHECK_TOP = 5  # the full pipeline checks the top 5 for makeability


def call(base, path, params=None, body=None, timeout=300):
    url = base.rstrip("/") + path + ("?" + urllib.parse.urlencode(params) if params else "")
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"} if data else {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:300]
        sys.exit(f"{url} -> HTTP {e.code}: {detail}")
    except urllib.error.URLError as e:
        sys.exit(f"Cannot reach {url}: {e.reason}. Is the app running?")


def route_svgs(base, results):
    smiles = set()
    for res in results.values():
        for step in res.get("route") or []:
            smiles.add(step["product"])
            smiles.update(p["smiles"] for p in step["precursors"])
    return {s: call(base, "/api/molecule", {"smiles": s, "size": 200})["svg"] for s in sorted(smiles) if s}


def record_run(base, mode, smiles, args):
    t0 = time.time()
    if mode == "rl":
        params = {"reference": smiles, "num_steps": args.steps, "batch_size": args.batch, "top": args.top}
        resp = call(base, "/api/generate_rl", params, timeout=600)
    else:
        params = {"reference": smiles, "num": args.num, "top": args.top}
        resp = call(base, "/api/generate", params)
    elapsed = round(time.time() - t0, 1)
    top = [c["smiles"] for c in resp["candidates"][:CHECK_TOP]]
    build = {}
    if top and not args.no_check:
        print(f"    checking makeability of {len(top)} candidates (about 9 s each)...", flush=True)
        for res in call(base, "/api/buildability", body={"smiles": top}, timeout=900)["results"]:
            build[res["smiles"]] = res
    return {
        "mode": mode,
        "label": "RL-steered" if mode == "rl" else "Plain",
        "recorded_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "elapsed_s": elapsed,
        "params": params,
        "response": resp,
        "buildability": build,
        "route_svgs": route_svgs(base, build),
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default="http://localhost:8080")
    ap.add_argument("--out", default="site/snapshot.json")
    ap.add_argument("--refs", help="comma-separated labels from /api/examples (default: all)")
    ap.add_argument("--num", type=int, default=100, help="molecules for plain runs")
    ap.add_argument("--top", type=int, default=12)
    ap.add_argument("--rl", action="store_true", help="also record one RL-steered run for the first reference")
    ap.add_argument("--steps", type=int, default=30)
    ap.add_argument("--batch", type=int, default=64)
    ap.add_argument("--no-check", action="store_true", help="skip makeability checks (faster)")
    args = ap.parse_args()

    examples = call(args.base, "/api/examples")
    if args.refs:
        want = {x.strip().lower() for x in args.refs.split(",")}
        examples = [e for e in examples if e["label"].lower() in want]
    if not examples:
        sys.exit("No reference molecules selected.")

    try:
        commit = subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True, text=True, cwd=Path(__file__).parent).stdout.strip() or None
    except OSError:
        commit = None

    refs = []
    for i, ex in enumerate(examples):
        print(f"[{ex['label']}]", flush=True)
        print("  molecule + pharmacophore", flush=True)
        entry = {
            "label": ex["label"],
            "input": ex["smiles"],
            "molecule": call(args.base, "/api/molecule", {"smiles": ex["smiles"]}),
            "pharmacophore": call(args.base, "/api/pharmacophore", {"smiles": ex["smiles"]}),
            "runs": [],
        }
        print(f"  plain run, {args.num} molecules", flush=True)
        entry["runs"].append(record_run(args.base, "plain", ex["smiles"], args))
        if args.rl and i == 0:
            print(f"  RL-steered run, {args.steps} steps x {args.batch} (slow)", flush=True)
            entry["runs"].append(record_run(args.base, "rl", ex["smiles"], args))
        refs.append(entry)

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({
        "schema": 1,
        "exported_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source": {"base": args.base, "commit": commit},
        "references": refs,
    }, separators=(",", ":")))
    print(f"wrote {out} ({out.stat().st_size / 1024:.0f} KB, {len(refs)} references)")


if __name__ == "__main__":
    main()
