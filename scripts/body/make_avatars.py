"""Builds the goal avatars (body fat x muscle level) from the original art.

The source female pictures barely differ, so fit/average/obese are reshaped
(horizontal warps of torso, legs, arms and face). Muscle levels
the art lacks are made the same way. Output: goal_<sex>_<fat>_<muscle>.jpg

Usage: python scripts/body/make_avatars.py     (needs numpy, pillow)
"""

import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(HERE, "source")
DIR = os.path.join(HERE, "..", "..", "assets", "images", "digital_twin")


def load(name):
    return np.asarray(Image.open(os.path.join(SOURCE, name + ".jpg")).convert("RGB"), np.float32)


def save(name, a):
    # Extend the backdrop sideways so a wide frame can still show head to thighs.
    pad = int(a.shape[1] * 0.36)
    soft = blur(a, 10)
    a = np.concatenate([np.repeat(soft[:, :1], pad, 1), a, np.repeat(soft[:, -1:], pad, 1)], 1)
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    im = im.resize((1100, 1147), Image.LANCZOS)
    im.save(os.path.join(DIR, f"goal_{name}.jpg"), quality=86)


def sample(a, x, y):
    h, w, _ = a.shape
    x, y = np.clip(x, 0, w - 1.001), np.clip(y, 0, h - 1.001)
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    return ((a[y0, x0] * (1 - fx) + a[y0, x0 + 1] * fx) * (1 - fy)
            + (a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x0 + 1] * fx) * fy)


