#!/usr/bin/env python3
"""Generate the offline British English readings. See README.md for commands."""
from pathlib import Path
import argparse
import base64
import hashlib
import json
import re
import string
import subprocess
import math
import wave

ROOT = Path(__file__).resolve().parents[1]
BANK = ROOT / "speech/physics-voices.js"
VOICES = ('bf_emma', 'bf_isabella', 'bf_alice')
HEADPHONES = BANK.with_name('physics-headphones.js')
HZ = 24000
# The graph carries its own phoneme vocabulary. Only the finished speech is shipped.
ASSETS = {
    "kokoro-v1.0.onnx": "beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a",
    "voices-v1.0.bin": "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d",
}
SOURCE = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/"
# Kokoro British phones. Capital labels always use their letter names. In
# particular the device A must never become the unstressed article 'a'.
LABELS = 'ˈA bˈiː sˈiː dˈiː ˈiː ˈɛf ʤˈiː ˈAʧ ˈI ʤˈA kˈA ˈɛl ˈɛm ˈɛn ˈQ pˈiː kjˈuː ˈɑː ˈɛs tˈiː jˈuː vˈiː dˈʌbəljuː ˈɛks wˈI zˈɛd Qmˈɛɡə'
WORDS = dict(zip(string.ascii_uppercase + 'Ω', LABELS.split(), strict=True))
for label, phones in list(WORDS.items()):
    WORDS[label + "'s"] = phones + ('ɪz' if label in 'HSX' else 's' if label == 'F' else 'z')

LEXICON = """
a ə
compare kəmpˈɛə
concentration kɒnsəntɹˈAʃən
has hˈæz
double dˈʌbəl
triple tɹˈɪpəl
at æt
strength stɹˈɛŋθ
radius ɹˈAdiəs
angle ˈæŋɡəl
doubles dˈʌbəlz
increases ɪnkɹˈiːsɪz
by bˈI
start stˈɑːt
each ˈiːʧ
change ʧˈAnʤ
same sˈAm
small smˈɔːl
accelerates ɐksˈɛləɹAts
accelerating ɐksˈɛləɹAtɪŋ
and ænd
area ˈɛəɹiə
as æz
battery bˈætəɹi
becomes bɪkˈʌmz
between bɪtwˈiːn
blocks blˈɒks
brake bɹˈAk
capacitor kəpˈæsɪtə
carbon kˈɑːbən
charges ʧˈɑːʤɪz
compresses kəmpɹˈɛsɪz
compressing kəmpɹˈɛsɪŋ
contains kəntˈAnz
converter kənvˈɜːtə
converts kənvˈɜːts
covers kˈʌvəz
delivers dɪlˈɪvəz
disc dˈɪsk
dissipates dˈɪsɪpAts
dissipating dˈɪsɪpAtɪŋ
divide dɪvˈId
divides dɪvˈIdz
drives dɹˈIvz
electrical ɪlˈɛktɹɪkəl
energy ˈɛnəʤi
equally ˈiːkwəli
equals ˈiːkwəlz
fifth fˈɪfθ
fifths fˈɪfθs
five fˈIv
flask flˈɑːsk
flasks flˈɑːsks
flywheel flˈIwˌiːl
four fˈɔː
from fɹəm
gain ɡˈAn
gains ɡˈAnz
gearbox ɡˈɪəbˌɒks
generator ʤˈɛnəɹˌAtə
gravitational ɡɹˌævɪtˈAʃənəl
half hˈɑːf
halves hˈɑːvz
heat hˈiːt
holds hˈQldz
in ɪn
input ˈɪnpʊt
is ɪz
its ɪts
laser lˈAzə
lift lˈɪft
lifting lˈɪftɪŋ
lifts lˈɪfts
light lˈIt
load lˈQd
loads lˈQdz
loses lˈuːzɪz
losing lˈuːzɪŋ
loss lˈɒs
mass mˈæs
matches mˈæʧɪz
matching mˈæʧɪŋ
mixed mˈɪkst
motor mˈQtə
much mˈʌʧ
of əv
on ɒn
one wˈʌn
only ˈQnli
output ˈaʊtpʊt
panel pˈænəl
plus plˈʌs
potential pətˈɛnʃəl
powers pˈaʊəz
quarter kwˈɔːtə
quarters kwˈɔːtəz
receives ɹɪsˈiːvz
regenerative ɹɪʤˈɛnəɹətɪv
releases ɹɪlˈiːsɪz
remainder ɹɪmˈAndə
remaining ɹɪmˈAnɪŋ
removes ɹɪmˈuːvz
respiration ɹˌɛspɪɹˈAʃən
rest ɹˈɛst
root ɹˈuːt
salt sˈɒlt
sampled sˈɑːmpəld
sampling sˈɑːmplɪŋ
sector sˈɛktə
sectors sˈɛktəz
seed sˈiːd
seedling sˈiːdlɪŋ
shaded ʃˈAdɪd
shaft ʃˈɑːft
solar sˈQlə
solution səlˈuːʃən
spans spˈænz
split splˈɪt
spring spɹˈɪŋ
starts stˈɑːts
stem stˈɛm
store stˈɔː
stores stˈɔːz
supplies səplˈIz
takes tˈAks
that ðˈæt
the ðə
third θˈɜːd
thirds θˈɜːdz
this ðɪs
three θɹˈiː
through θɹˈuː
times tˈImz
to tə
trolley tɹˈɒli
turn tˈɜːn
twice twˈIs
two tˈuː
unshaded ʌnʃˈAdɪd
volume vˈɒljuːm
winch wˈɪnʧ
with wɪð
work wˈɜːk
six sˈɪks
seven sˈɛvən
eight ˈAt
nine nˈIn
"""
WORDS.update(dict(line.split() for line in LEXICON.strip().splitlines()))
DIGITS = 'one two three four five six seven eight nine'.split()

