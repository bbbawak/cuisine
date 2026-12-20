#!/usr/bin/env python3
"""Build one WAV with speech before and after the eight-minute mark. Silence is real PCM, not a mocked clock."""
import subprocess
import sys
import wave
from pathlib import Path

out = Path(sys.argv[1])
clips = [(float(sys.argv[i]), Path(sys.argv[i + 1])) for i in range(2, len(sys.argv), 2)]
rate = 48000
duration = max(at for at, _ in clips) + 8

def read(path):
    wav = path.with_suffix('.wav')
    subprocess.check_call(['afconvert', '-f', 'WAVE', '-d', f'LEI16@{rate}', str(path), str(wav)], stdout=subprocess.DEVNULL)
    with wave.open(str(wav), 'rb') as source:
        if source.getnchannels() != 1 or source.getframerate() != rate:
            raise SystemExit(f'unexpected format {path}')
        return source.readframes(source.getnframes())

pieces = [(at, read(path)) for at, path in clips]
with wave.open(str(out), 'wb') as target:
    target.setnchannels(1)
    target.setsampwidth(2)
    target.setframerate(rate)
    cursor = 0
    for at, frames in pieces:
        start = int(at * rate) * 2
        if start < cursor:
            raise SystemExit('clips overlap')
        target.writeframes(b'\x00' * (start - cursor))
        target.writeframes(frames)
        cursor = start + len(frames)
    end = int(duration * rate) * 2
    if end > cursor:
        target.writeframes(b'\x00' * (end - cursor))
print(out, 'seconds', duration)
