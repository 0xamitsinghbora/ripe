"""
Encodes a sequence of 1280x720 PNG slide images into a smooth crossfaded
VP9 .webm video using Playwright's bundled ffmpeg-win64.exe and Pillow.

Usage:
  python scripts/render-videos/encode_webm.py <ffmpeg_exe> <output_webm> <fps> <fade_sec> <img1:dur1> [img2:dur2 ...]
"""
import io
import subprocess
import sys
from PIL import Image


def to_jpeg_bytes(im: Image.Image) -> bytes:
    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=94, subsampling=0)
    return buf.getvalue()


def main() -> None:
    if len(sys.argv) < 6:
        raise SystemExit("Expected: ffmpeg out fps fade_sec img:dur ...")

    ffmpeg_exe = sys.argv[1]
    out_path = sys.argv[2]
    fps = int(sys.argv[3])
    fade_sec = float(sys.argv[4])
    items: list[tuple[Image.Image, float]] = []
    for spec in sys.argv[5:]:
        img_path, dur_s = spec.rsplit(":", 1)
        im = Image.open(img_path).convert("RGB")
        items.append((im, float(dur_s)))

    w, h = items[0][0].size
    for i, (im, _) in enumerate(items):
        if im.size != (w, h):
            items[i] = (im.resize((w, h), Image.Resampling.LANCZOS), items[i][1])

    fade_frames = max(1, int(round(fade_sec * fps)))

    cmd = [
        ffmpeg_exe,
        "-y",
        "-f",
        "image2pipe",
        "-c:v",
        "mjpeg",
        "-r",
        str(fps),
        "-i",
        "pipe:0",
        "-c:v",
        "libvpx-vp9",
        "-b:v",
        "450k",
        "-deadline",
        "realtime",
        "-cpu-used",
        "8",
        "-an",
        out_path,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    assert proc.stdin is not None

    try:
        for idx, (im, dur) in enumerate(items):
            jpeg = to_jpeg_bytes(im)
            total_frames = max(1, int(round(dur * fps)))
            is_last = idx == len(items) - 1
            hold_frames = total_frames if is_last else max(1, total_frames - fade_frames)
            for _ in range(hold_frames):
                proc.stdin.write(jpeg)
            if not is_last:
                nxt = items[idx + 1][0]
                for f in range(1, fade_frames + 1):
                    t = f / (fade_frames + 1)
                    # Smoothstep easing for gentle crossfade
                    alpha = t * t * (3.0 - 2.0 * t)
                    blended = Image.blend(im, nxt, alpha)
                    proc.stdin.write(to_jpeg_bytes(blended))
        proc.stdin.close()
    except (BrokenPipeError, OSError):
        pass

    stderr = proc.stderr.read().decode("utf-8", errors="replace") if proc.stderr else ""
    code = proc.wait()
    if code != 0:
        raise SystemExit(f"ffmpeg failed ({code}): {stderr[-1000:]}")


if __name__ == "__main__":
    main()