def normalise(text):
    return re.sub(r"[A-Za-zΩ]+(?:'s)?", lambda m: m[0] if re.fullmatch(r"[A-ZΩ](?:'s)?", m[0]) else m[0].lower(), text.replace("’", "'"))

def phonemes(text):
    return re.sub(r"[A-Za-zΩ]+(?:'s)?", lambda m: WORDS[m[0]], text)

def vocabulary():
    # Only record the phrases each lane actually uses. A full take of each
    # original trial and each headphone clause preserves the speaker's
    # intonation for the ten known trials. Fresh trials reuse connected phrases.
    js = """
    let seed = 3249832;
    const rng=() => ((seed=Math.imul(1664525,seed)+1013904223)>>>0)/2**32;
    const sets = [new Set(),new Set(),new Set()];
    for(const engine of [require('./physics.js'),...Object.values(require('./subjects.js'))]){
      for(const links of ['mixed',1,2,3])for(const rate of [0,1]){
        for(let i=0;i<20;i++){
          for(const row of engine.generate({count:75,n:1,links,rate,rng})){
            row.clauses.forEach((text,i)=>{sets[0].add(text);sets[i].add(text)});
          }
        }
      }
    }
    console.log(JSON.stringify([sets.map(s=>[...s]),require('./guided.js')]));
    """
    lines, original = json.loads(subprocess.check_output(["node","-e",js], cwd=ROOT))
    labels = {key for key in WORDS if key[0].isupper()}
    banks = []
    for lane, samples in enumerate(lines):
        keys = labels.copy()
        for sample in samples:
            for chunk in re.split(r"\b[A-ZΩ](?:'s)?\b|[,.]", normalise(sample)):
                # Keep the quantity names and fractions independently reusable.
                for piece in re.split(r"(?<= equals) |(?<= matches) |(?<= plus) ", chunk.strip()):
                    tokens = piece.split()
                    keys.update(tokens)
                    for i in range(0, len(tokens), 10):
                        keys.add(' '.join(tokens[i:i+10]))
        for row in original:
            if lane == 0:
                keys.add(normalise(row['text']))
            keys.add(normalise(row['clauses'][lane]))
        banks.append(sorted(keys))
    return banks

def asset(directory, name):
    file = directory / name
    if not file.exists():
        subprocess.run(['curl', '--retry', '3', '--fail', '--location', '--silent',
                        '--show-error', SOURCE + name, '-o', str(file)], check=True)
    if hashlib.sha256(file.read_bytes()).hexdigest() != ASSETS[name]:
        raise ValueError('Wrong model asset: ' + name)
    return file


