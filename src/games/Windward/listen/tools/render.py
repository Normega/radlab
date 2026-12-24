"""Speak a list of lines with Kokoro, the lab's local voice engine, exactly as the
listening page's recordings were made: 24 kHz mono, -18 LUFS, 64 kbit/s MP3.

    python render.py <jobs.json> <dir with kokoro-v1.0.onnx and voices-v1.0.bin>

jobs.json: [{ "text", "voice", "speed", "out" }]. Run by build.mjs. Needs ffmpeg.
"""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

import soundfile as sf
from kokoro_onnx import Kokoro

jobs = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
models = Path(sys.argv[2])
kokoro = Kokoro(str(models / "kokoro-v1.0.onnx"), str(models / "voices-v1.0.bin"))

with tempfile.TemporaryDirectory() as tmp:
    wav = Path(tmp) / "line.wav"
    for i, job in enumerate(jobs, 1):
        audio, sr = kokoro.create(job["text"], voice=job["voice"], speed=job["speed"], lang="en-us")
        sf.write(wav, audio, sr)
        out = Path(job["out"])
        out.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav),
             "-af", "loudnorm=I=-18:TP=-2:LRA=7", "-ac", "1", "-ar", "24000",
             "-b:a", "64k", str(out)],
            check=True,
        )
        print(f"{i}/{len(jobs)} {out.name} {len(audio) / sr:.2f} s", flush=True)
