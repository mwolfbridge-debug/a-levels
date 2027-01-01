#!/usr/bin/env python3
"""Bake the English Physics narration bank with local CMU Flite voices.

Run from a Debian/Ubuntu machine with libflite1, Node and Python 3.11/3.12.
Python 3.13+ can use the audioop-lts package. No cloud TTS or network needed.
"""
from pathlib import Path
import base64
import ctypes as C
import json
import re
import string
import subprocess
import tempfile
import warnings
import wave

with warnings.catch_warnings():
    warnings.simplefilter("ignore", DeprecationWarning)
    import audioop

ROOT = Path(__file__).resolve().parents[1]
BANK = ROOT / "speech/physics-voices.js"
VOICES = ("slt", "rms", "awb")
HZ = 16000
MAX_WORDS = 6

def vocabulary():
    # Group words between labels. Reading a whole expression together keeps
    # fraction names and ratios intelligible when the tempo is changed.
    js = """
    let seed = 3249832;
    const rng=() => ((seed=Math.imul(1664525,seed)+1013904223)>>>0)/2**32;
    const phrases=new Set();
    const collect=row=>(row.clauses||[row.text]).forEach(t=>phrases.add(t));
    require('./guided.js').forEach(collect);
    const physics = require('./physics.js');
    for(const links of ['mixed',1,2,3])for(const rate of [0,1]) {
      for(let i=0;i<15;i++) physics.generate({count:100,n:1,links,rate,rng}).forEach(collect);
    }
    console.log(JSON.stringify([...phrases]));
    """
    phrases = json.loads(subprocess.check_output(["node","-e",js], cwd=ROOT))
    # Also keep individual readings so a fresh arrangement of these words
    # remains playable without needing a recording for every entire sentence.
    labels = {l+s for l in string.ascii_uppercase+"Ω" for s in ("", "'s")}
    words = labels.copy()
    for line in phrases:
        for chunk in re.split(r"\b[A-ZΩ](?:'s)?\b|[^A-Za-z' ]", line.replace("’", "'")):
            # Share factors across all compared quantities. E.g. "heat
            # loss equals" can precede any of the recorded fractions.
            for group in re.split(r"(?<= equals) |(?<= matches) |(?<= plus) |(?<= with) |(?<= delivers) |(?<= gain) (?=as )|(?<= output) (?=as )|(?<= work) (?=as )", chunk.lower()):
                tokens = group.split()
                words.update(tokens)
                for start in range(0,len(tokens),MAX_WORDS):
                    words.add(" ".join(tokens[start:start+MAX_WORDS]))
    return sorted(words)

class Flite:
    def __init__(self):
        # Use the library's public entry points, including its own WAVE
        # writer. This avoids relying on internal structure layouts.
        def load(module):
            return C.CDLL("libflite"+module+".so.1", C.RTLD_GLOBAL)
        self.lib = load("")
        self.modules = [load("_usenglish"), load("_cmulex")]
        self.lib.flite_init()
        self.lib.flite_text_to_wave.argtypes = (C.c_char_p, C.c_void_p)
        self.lib.flite_text_to_wave.restype = C.c_void_p
        self.lib.cst_wave_save_riff.argtypes = (C.c_void_p, C.c_char_p)
        self.lib.delete_wave.argtypes = (C.c_void_p,)
        self.voices = []
        for name in VOICES:
            voice = load("_cmu_us_"+name)
            self.modules.append(voice)
            register = getattr(voice, "register_cmu_us_"+name)
            register.restype = C.c_void_p
            register.argtypes = (C.c_char_p,)
            self.voices.append(register(None))

    def speak(self, text, lane, dest):
        spoken = {"Ω":"omega", "Ω's":"omega's", "Z":"zed", "Z's":"zeds"}.get(text, text)
        raw = self.lib.flite_text_to_wave(spoken.encode(), self.voices[lane])
        if not raw:
            raise ValueError("Could not record "+text)
        try:
            if self.lib.cst_wave_save_riff(raw, str(dest).encode()) != 0:
                raise IOError("Could not write recording")
        finally:
            self.lib.delete_wave(raw)
        with wave.open(str(dest),"rb") as f:
            if (f.getframerate(), f.getsampwidth(), f.getnchannels()) != (HZ,2,1):
                raise ValueError("Unexpected Flite format")
            return f.readframes(f.getnframes())

def encode(pcm):
    # Trim only outer pauses. Keep quiet consonants and gate each join.
    width = HZ//200 * 2
    threshold = max(48, audioop.max(pcm,2)//70)
    frames = [i for i in range(0,len(pcm),width) if audioop.max(pcm[i:i+width],2)>threshold]
    if not frames:
        raise ValueError("Silent reading")
    data = pcm[max(0,frames[0]-4*width):frames[-1]+6*width]
    scale = min(7, 4900/max(1,audioop.rms(data,2)), 27500/audioop.max(data,2))
    data = bytearray(audioop.mul(data,2,scale))
    for i in range(0,width,2):
        gain=i/width
        for offset in (i, len(data)-i-2):
            data[offset:offset+2] = audioop.mul(data[offset:offset+2],2,gain)
    # A fresh ADPCM predictor state per phrase enables random access and
    # direct playback in an AudioWorklet, without codec or platform checks.
    packed,_ = audioop.lin2adpcm(bytes(data),2,None)
    return base64.b64encode(packed).decode('ascii')

def main():
    texts = vocabulary()
    engine = Flite()
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp)/"reading.wav"
        bank = [{key:encode(engine.speak(key,lane,path)) for key in texts} for lane in range(len(VOICES))]
    BANK.parent.mkdir(exist_ok=True)
    BANK.write_text("// English speech generated with CMU Flite (SLT, RMS, AWB).\n"
                    "globalThis.PHYSICS_VOICES="+json.dumps(bank,separators=(",",":"))+";\n", encoding="utf8")
    print(f"{len(texts)} readings × {len(VOICES)} voices · {BANK.stat().st_size:,} bytes")

if __name__ == "__main__":
    main()