class Reader:
    def __init__(self, folder, lane):
        import numpy as np
        import onnxruntime as rt
        model, styles = (asset(folder, name) for name in ASSETS)
        opts = rt.SessionOptions()
        opts.intra_op_num_threads = 3
        opts.inter_op_num_threads = 1
        self.session = rt.InferenceSession(str(model), opts, providers=['CPUExecutionProvider'])
        meta = self.session.get_modelmeta().custom_metadata_map
        self.vocab = json.loads(meta['kokoro_config'])['vocab']
        self.styles = np.load(styles, allow_pickle=False)[VOICES[lane]]
        self.inputs = {x.name:x.type for x in self.session.get_inputs()}
        print('Voice', VOICES[lane], self.styles.shape, self.inputs, flush=True)

    def say(self, script):
        import numpy as np
        ids = [self.vocab[ch] for ch in script]
        vector = self.styles[len(ids)-1].reshape(1,256)
        key = 'input_ids' if 'input_ids' in self.inputs else 'tokens'
        feeds = {key:[[0, *ids, 0]], 'style':vector, 'speed':[1.02]}
        dtypes = {'tensor(float)':np.float32, 'tensor(int64)':np.int64, 'tensor(int32)':np.int32}
        values = {tag:np.asarray(v, dtype=dtypes[self.inputs[tag]]) for tag,v in feeds.items()}
        audio, durations = self.session.run(None, values)
        return audio.ravel(), durations.ravel()

    def phrases(self, keys):
        # A well-defined stop on both sides of the separator keeps the
        # consonant of a letter or digit out of the next reading. An
        # unvoiced /p/ has a natural closure before its release. Render a
        # short carrier word between readings and discard the whole word.
        import numpy as np
        carrier = 'pˈɒp'
        script = carrier + '. '
        spans = []
        for key in keys:
            start = len(script)
            script += phonemes(key)
            spans.append((key, start, len(script)))
            script += ', ' + carrier + '. '
        pcm, times = self.say(script.rstrip())
        # Index 0 of the duration vector is the initial padding token.
        # The cumulative value at n is the start of character n.
        edges = np.rint(np.cumsum(times) * (len(pcm)/times.sum())).astype(int)

        def cut(start, stop, before):
            size = HZ//100
            candidates = np.arange(max(0,start), max(start+1,stop-size), HZ//500)
            sigma = np.array([np.std(pcm[i:i+size]) for i in candidates])
            quiet = candidates[sigma <= max(.00035, sigma.min()*1.5)]
            # Stay near the spoken phrase if there is a choice between two
            # quiet stretches on opposite sides of the release of a stop.
            return int(quiet[len(quiet)*(3 if before else 1)//4]) + size//2

        for key, start, stop in spans:
            # Place the first cut after the carrier, and the second before
            # the next carrier. Never use a cut inside a neighbouring word.
            left = cut(edges[start-2]-HZ//100, edges[start]+HZ//50, True)
            right = cut(edges[stop]-HZ//50, edges[stop+2]+HZ//50, False)
            yield key, pcm[left:right]


def clear_speech(samples):
    import numpy as np
    hz = HZ
    # Remove rumble, gently reduce low-mid masking and lift speech detail.
    # Tame the narrow high-frequency emphasis around 10.5 kHz.
    def filter_at(f, q, db=None):
        w = 2*math.pi*f/hz
        c, alpha = math.cos(w), math.sin(w)/(2*q)
        amp = 1 if db is None else 10**(db/40)
        a0, a1, a2 = 1+alpha/amp, -2*c, 1-alpha/amp
        if db is None:
            b0, b1, b2 = (1+c)*.5, -(1+c), (1+c)*.5
        else:
            b0, b1, b2 = 1+alpha*amp, -2*c, 1-alpha*amp
        return b0/a0, b1/a0, b2/a0, a1/a0, a2/a0
    x=np.asarray(samples,dtype=float)
    # The synthesiser's quiet lead can have a different DC level from the
    # whole sentence. Match the pre-roll to it so the high-pass starts at
    # rest. If speech begins immediately, leave its onset intact.
    lead = x[:hz//50]
    x = x - (np.mean(lead) if np.std(lead)<.0005 else np.mean(x))
    # FFT evaluation of causal transfer function. Use at least 100 ms
    # of trailing zero padding to prevent wraparound.
    n=1 << (len(x)+hz//10-1).bit_length()
    z=np.exp(-2j*np.pi*np.fft.rfftfreq(n))
    z2=z*z
    spectrum=np.fft.rfft(x,n)
    for b0,b1,b2,a1,a2 in (filter_at(72,math.sqrt(.5)),
                            filter_at(395,.88,-2.25),
                            filter_at(2570,.82,2.7),
                            filter_at(10500,.81,-2.25)):
        spectrum *= (b0+b1*z+b2*z2)/(1+a1*z+a2*z2)
    return np.fft.irfft(spectrum,n)[:len(x)]


def master(pcm):
    import numpy as np
    clip = clear_speech(pcm)
    peak = np.max(np.abs(clip))
    # Preserve quiet fricatives. Smooth residual DC and gently taper the
    # outer four milliseconds, leaving natural gaps inside a phrase intact.
    active = np.flatnonzero(np.abs(clip)>max(.0006, peak*.008))
    # Ignore a tiny filter transient only when a complete quiet interval
    # separates it from speech. Keep soft /s/ and /f/ attached to the word.
    if (len(clip)>HZ*.14 and np.max(np.abs(clip[:HZ//40]))<peak*.03
            and np.max(np.abs(clip[HZ//40:HZ//10]))<peak*.005):
        active = active[active >= HZ//10]
    if not len(active):
        raise ValueError("Silent recording")
    clip = clip[max(0,active[0]-HZ//90):active[-1]+1+HZ//65].copy()
    if len(clip)<HZ//24:
        raise ValueError("Truncated reading")
    clip -= np.mean(clip)
    clip *= min(.137/np.sqrt(np.mean(clip**2)), .83/np.max(np.abs(clip)))
    fade = np.sin(np.linspace(0,np.pi/2,HZ//250))**2
    clip[:len(fade)] *= fade
    clip[-len(fade):] *= fade[::-1]
    return np.rint(clip*32767).astype('<i2').tobytes()


def generate(lane, directory):
    out = directory / str(lane)
    out.mkdir(exist_ok=True, parents=True)
    keys = vocabulary()[lane]
    voice = Reader(directory, lane)
    for i,(_,raw) in enumerate(voice.phrases(DIGITS),1):
        with wave.open(str(out/f'digit-{i}.wav'),'wb') as wav:
            wav.setparams((1,2,HZ,0,'NONE','not compressed'))
            wav.writeframes(master(raw))
    bank = {}
    def put(key, raw):
        pcm = master(raw)
        if len(pcm) < HZ*.18 or len(pcm) > HZ*(1.5+1.6*len(key.split())):
            print('Check timing',key, round(len(pcm)/(HZ*2),3))
        bank[key] = base64.b64encode(pcm).decode('ascii')
    # A short alphabet run keeps vowel-only labels and their possessives
    # unambiguous. W and omega have several syllables and use the same pace.
    for suffix in ('', "'s"):
        items = [ch+suffix for ch in string.ascii_uppercase+'Ω']
        for offset in range(0,len(items),9):
            for key,raw in voice.phrases(items[offset:offset+9]):
                put(key,raw)
    short = []
    for key in keys:
        if key in bank:
            continue
        if any(c.isupper() for c in key) and ' ' in key or key.endswith('.'):
            script = phonemes(key)
            put(key, voice.say(script if script.endswith(('.',',')) else script+',')[0])
        else:
            short.append(key)
    # Avoid a run of very similar readings, such as all the fractions, in
    # one synthesis context. The fixed stride makes later rebuilds stable.
    order = [key for i in range(5) for key in short[i::5]]
    for offset in range(0,len(order),5):
        for key,raw in voice.phrases(order[offset:offset+5]):
            put(key,raw)
        if offset%50 == 0:
            print(len(bank), 'of',len(keys),flush=True)
    # In "starts", "stores", "spans" and similar words, the silent
    # closure of /t/ or /p/ can be mistaken for the beginning of a word.
    # Use an uninterrupted take including the entire initial /s/. Keep
    # the rest of the batches together so their intonation is unchanged.
    for key in short:
        if key.startswith(('st', 'sp')):
            put(key, voice.say(phonemes(key)+',')[0])
    if set(bank)!=set(keys):
        raise ValueError("Missing speech")
    (out/'readings.json').write_text(json.dumps(bank, sort_keys=True, separators=(',',':')))
    print(VOICES[lane], len(bank), 'complete')


def marker():
    files = ['scripts/build-voices.py','scripts/build-numbers.py','physics.js','subjects.js','guided.js']
    version = hashlib.sha256(b''.join((ROOT/name).read_bytes() for name in files)).hexdigest()
    return '// British English · Kokoro · Emma / Isabella / Alice · '+version+'\n'


def pack_pcm(pcm):
    """Lossless Rice coding of 16-bit PCM. Each clip is independently seekable."""
    import numpy as np
    x = np.frombuffer(pcm, dtype='<i2')
    # Use the smaller of first and second differences per 128 samples.
    # Differences wrap modulo 65536. The decoder restores the exact bits.
    delta = np.diff(x, prepend=np.int16(0))
    accel = np.diff(delta, prepend=np.int16(0))
    residual = np.stack([delta, accel]).astype(np.int32)
    unsigned = (residual << 1) ^ (residual >> 15)
    blocks = np.pad(unsigned, ((0,0),(0, -len(x)%128))).reshape(2, -1, 128)
    means = blocks.mean(axis=2)
    which = means.argmin(axis=0)
    index = np.arange(len(which))
    samples = blocks[which, index].ravel()[:len(x)]
    k = np.clip(np.floor(np.log2(means[which,index]+1)), 0, 15).astype(np.int32)
    # One byte per block followed by one contiguous MSB-first Rice bitstream.
    params = (which * 16 + k).astype('u1')
    widths = np.repeat(k, 128)[:len(x)]
    ends = np.cumsum((samples >> widths) + 1 + widths)
    bits = np.zeros(ends[-1], dtype='u1')
    bits[ends-widths-1] = 1
    for i in range(int(k.max())):
        mask = widths > i
        bits[ends[mask]-1-i] = (samples[mask] >> i) & 1
    data = len(x).to_bytes(4, 'little') + params.tobytes() + np.packbits(bits).tobytes()
    return base64.b64encode(data).decode('ascii')


def write_bank(path, banks, first):
    checksum = hashlib.sha256()
    packed = []
    for bank in banks:
        dest = {}
        for key in sorted(bank):
            pcm = base64.b64decode(bank[key], validate=True)
            checksum.update(pcm)
            dest[key] = pack_pcm(pcm)
        packed.append(dest)
    # Keep the extra two voices out of the solo download. Offline editions
    # include both scripts. The verification hash is for unpacked samples.
    text = marker()
    if first == 0:
        text += f'globalThis.PHYSICS_VOICE_HZ={HZ};\n'
    text += 'globalThis.PHYSICS_VOICES ??= [];\n'
    text += 'globalThis.PHYSICS_PCM_HASH ??= [];\n'
    for lane, bank in enumerate(packed, first):
        text += f'globalThis.PHYSICS_VOICES[{lane}]='+json.dumps(bank,separators=(',',':'))+';\n'
    text += f'globalThis.PHYSICS_PCM_HASH[{first}]="{checksum.hexdigest()}";\n'
    path.write_text(text, encoding='utf8')
    print(f'{sum(map(len,banks))} lossless recordings · {path.stat().st_size:,} bytes')


def combine(directory):
    banks = [json.loads((directory/str(i)/'readings.json').read_text()) for i in range(3)]
    for keys, bank in zip(vocabulary(), banks, strict=True):
        if set(keys)!=set(bank):
            raise ValueError("Incomplete lane")
    write_bank(BANK, banks[:1], 0)
    write_bank(HEADPHONES, banks[1:], 1)
    subprocess.run(['python3', 'scripts/build-numbers.py', str(directory)], cwd=ROOT, check=True)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('directory', type=Path)
    cli.add_argument('stage', choices=['0','1','2','combine','check'])
    args = cli.parse_args()
    if args.stage=='check':
        for file in (BANK, HEADPHONES):
            if not file.exists():
                raise SystemExit(1)
            with file.open(encoding='utf8') as f:
                if f.readline() != marker():
                    raise SystemExit(1)
        return
    if args.stage=='combine':
        combine(args.directory)
    else:
        generate(int(args.stage), args.directory)


if __name__ == '__main__':
    main()
