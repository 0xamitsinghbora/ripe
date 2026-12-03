"""Builds the 48 goal avatars (sex x 6 body fat bands x 4 lifting levels).

Bands: ultra_lean, lean, fit, average, obese, severely_obese
Levels: never, beginner, intermediate, advanced
Output: assets/images/digital_twin/goal_<sex>_<fat>_<muscle>.jpg

Loads native renders from scripts/body/source/<sex>_<fat>_<muscle>.jpg whenever
present, falling back to foreground-masked OpenCV shaping/morphing on an untouched
studio backdrop for any slot without a dedicated render yet.

Usage: python scripts/body/make_avatars.py     (needs numpy, pillow, opencv-python)
"""

import os
import cv2
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(HERE, "source")
DIR = os.path.join(HERE, "..", "..", "assets", "images", "digital_twin")


def load_bgr(name):
    path = os.path.join(SOURCE, f"{name}.jpg")
    img = cv2.imread(path)
    if img is None:
        raise FileNotFoundError(path)
    return img


def load_or(name, fallback_fn):
    path = os.path.join(SOURCE, f"{name}.jpg")
    if os.path.exists(path):
        img = cv2.imread(path)
        if img is not None:
            return plain_edges(img)
    return fallback_fn()


def save(name, bgr):
    """Extends the studio backdrop sideways at native height so wide frames stay head-to-toe."""
    h, w = bgr.shape[:2]
    pad = int(w * 0.36)
    left_edge = cv2.GaussianBlur(bgr[:, :8], (1, 31), 0)[:, :1]
    right_edge = cv2.GaussianBlur(bgr[:, -8:], (1, 31), 0)[:, -1:]
    padded = np.concatenate(
        [np.repeat(left_edge, pad, axis=1), bgr, np.repeat(right_edge, pad, axis=1)],
        axis=1,
    )
    rgb = cv2.cvtColor(padded, cv2.COLOR_BGR2RGB)
    Image.fromarray(rgb).save(os.path.join(DIR, f"goal_{name}.jpg"), quality=91, subsampling=0)


