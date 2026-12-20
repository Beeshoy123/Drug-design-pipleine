# site/

`snapshot.json` (not committed until you export it) holds real runs recorded from your backend.
It is what the public GitHub Pages site replays in "Recorded runs" mode.

    python3 scripts/export_snapshot.py --base http://localhost:8080 --out site/snapshot.json --rl

Then commit `site/snapshot.json`. Until it exists the public site shows an honest
"No recorded runs yet" state instead of made-up results.
