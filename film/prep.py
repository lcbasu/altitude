"""Turns the recorded gameplay clips and the repo's real evidence into assets/data.js for the film.
Inputs: clips/<name>.mp4 + clips/<name>.json (capture/capture-game.mjs), evidence.json (real numbers from the
soak test, IntelliJ inspections and the test suites; written by hand from their outputs, sources inside).
    python3 prep.py
"""
import glob, json, os, subprocess

data = {}
for name in ("run", "board"):
    meta = json.load(open(f"clips/{name}.json"))
    off = meta["marks"]["t0epoch"] - meta["firstFrameEpoch"]  # mark time -> clip time
    fdir = f"clips/{name}"
    if not glob.glob(f"{fdir}/*.jpg"):
        os.makedirs(fdir, exist_ok=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f"clips/{name}.mp4", "-q:v", "3", f"{fdir}/%05d.jpg"], check=True)
    n = len(glob.glob(f"{fdir}/*.jpg"))
    m = {k: round(v + off, 3) for k, v in meta["marks"].items() if isinstance(v, (int, float)) and k != "t0epoch"}
    data[name] = {"name": name, "frames": n, "m": m, "clicks": [round(c + off, 3) for c in meta["marks"].get("clicks", [])]}
    print(name, n, "frames", m)
data["evidence"] = json.load(open("evidence.json"))
open("assets/data.js", "w").write("window.DATA=" + json.dumps(data) + ";\n")