def smoothstep(v, lo, hi):
    t = np.clip((v - lo) / (hi - lo), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def plain_edges(img):
    """Replaces dark side curtains in legacy female studio shots with seamless backdrop."""
    h, w = img.shape[:2]
    mid_col = img[h // 6 : h // 2, int(w * 0.14) : int(w * 0.16)].mean(axis=(0, 1))
    edge_col = img[h // 6 : h // 2, : int(w * 0.04)].mean(axis=(0, 1))
    if np.linalg.norm(mid_col - edge_col) < 12:
        return img
    out = img.astype(np.float32).copy()
    n = int(w * 0.115)
    blend = int(w * 0.03)
    left_ref = cv2.GaussianBlur(out[:, n : n + blend], (1, 31), 0)[:, :1]
    right_ref = cv2.GaussianBlur(out[:, w - n - blend : w - n], (1, 31), 0)[:, -1:]
    out[:, :n] = left_ref
    out[:, w - n :] = right_ref
    t = np.linspace(0, 1, blend, dtype=np.float32)[None, :, None]
    out[:, n : n + blend] = left_ref * (1 - t) + out[:, n : n + blend] * t
    out[:, w - n - blend : w - n] = out[:, w - n - blend : w - n] * (1 - t) + right_ref * t
    return np.clip(out, 0, 255).astype(np.uint8)


def body_fg_mask(img):
    """Extracts a clean foreground mask for the character using Lab color distance + GrabCut."""
    h, w = img.shape[:2]
    bg_left = np.median(img[:, : int(w * 0.06)], axis=1, keepdims=True)
    bg_right = np.median(img[:, int(w * 0.94) :], axis=1, keepdims=True)
    xs = np.linspace(0, 1, w, dtype=np.float32)[None, :, None]
    bg_est = bg_left * (1 - xs) + bg_right * xs

    lab_img = cv2.cvtColor(img, cv2.COLOR_BGR2Lab).astype(np.float32)
    lab_bg = cv2.cvtColor(np.clip(bg_est, 0, 255).astype(np.uint8), cv2.COLOR_BGR2Lab).astype(np.float32)
    dist = np.linalg.norm(lab_img - lab_bg, axis=-1)

    gc = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    gc[:, : int(w * 0.07)] = cv2.GC_BGD
    gc[:, int(w * 0.93) :] = cv2.GC_BGD
    gc[: int(h * 0.05), :] = cv2.GC_BGD
    gc[int(h * 0.96) :, :] = cv2.GC_BGD
    gc[dist < 8.0] = cv2.GC_PR_BGD
    gc[dist > 22.0] = cv2.GC_PR_FGD
    gc[int(h * 0.14) : int(h * 0.85), int(w * 0.45) : int(w * 0.55)] = cv2.GC_FGD

    bgd, fgd = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
    cv2.grabCut(img, gc, None, bgd, fgd, 4, cv2.GC_INIT_WITH_MASK)
    fg = np.where((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD), 1.0, 0.0).astype(np.float32)
    return cv2.GaussianBlur(fg, (5, 5), 0.9)


def extract_studio_bg(img, mask):
    """Fills behind the foreground character with the clean local studio backdrop."""
    h, w = img.shape[:2]
    bg = img.astype(np.float32).copy()
    m = cv2.dilate((mask > 0.04).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    xs = np.arange(w)
    for y in range(h):
        row_m = m[y]
        if row_m.any() and (~row_m).sum() > 20:
            valid = ~row_m
            for c in range(3):
                bg[y, :, c] = np.interp(xs, xs[valid], bg[y, valid, c])
    return cv2.GaussianBlur(bg, (35, 17), 0).astype(np.uint8)


def morph_female_fit(img_avg, img_ath, t_limbs, t_core):
    """Flow-aligned interpolation from female_average to female_athletic without ghosting."""
    g_a = cv2.cvtColor(img_avg, cv2.COLOR_BGR2GRAY)
    g_b = cv2.cvtColor(img_ath, cv2.COLOR_BGR2GRAY)
    flow_ab = cv2.calcOpticalFlowFarneback(g_a, g_b, None, 0.5, 4, 21, 5, 7, 1.5, 0)
    flow_ba = cv2.calcOpticalFlowFarneback(g_b, g_a, None, 0.5, 4, 21, 5, 7, 1.5, 0)
    h, w = g_a.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    mx_a, my_a = xx.copy(), yy.copy()
    for _ in range(4):
        fx = cv2.remap(flow_ab[..., 0], mx_a, my_a, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        fy = cv2.remap(flow_ab[..., 1], mx_a, my_a, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        mx_a, my_a = xx - t_limbs * fx, yy - t_limbs * fy

    mx_b, my_b = xx.copy(), yy.copy()
    for _ in range(4):
        fx = cv2.remap(flow_ba[..., 0], mx_b, my_b, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        fy = cv2.remap(flow_ba[..., 1], mx_b, my_b, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        mx_b, my_b = xx - (1 - t_limbs) * fx, yy - (1 - t_limbs) * fy

    w_a = cv2.remap(img_avg, mx_a, my_a, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    w_b = cv2.remap(img_ath, mx_b, my_b, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)

    v, u = yy / h, np.abs(xx / w - 0.5)
    core_mask = (
        smoothstep(v, 0.30, 0.34)
        * (1 - smoothstep(v, 0.41, 0.45))
        * (1 - smoothstep(u, 0.055, 0.095))
    )[..., None]
    t_map = t_limbs * (1 - core_mask) + t_core * core_mask
    return np.clip(w_a * (1 - t_map) + w_b * t_map, 0, 255).astype(np.uint8)


def shape_foreground(
    img,
    sex,
    fg=None,
    bg=None,
    t_muscle=0.0,
    t_define=0.0,
    t_slim=0.0,
    t_belly=0.0,
    t_heavy=0.0,
    t_untrained=0.0,
):
    """Shapes body geometry strictly inside the foreground mask on an untouched backdrop."""
    if fg is None:
        fg = body_fg_mask(img)
    if bg is None:
        bg = extract_studio_bg(img, fg)

    h, w = img.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    v, u = yy / h, xx / w
    dx = np.zeros((h, w), np.float32)
    dy = np.zeros((h, w), np.float32)

    if sex == "female":
        arm_ys = (0.27, 0.34, 0.41, 0.50)
        arm_ds = (0.145, 0.195, 0.255, 0.32)
        leg_cx = 0.080
        y_sh = (0.24, 0.28, 0.31, 0.35)
    else:
        arm_ys = (0.25, 0.33, 0.41, 0.50)
        arm_ds = (0.165, 0.190, 0.205, 0.215)
        leg_cx = 0.082
        y_sh = (0.20, 0.24, 0.28, 0.33)

    if t_muscle != 0.0:
        sh_prof = np.interp(v, y_sh, (0, 0.7, 1.0, 0))
        dx += (u - 0.5) * (-0.08 * t_muscle * sh_prof * (1 - smoothstep(np.abs(u - 0.5), 0.13, 0.24)))
        for side in (-1, 1):
            cx = np.interp(v, arm_ys, tuple(0.5 + side * d for d in arm_ds))
            arm_prof = np.interp(v, (arm_ys[0] - 0.01, arm_ys[0] + 0.03, arm_ys[1] + 0.01, arm_ys[2] + 0.01, arm_ys[3]), (0, 1.0, 0.9, 0.35, 0))
            w_arm = arm_prof * (1 - smoothstep(np.abs(u - cx), 0.025, 0.062))
            dx -= (u - cx) * (0.20 * t_muscle * w_arm)
            lcx = 0.5 + side * leg_cx
            leg_prof = np.interp(v, (0.46, 0.51, 0.57, 0.65, 0.73, 0.81), (0, 0.55, 1.0, 0.80, 0.70, 0))
            w_leg = leg_prof * (1 - smoothstep(np.abs(u - lcx), 0.045, 0.115))
            dx -= (u - lcx) * (0.16 * t_muscle * w_leg)

    if t_untrained != 0.0:
        # Narrower shoulders and slimmer limbs without slimming torso/belly
        sh_prof = np.interp(v, y_sh, (0, 0.8, 1.0, 0))
        dx += (u - 0.5) * (0.09 * t_untrained * sh_prof * (1 - smoothstep(np.abs(u - 0.5), 0.13, 0.24)))
        for side in (-1, 1):
            cx = np.interp(v, arm_ys, tuple(0.5 + side * d for d in arm_ds))
            arm_prof = np.interp(v, (arm_ys[0], arm_ys[1], arm_ys[2], arm_ys[3]), (0.7, 1.0, 0.8, 0))
            w_arm = arm_prof * (1 - smoothstep(np.abs(u - cx), 0.022, 0.060))
            dx += (u - cx) * (0.18 * t_untrained * w_arm)
            lcx = 0.5 + side * leg_cx
            leg_prof = np.interp(v, (0.48, 0.56, 0.66, 0.78), (0, 0.8, 0.9, 0))
            w_leg = leg_prof * (1 - smoothstep(np.abs(u - lcx), 0.04, 0.10))
            dx += (u - lcx) * (0.12 * t_untrained * w_leg)

    if t_slim != 0.0:
        waist_prof = np.interp(v, (0.24, 0.30, 0.38, 0.46, 0.53, 0.58), (0, 0.65, 1.0, 0.85, 0.5, 0))
        dx += (u - 0.5) * (0.13 * t_slim * waist_prof * (1 - smoothstep(np.abs(u - 0.5), 0.12, 0.22)))
        for side in (-1, 1):
            cx = np.interp(v, arm_ys, tuple(0.5 + side * d for d in arm_ds))
            arm_prof = np.interp(v, (arm_ys[0], arm_ys[1], arm_ys[2], arm_ys[3]), (0.8, 1.0, 0.65, 0))
            w_arm = arm_prof * (1 - smoothstep(np.abs(u - cx), 0.02, 0.055))
            dx += (u - cx) * (0.18 * t_slim * w_arm)
            lcx = 0.5 + side * leg_cx
            leg_prof = np.interp(v, (0.47, 0.53, 0.60, 0.70, 0.80), (0, 0.9, 1.0, 0.8, 0))
            w_leg = leg_prof * (1 - smoothstep(np.abs(u - lcx), 0.04, 0.10))
            dx += (u - lcx) * (0.16 * t_slim * w_leg)

    if t_belly != 0.0:
        # Gentle central belly fullness for skinny-fat female representation
        belly_v = np.exp(-((v - 0.405) / 0.045) ** 2)
        belly_u = 1.0 - smoothstep(np.abs(u - 0.5), 0.055, 0.145)
        dx -= (u - 0.5) * (0.18 * t_belly * belly_v * belly_u)
        dy -= 0.008 * t_belly * belly_v * belly_u

    if t_heavy != 0.0:
        # Severely obese (35+% M / 40+% F): heavier midsection, hips, thighs, upper arms
        torso_prof = np.interp(v, (0.24, 0.30, 0.36, 0.42, 0.47, 0.53, 0.60), (0, 0.25, 0.65, 1.0, 0.85, 0.55, 0))
        torso_u = 1.0 - smoothstep(np.abs(u - 0.5), 0.12, 0.22)
        dx -= (u - 0.5) * (0.28 * t_heavy * torso_prof * torso_u)
        # Slight downward belly hang
        dy -= 0.012 * t_heavy * np.exp(-((v - 0.425) / 0.04) ** 2) * (1.0 - smoothstep(np.abs(u - 0.5), 0.08, 0.16))
        for side in (-1, 1):
            lcx = 0.5 + side * (leg_cx + 0.015 * t_heavy)
            leg_prof = np.interp(v, (0.46, 0.52, 0.58, 0.66, 0.75, 0.82), (0, 0.55, 0.9, 0.85, 0.65, 0))
            w_leg = leg_prof * (1 - smoothstep(np.abs(u - lcx), 0.055, 0.13))
            dx -= (u - lcx) * (0.20 * t_heavy * w_leg)
            if sex == "female":
                cx = np.interp(v, arm_ys, tuple(0.5 + side * d for d in arm_ds))
                arm_prof = np.interp(v, (0.27, 0.33, 0.40, 0.48), (0.5, 0.9, 0.5, 0))
                w_arm = arm_prof * (1 - smoothstep(np.abs(u - cx), 0.025, 0.065))
                dx -= (u - cx) * (0.16 * t_heavy * w_arm)

    y_head_end = 0.20 if sex == "male" else 0.23
    body_zone = smoothstep(v, y_head_end, y_head_end + 0.03) * (1 - smoothstep(v, 0.81, 0.84))
    dx *= body_zone
    dy *= body_zone

    map_x = (u + dx) * w
    map_y = (v + dy) * h
    warped = cv2.remap(img, map_x, map_y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    warped_fg = cv2.remap(fg, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)

    if t_define > 0:
        luma = warped.mean(axis=-1, keepdims=True)
        base = cv2.GaussianBlur(luma, (31, 31), 9.0)[..., None]
        detail = np.clip(luma - base, -18.0, 18.0)
        skin = smoothstep(warped[..., 2] - warped[..., 0], 22.0, 48.0)
        zone = smoothstep(v, y_head_end + 0.02, y_head_end + 0.06) * (1 - smoothstep(v, 0.79, 0.82))
        warped = warped + detail * (t_define * 0.42) * (skin * zone * warped_fg)[..., None]

    m = np.clip((warped_fg - 0.20) / 0.45, 0, 1)[..., None]
    comp = bg.astype(np.float32) * (1 - m) + warped * m
    out = img.astype(np.float32) * (1 - body_zone[..., None]) + comp * body_zone[..., None]
    return np.clip(out, 0, 255).astype(np.uint8)


def build():
    os.makedirs(DIR, exist_ok=True)

    # ---------------- MALE (24) ----------------
    # 1. ultra_lean (<10%)
    save("male_ultra_lean_never", load_or("male_ultra_lean_never", lambda: load_bgr("male_thin")))
    save("male_ultra_lean_beginner", load_bgr("male_ultra_lean_beginner"))
    save("male_ultra_lean_intermediate", load_bgr("male_ultra_lean_intermediate"))
    save("male_ultra_lean_advanced", load_bgr("male_ultra_lean_advanced"))

    # 2. lean (10-15%)
    for level in ("never", "beginner", "intermediate", "advanced"):
        save(f"male_lean_{level}", load_bgr(f"male_lean_{level}"))

    # 3. fit (15-20%)
    for level in ("never", "beginner", "intermediate", "advanced"):
        save(f"male_fit_{level}", load_bgr(f"male_fit_{level}"))

    # 4. average (20-25%; never = skinny-fat)
    for level in ("never", "beginner", "intermediate", "advanced"):
        save(f"male_average_{level}", load_bgr(f"male_average_{level}"))

    # 5. obese (25-35%)
    m_ob_beg = load_bgr("male_obese_beginner")
    m_ob_int = load_bgr("male_obese_intermediate")
    m_ob_adv = load_bgr("male_obese_advanced")
    save("male_obese_never", load_or("male_obese_never", lambda: shape_foreground(m_ob_beg, "male", t_untrained=0.85)))
    save("male_obese_beginner", m_ob_beg)
    save("male_obese_intermediate", m_ob_int)
    save("male_obese_advanced", m_ob_adv)

    # 6. severely_obese (35+%)
    save("male_severely_obese_never", load_or("male_severely_obese_never", lambda: shape_foreground(m_ob_beg, "male", t_untrained=0.85, t_heavy=0.95)))
    save("male_severely_obese_beginner", load_or("male_severely_obese_beginner", lambda: shape_foreground(m_ob_beg, "male", t_heavy=0.95)))
    save("male_severely_obese_intermediate", load_or("male_severely_obese_intermediate", lambda: shape_foreground(m_ob_int, "male", t_heavy=0.95)))
    save("male_severely_obese_advanced", load_or("male_severely_obese_advanced", lambda: shape_foreground(m_ob_adv, "male", t_heavy=0.95)))

    # ---------------- FEMALE (24) ----------------
    f_thin = plain_edges(load_bgr("female_thin"))
    f_lean_beg = plain_edges(load_bgr("female_lean_beginner"))
    f_ath = plain_edges(load_bgr("female_athletic"))
    f_avg = plain_edges(load_bgr("female_average"))
    f_chub = plain_edges(load_bgr("female_chubby"))
    f_ob_beg = load_bgr("female_obese_beginner")

    fg_thin = body_fg_mask(f_thin)
    bg_thin = extract_studio_bg(f_thin, fg_thin)
    fg_lb = body_fg_mask(f_lean_beg)
    bg_lb = extract_studio_bg(f_lean_beg, fg_lb)
    fg_ath = body_fg_mask(f_ath)
    bg_ath = extract_studio_bg(f_ath, fg_ath)
    fg_avg = body_fg_mask(f_avg)
    bg_avg = extract_studio_bg(f_avg, fg_avg)
    fg_chub = body_fg_mask(f_chub)
    bg_chub = extract_studio_bg(f_chub, fg_chub)
    fg_ob = body_fg_mask(f_ob_beg)
    bg_ob = extract_studio_bg(f_ob_beg, fg_ob)

    # 1. ultra_lean (<20%)
    save("female_ultra_lean_never", load_or("female_ultra_lean_never", lambda: shape_foreground(f_thin, "female", fg_thin, bg_thin, t_slim=0.75)))
    save("female_ultra_lean_beginner", load_or("female_ultra_lean_beginner", lambda: shape_foreground(f_lean_beg, "female", fg_lb, bg_lb, t_slim=0.55, t_define=0.35)))
    save("female_ultra_lean_intermediate", load_or("female_ultra_lean_intermediate", lambda: shape_foreground(f_ath, "female", fg_ath, bg_ath, t_slim=0.45, t_define=0.55)))
    save("female_ultra_lean_advanced", load_or("female_ultra_lean_advanced", lambda: shape_foreground(f_ath, "female", fg_ath, bg_ath, t_slim=0.30, t_muscle=0.55, t_define=0.70)))

    # 2. lean (20-22%)
    save("female_lean_never", load_or("female_lean_never", lambda: shape_foreground(f_lean_beg, "female", fg_lb, bg_lb, t_untrained=0.65)))
    save("female_lean_beginner", f_lean_beg)
    save("female_lean_intermediate", load_or("female_lean_intermediate", lambda: f_ath))
    save("female_lean_advanced", load_or("female_lean_advanced", lambda: shape_foreground(f_ath, "female", fg_ath, bg_ath, t_muscle=0.65, t_define=0.55)))

    # 3. fit (22-26%)
    save("female_fit_never", load_or("female_fit_never", lambda: shape_foreground(f_avg, "female", fg_avg, bg_avg, t_untrained=0.65)))
    save("female_fit_beginner", f_avg)
    save("female_fit_intermediate", load_or("female_fit_intermediate", lambda: morph_female_fit(f_avg, f_ath, 0.45, 0.14)))
    save("female_fit_advanced", load_or("female_fit_advanced", lambda: morph_female_fit(f_avg, f_ath, 0.85, 0.34)))

    # 4. average (26-31%; never = skinny-fat)
    save("female_average_never", load_or("female_average_never", lambda: shape_foreground(f_chub, "female", fg_chub, bg_chub, t_untrained=0.75, t_belly=0.85)))
    save("female_average_beginner", f_chub)
    save("female_average_intermediate", load_or("female_average_intermediate", lambda: shape_foreground(f_chub, "female", fg_chub, bg_chub, t_muscle=0.42, t_define=0.25)))
    save("female_average_advanced", load_or("female_average_advanced", lambda: shape_foreground(f_chub, "female", fg_chub, bg_chub, t_muscle=0.85, t_define=0.45)))

    # 5. obese (32-40%)
    f_ob_int = shape_foreground(f_ob_beg, "female", fg_ob, bg_ob, t_muscle=0.40, t_define=0.20)
    f_ob_adv = shape_foreground(f_ob_beg, "female", fg_ob, bg_ob, t_muscle=0.82, t_define=0.38)
    save("female_obese_never", load_or("female_obese_never", lambda: shape_foreground(f_ob_beg, "female", fg_ob, bg_ob, t_untrained=0.75)))
    save("female_obese_beginner", f_ob_beg)
    save("female_obese_intermediate", load_or("female_obese_intermediate", lambda: f_ob_int))
    save("female_obese_advanced", load_or("female_obese_advanced", lambda: f_ob_adv))

    # 6. severely_obese (40+%)
    save("female_severely_obese_never", load_or("female_severely_obese_never", lambda: shape_foreground(f_ob_beg, "female", fg_ob, bg_ob, t_untrained=0.75, t_heavy=0.95)))
    save("female_severely_obese_beginner", load_or("female_severely_obese_beginner", lambda: shape_foreground(f_ob_beg, "female", fg_ob, bg_ob, t_heavy=0.95)))
    save("female_severely_obese_intermediate", load_or("female_severely_obese_intermediate", lambda: shape_foreground(f_ob_int, "female", None, None, t_heavy=0.95)))
    save("female_severely_obese_advanced", load_or("female_severely_obese_advanced", lambda: shape_foreground(f_ob_adv, "female", None, None, t_heavy=0.95)))


if __name__ == "__main__":
    build()