def smoothstep(v, lo, hi):
    t = np.clip((v - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def widen(a, center, profile, inner, outer):
    """Stretches around `center` by profile(y); fades to nothing at `outer`."""
    h, w, _ = a.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    v = yy / h
    ys, ss = zip(*profile)
    s = np.interp(v, ys, ss)
    u = xx / w
    d = u - center
    fade = smoothstep(np.abs(d), inner, outer)
    k = 1 / s + (1 - 1 / s) * fade
    return sample(a, (center + d * k) * w, yy)


def reshape_female(a, amount):
    """amount: 0 = as drawn, 1 = very heavy; negative slims."""
    t = amount
    torso = [(0, 1), (0.10, 1), (0.16, 1 + 0.12 * t), (0.22, 1 + 0.10 * t), (0.27, 1 + 0.06 * t),
             (0.33, 1 + 0.26 * t), (0.39, 1 + 0.55 * t), (0.43, 1 + 0.55 * t), (0.48, 1 + 0.34 * t),
             (0.53, 1 + 0.26 * t), (0.60, 1 + 0.2 * t), (0.70, 1 + 0.08 * t), (0.80, 1), (1, 1)]
    a = widen(a, 0.5, torso, 0.12, 0.42)
    legs = [(0, 1), (0.50, 1), (0.56, 1 + 0.16 * t), (0.66, 1 + 0.18 * t), (0.76, 1 + 0.2 * t), (0.84, 1 + 0.06 * t), (0.88, 1), (1, 1)]
    for side in (-1, 1):
        a = widen(a, 0.5 + side * (0.075 + 0.01 * t), legs, 0.05, 0.16)
    return a


def soften(a, amount):
    """Fades abs and chest lines under a layer of fat."""
    h, w, _ = a.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    v, u = yy / h, xx / w - 0.5
    torso = smoothstep(v, 0.265, 0.30) * (1 - smoothstep(v, 0.412, 0.422)) * (1 - smoothstep(np.abs(u), 0.075, 0.1))
    thighs = smoothstep(v, 0.545, 0.56) * (1 - smoothstep(v, 0.64, 0.68)) * (1 - smoothstep(np.abs(np.abs(u) - 0.078), 0.04, 0.06))
    arms = smoothstep(v, 0.25, 0.28) * (1 - smoothstep(v, 0.44, 0.48)) * (1 - smoothstep(np.abs(np.abs(u) - 0.175), 0.015, 0.03))
    k = np.clip(torso + thighs + arms, 0, 1)[..., None] * amount
    # Average skin with skin only, and stay off the silhouette, so edges stay crisp.
    skin = smoothstep(a[..., 0] - a[..., 2], 44, 62)[..., None]
    smooth = blur(a * skin, 22) / (blur(skin, 22) + 1e-3)
    k = k * smoothstep(blur(skin, 5), 0.8, 0.99)[..., 0:1]
    # Keep the navel and nipples.
    for nx, ny in ((0, 0.394), (-0.056, 0.3), (0.056, 0.3)):
        k = k * (1 - np.exp(-(((u - nx) / 0.016) ** 2 + ((v - ny) / 0.009) ** 2)))[..., None]
    return a * (1 - k) + smooth * k


def reshape_male(a, amount):
    """Adds fat to the front-facing male: belly first, then everything else."""
    t = amount
    a = soften(a, min(1, 0.6 + t * 0.4))
    body = [(0, 1), (0.08, 1), (0.14, 1 + 0.1 * t), (0.18, 1 + 0.36 * t), (0.21, 1 + 0.2 * t), (0.25, 1 + 0.06 * t),
            (0.31, 1 + 0.28 * t), (0.37, 1 + 0.6 * t), (0.42, 1 + 0.64 * t), (0.47, 1 + 0.5 * t), (0.53, 1 + 0.38 * t),
            (0.62, 1 + 0.18 * t), (0.74, 1 + 0.06 * t), (0.8, 1), (1, 1)]
    a = widen(a, 0.5, body, 0.2, 0.48)
    legs = [(0, 1), (0.5, 1), (0.56, 1 + 0.22 * t), (0.66, 1 + 0.22 * t), (0.76, 1 + 0.18 * t), (0.83, 1), (1, 1)]
    for side in (-1, 1):
        a = widen(a, 0.5 + side * (0.078 + 0.016 * t), legs, 0.05, 0.16)
    # Round the belly and chest with light.
    h, w, _ = a.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    v, u = yy / h, xx / w - 0.5
    half = 0.105 * (1 + 0.6 * t)
    inside = 1 - smoothstep(np.abs(u), half * 0.75, half * 1.02)
    skin = smoothstep(a[..., 0] - a[..., 2], 30, 60)
    sag = 0.426 - 0.010 * (u / half) ** 2
    light = 0.10 * np.exp(-((v - 0.375) / 0.03) ** 2 - (u / (half * 0.6)) ** 2)
    light -= 0.36 * np.exp(-((v - sag) / 0.008) ** 2)
    breast = 0.318 - 0.10 * (np.abs(u) - 0.055) ** 2 / 0.03
    light -= 0.20 * np.exp(-((v - breast) / 0.006) ** 2 - ((np.abs(u) - 0.06) / 0.034) ** 2)
    light -= 0.12 * smoothstep(np.abs(u), half * 0.6, half) * smoothstep(v, 0.33, 0.37) * (1 - smoothstep(v, 0.42, 0.43))
    return a * (1 + light * t * inside * skin)[..., None]


def blur(a, r):
    """Box blur, twice: close enough to a gaussian."""
    for _ in range(2):
        for ax in (0, 1):
            p = np.pad(a, [(r + 1, r) if k == ax else (0, 0) for k in range(3)], mode="edge")
            c = np.cumsum(p, axis=ax)
            n = a.shape[ax]
            hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=ax)
            lo = np.take(c, np.arange(0, n), axis=ax)
            a = (hi - lo) / (2 * r + 1)
    return a


def define(a, amount, half=0.3, y0=0.24, y1=0.72):
    """Deepens the light and shade of the skin so muscle reads."""
    h, w, _ = a.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    v, u = yy / h, np.abs(xx / w - 0.5)
    mask = smoothstep(v, y0, y0 + 0.05) * (1 - smoothstep(v, y1, y1 + 0.06)) * (1 - smoothstep(u, half, half + 0.06))
    skin = smoothstep(a[..., 0] - a[..., 2], 35, 70) * mask
    luma = a.mean(-1, keepdims=True)
    detail = np.clip(luma - blur(luma, 16), -26, 26)
    return a + detail * amount * skin[..., None]


def muscle(a, t, shoulder, arm, leg=1.0):
    """Broader shoulders and back, thicker arms and legs, same waist.

    shoulder: height of the deltoids. arm: (y, distance from centre) points.
    """
    k = shoulder
    a = widen(a, 0.5, [(0, 1), (k - 0.09, 1), (k - 0.055, 1 + 0.05 * t), (k, 1 + 0.16 * t), (k + 0.06, 1 + 0.12 * t), (k + 0.12, 1), (1, 1)], 0.14, 0.44)
    ys, xs = zip(*arm)
    mid = (ys[0] + ys[-1]) / 2
    arm_profile = [(0, 1), (ys[0] - 0.02, 1), (ys[0] + 0.03, 1 + 0.3 * t), (mid, 1 + 0.26 * t), (ys[-1], 1), (1, 1)]
    h = a.shape[0]
    centers = np.interp(np.arange(h) / h, ys, xs)[:, None]
    for side in (-1, 1):
        a = widen(a, 0.5 + side * centers, arm_profile, 0.03, 0.085)
    legs = [(0, 1), (0.46, 1), (0.51, 1 + 0.06 * t * leg), (0.56, 1 + 0.12 * t * leg), (0.64, 1 + 0.1 * t * leg), (0.74, 1 + 0.1 * t * leg), (0.82, 1), (1, 1)]
    for side in (-1, 1):
        a = widen(a, 0.5 + side * 0.078, legs, 0.05, 0.16)
    return a


ARM_OUT = [(0.28, 0.135), (0.34, 0.185), (0.41, 0.25), (0.48, 0.32)]
ARM_DOWN = [(0.27, 0.165), (0.34, 0.18), (0.42, 0.195), (0.50, 0.205)]
LEVELS = ("beginner", "intermediate", "advanced")


def plain_edges(a):
    """Paints out the dark curtains at both sides of the female studio."""
    w = a.shape[1]
    n = int(w * 0.10)
    soft = blur(a, 10)
    a = a.copy()
    ramp = np.linspace(0, 1, n // 2)[None, :, None]
    a[:, :n] = soft[:, n:n + 1]
    a[:, -n:] = soft[:, -n - 1:-n]
    a[:, n:n + n // 2] = a[:, n:n + 1] * 0 + soft[:, n:n + 1] * (1 - ramp) + a[:, n:n + n // 2] * ramp
    a[:, -n - n // 2:-n] = soft[:, -n - 1:-n] * ramp + a[:, -n - n // 2:-n] * (1 - ramp)
    return a


def thin(a, shoulder, arm):
    """An underweight body: narrow frame, slight limbs, little definition."""
    a = widen(a, 0.5, [(0, 1), (0.16, 1), (shoulder - 0.03, 0.97), (shoulder + 0.04, 0.91), (0.39, 0.89), (0.46, 0.87), (0.53, 0.89), (0.6, 0.95), (0.7, 1), (1, 1)], 0.16, 0.44)
    return muscle(a, -0.75, shoulder, arm, 1.9)


def build():
    """Muscle levels stay within what people reach without drugs."""
    lean, fit = load("male_lean_beginner"), load("male_fit_beginner")
    male_lean = {
        "beginner": lean,
        "intermediate": define(muscle(lean, 0.45, 0.27, ARM_DOWN), 0.25),
        "advanced": load("male_lean_intermediate"),
    }
    male_fit = {
        "beginner": fit,
        "intermediate": define(muscle(fit, 0.45, 0.27, ARM_DOWN), 0.2),
        "advanced": load("male_fit_intermediate"),
    }
    for level in LEVELS:
        save(f"male_lean_{level}", male_lean[level])
        save(f"male_fit_{level}", male_fit[level])
        save(f"male_average_{level}", reshape_male(male_fit[level], 0.45))
        save(f"male_obese_{level}", reshape_male(male_fit[level], 1.25))

    save("male_thin", thin(soften(fit, 0.75), 0.27, ARM_DOWN))

    # Women build mostly legs and hips; arms and shoulders change little.
    grown = {"beginner": (0.0, 0.0), "intermediate": (0.2, 0.25), "advanced": (0.4, 0.4)}
    athletic, regular, soft = load("female_athletic"), load("female_average"), load("female_chubby")
    save("female_thin", plain_edges(thin(regular, 0.30, ARM_OUT)))
    for level, (t, d) in grown.items():
        def grow(a, extra=0.0):
            return plain_edges(define(muscle(a, t + extra, 0.30, ARM_OUT, 2.2), d))

        save(f"female_lean_{level}", grow(athletic, -0.3))
        save(f"female_fit_{level}", grow(regular * (1 - t * 1.8) + athletic * t * 1.8))
        save(f"female_average_{level}", grow(reshape_female(soft, 0.3)))
        save(f"female_obese_{level}", grow(reshape_female(soft, 0.95)))


if __name__ == "__main__":
    build()
