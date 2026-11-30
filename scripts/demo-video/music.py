"""Synthesizes an original, royalty-free music bed for the demo video.

Warm, unobtrusive and steady: a I-vi-IV-V loop in D major at 92 BPM with a pad,
soft electric-piano arpeggios, a sub bass and light percussion. The groove enters
after the opening card and steps back for the closing card.

Usage: python scripts/demo-video/music.py <duration_seconds> <out.wav>
"""

import sys
import wave

import numpy as np
from scipy.signal import butter, sosfilt

SR = 48_000
BPM = 92
BEAT = 60 / BPM
BAR = 4 * BEAT
rng = np.random.default_rng(7)  # fixed seed: the same track every render


def midi(note: int) -> float:
    return 440.0 * 2 ** ((note - 69) / 12)


# Dmaj7, Bm7, Gmaj7, A6 as MIDI notes (voiced around middle C), with bass roots.
CHORDS = [
    ([62, 66, 69, 73], 38),
    ([59, 62, 66, 69], 35),
    ([55, 59, 62, 66], 31),
    ([57, 61, 64, 66], 33),
]


def lowpass(x: np.ndarray, cutoff: float) -> np.ndarray:
    return sosfilt(butter(2, cutoff, 'low', fs=SR, output='sos'), x)


def highpass(x: np.ndarray, cutoff: float) -> np.ndarray:
    return sosfilt(butter(2, cutoff, 'high', fs=SR, output='sos'), x)


def add(track: np.ndarray, start: float, sound: np.ndarray) -> None:
    i = int(start * SR)
    if i >= len(track):
        return
    end = min(len(track), i + len(sound))
    track[i:end] += sound[: end - i]


def pad_note(freq: float, length: float) -> np.ndarray:
    t = np.arange(int(length * SR)) / SR
    voice = sum(np.sin(2 * np.pi * freq * d * t + rng.uniform(0, 6.28)) for d in (0.997, 1.0, 1.004))
    voice += 0.25 * np.sin(2 * np.pi * freq * 2 * t)
    env = np.minimum(1, t / 0.9) * np.minimum(1, (length - t) / 0.6)
    return voice * env / 3


def piano(freq: float, length: float = 1.4) -> np.ndarray:
    t = np.arange(int(length * SR)) / SR
    tone = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 2 * t) + 0.12 * np.sin(2 * np.pi * freq * 3 * t)
    env = (1 - np.exp(-t / 0.004)) * np.exp(-t / 0.45)
    return tone * env


def bass(freq: float, length: float) -> np.ndarray:
    t = np.arange(int(length * SR)) / SR
    env = (1 - np.exp(-t / 0.01)) * np.exp(-t / 0.9)
    return (np.sin(2 * np.pi * freq * t) + 0.2 * np.sin(2 * np.pi * freq * 2 * t)) * env


def kick() -> np.ndarray:
    t = np.arange(int(0.35 * SR)) / SR
    freq = 45 + 70 * np.exp(-t / 0.04)
    return np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t / 0.12)


def hat() -> np.ndarray:
    n = int(0.06 * SR)
    noise = highpass(rng.standard_normal(n), 7000)
    return noise * np.exp(-np.arange(n) / SR / 0.018)


def render(duration: float) -> np.ndarray:
    n = int(duration * SR)
    pad = np.zeros(n)
    keys_l = np.zeros(n)
    keys_r = np.zeros(n)
    low = np.zeros(n)
    drums = np.zeros(n)

    groove_in = 4.0  # after the opening card
    groove_out = duration - 6.0  # the closing card gets pad and keys only

    bar = 0
    while bar * BAR < duration:
        start = bar * BAR
        notes, root = CHORDS[bar % 4]
        for note in notes:
            add(pad, start, pad_note(midi(note), BAR + 0.4))

        # Arpeggio in eighths: up through the chord, then back, an octave above.
        pattern = [0, 1, 2, 3, 2, 1, 2, 3]
        for step, idx in enumerate(pattern):
            at = start + step * BEAT / 2
            if at >= duration - 1.0:
                break
            velocity = 0.55 if step % 2 == 0 else 0.4
            sound = piano(midi(notes[idx] + 12)) * velocity
            add(keys_l, at, sound)
            add(keys_r, at + 0.012, sound * 0.9)  # a touch of width

        if groove_in <= start < groove_out:
            add(low, start, bass(midi(root), BEAT * 1.9))
            add(low, start + 2 * BEAT, bass(midi(root), BEAT * 1.9))
            for beat in range(4):
                if beat in (0, 2):
                    add(drums, start + beat * BEAT, kick() * 0.9)
                add(drums, start + beat * BEAT + BEAT / 2, hat() * 0.22)
        bar += 1

    pad = lowpass(pad, 1800) * 0.16
    keys_l = lowpass(keys_l, 4200) * 0.2
    keys_r = lowpass(keys_r, 4200) * 0.2
    low = lowpass(low, 220) * 0.38

    left = pad + keys_l + low + drums * 0.5
    right = pad + keys_r + low + drums * 0.5
    stereo = np.stack([left, right], axis=1)

    # Fade in over the first second, out over the last three.
    t = np.arange(n) / SR
    fade = np.minimum(1, t / 1.0) * np.minimum(1, (duration - t) / 3.0)
    stereo *= fade[:, None]
    return stereo / (np.max(np.abs(stereo)) + 1e-9) * 0.8


def main() -> None:
    duration = float(sys.argv[1])
    out = sys.argv[2]
    audio = (render(duration) * 32767).astype(np.int16)
    with wave.open(out, 'wb') as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(audio.tobytes())


if __name__ == '__main__':
    main()
