#!/usr/bin/env python3
"""Assemble the single-file front end: frontend/src/* + frontend/fonts/* -> app/templates/index.html.

Run from the repository root:  python3 frontend/build.py
No dependencies. The output is one self-contained HTML file (no CDN, no build tools),
so FastAPI can serve it at "/" and GitHub Pages can serve the same file.
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC, FONTS = ROOT / "src", ROOT / "fonts"
OUT = ROOT.parent / "app" / "templates" / "index.html"

css = (SRC / "style.css").read_text()
for token, name in (("__ANTON__", "anton"), ("__FIRA400__", "fira-400"), ("__FIRA600__", "fira-600")):
    css = css.replace(token, (FONTS / f"{name}.b64").read_text().strip())
js = "\n".join((SRC / n).read_text() for n in ("js1-core.js", "js2-ref-run.js", "js3-stage.js", "js4-sheet-app.js"))
body = (SRC / "body.html").read_text()

html = f"""<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Drug-design pipeline</title>
<meta name="description" content="Invent drug-like molecules from a reference, check they can be made, and rank the best.">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%2315201B'/%3E%3Ccircle cx='10' cy='21' r='3.4' fill='%23E6EAE3'/%3E%3Ccircle cx='17' cy='13' r='3.4' fill='%2333CC66'/%3E%3Ccircle cx='24' cy='17' r='3.4' fill='%234D80F2'/%3E%3C/svg%3E">
<script>(function(){{try{{var th=localStorage.getItem('ddp-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.theme=th}}catch(e){{}}}})()</script>
<style>
{css}
</style>
</head>
<body>
{body}
<script>
{js}
</script>
</body>
</html>
"""
OUT.write_text(html)
print(f"wrote {OUT} ({len(html)/1024:.0f} KB)")
