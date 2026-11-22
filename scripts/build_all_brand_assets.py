import os
import subprocess
import cv2
import numpy as np
from PIL import Image

EDGE_PATH = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'

def generate_svg():
    img = cv2.imread('logo.jpeg', cv2.IMREAD_GRAYSCALE)
    squircle = img[185:880, 281:972]
    _, thresh = cv2.threshold(squircle, 150, 255, cv2.THRESH_BINARY)
    h, w = thresh.shape
    mask = np.zeros((h+2, w+2), np.uint8)
    cv2.floodFill(thresh, mask, (0, 0), 0)
    cv2.floodFill(thresh, mask, (w-1, 0), 0)
    cv2.floodFill(thresh, mask, (0, h-1), 0)
    cv2.floodFill(thresh, mask, (w-1, h-1), 0)

    contours, _ = cv2.findContours(thresh, cv2.RETR_TREE, cv2.CHAIN_APPROX_NONE)

    valid_contours = [c for c in contours if cv2.contourArea(c) > 500]
    all_points = np.vstack(valid_contours)
    x, y, bw, bh = cv2.boundingRect(all_points)

    target_size = 400.0
    scale = target_size / max(bw, bh)
    
    cx = x + bw / 2.0
    cy = y + bh / 2.0

    offset_x = 256.0 - cx * scale
    offset_y = 256.0 - cy * scale

    svg_paths = []
    for c in valid_contours:
        epsilon = 0.0006 * cv2.arcLength(c, True)
        approx = cv2.approxPolyDP(c, epsilon, True)
        path_d = []
        for j, pt in enumerate(approx):
            px = pt[0][0] * scale + offset_x
            py = pt[0][1] * scale + offset_y
            cmd = 'M' if j == 0 else 'L'
            path_d.append(f'{cmd}{px:.1f},{py:.1f}')
        path_d.append('Z')
        svg_paths.append(' '.join(path_d))

    full_d = ' '.join(svg_paths)
    svg_content = f'''<svg width="100%" height="100%" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="{full_d}" fill="currentColor" fill-rule="evenodd"/>
</svg>
'''
    target_svg = 'assets/svg/flow-logo.svg'
    with open(target_svg, 'w', encoding='utf-8') as f:
        f.write(svg_content)
    print(f'Wrote {target_svg}')
    with open('assets/svg/health-os-logo.svg', 'w', encoding='utf-8') as f:
        f.write(svg_content)
    return svg_content

def render_html_to_png(html_content, output_png, width, height):
    temp_html = 'temp_render.html'
    with open(temp_html, 'w', encoding='utf-8') as f:
        f.write(html_content)
    subprocess.run([
        EDGE_PATH,
        '--headless',
        f'--screenshot={os.path.abspath(output_png)}',
        f'--window-size={width},{height}',
        '--default-background-color=00000000',
        'file:///' + os.path.abspath(temp_html).replace('\\', '/')
    ], check=True)
    if os.path.exists(temp_html):
        os.remove(temp_html)

def main():
    svg_content = generate_svg()

    # 1. Full bleed 1024x1024 icon for iOS / App stores (#0B0B0B background)
    html_icon = f"""<!DOCTYPE html>
<html>
<head><style>
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  body {{ width: 1024px; height: 1024px; background: #0B0B0B; display: flex; justify-content: center; align-items: center; overflow: hidden; }}
  .icon-wrapper {{ width: 680px; height: 680px; color: #FFFFFF; }}
  svg {{ width: 100%; height: 100%; }}
</style></head>
<body><div class="icon-wrapper">{svg_content}</div></body>
</html>"""
    render_html_to_png(html_icon, 'temp_icon_1024.png', 1024, 1024)
    # Save assets/images/icon.png
    img_icon = Image.open('temp_icon_1024.png').convert('RGBA')
    img_icon.save('assets/images/icon.png', 'PNG')
    print('Updated assets/images/icon.png')

    # 2. Adaptive icon foreground (1024x1024 transparent, emblem inside 66% safe circle, ~590px)
    html_adaptive = f"""<!DOCTYPE html>
<html>
<head><style>
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  body {{ width: 1024px; height: 1024px; background: transparent; display: flex; justify-content: center; align-items: center; overflow: hidden; }}
  .icon-wrapper {{ width: 590px; height: 590px; color: #FFFFFF; }}
  svg {{ width: 100%; height: 100%; }}
</style></head>
<body><div class="icon-wrapper">{svg_content}</div></body>
</html>"""
    render_html_to_png(html_adaptive, 'temp_adaptive_1024.png', 1024, 1024)
    img_adaptive = Image.open('temp_adaptive_1024.png').convert('RGBA')
    img_adaptive.save('assets/images/adaptive-icon.png', 'PNG')
    print('Updated assets/images/adaptive-icon.png')

    # 3. Splash icon (1152x1152 transparent, rounded squircle badge)
    html_splash = f"""<!DOCTYPE html>
<html>
<head><style>
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  body {{ width: 1152px; height: 1152px; background: transparent; display: flex; justify-content: center; align-items: center; overflow: hidden; }}
  .squircle {{
    width: 980px;
    height: 980px;
    background: #0B0B0B;
    border-radius: 220px;
    display: flex;
    justify-content: center;
    align-items: center;
    color: #FFFFFF;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
  }}
  .inner {{ width: 660px; height: 660px; }}
  svg {{ width: 100%; height: 100%; }}
</style></head>
<body><div class="squircle"><div class="inner">{svg_content}</div></div></body>
</html>"""
    render_html_to_png(html_splash, 'temp_splash_1152.png', 1152, 1152)
    img_splash = Image.open('temp_splash_1152.png').convert('RGBA')
    # Save assets/images/splash-icon.png at 512x512
    img_splash.resize((512, 512), Image.Resampling.LANCZOS).save('assets/images/splash-icon.png', 'PNG')
    print('Updated assets/images/splash-icon.png')

    # 4. Round icon for legacy Android (1024x1024 transparent, solid circle)
    html_round = f"""<!DOCTYPE html>
<html>
<head><style>
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  body {{ width: 1024px; height: 1024px; background: transparent; display: flex; justify-content: center; align-items: center; overflow: hidden; }}
  .circle {{
    width: 960px;
    height: 960px;
    background: #0B0B0B;
    border-radius: 50%;
    display: flex;
    justify-content: center;
    align-items: center;
    color: #FFFFFF;
  }}
  .inner {{ width: 620px; height: 620px; }}
  svg {{ width: 100%; height: 100%; }}
</style></head>
<body><div class="circle"><div class="inner">{svg_content}</div></div></body>
</html>"""
    render_html_to_png(html_round, 'temp_round_1024.png', 1024, 1024)
    img_round = Image.open('temp_round_1024.png').convert('RGBA')

    # 5. Squircle icon for legacy Android (1024x1024 transparent, rounded rect)
    html_squircle = f"""<!DOCTYPE html>
<html>
<head><style>
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  body {{ width: 1024px; height: 1024px; background: transparent; display: flex; justify-content: center; align-items: center; overflow: hidden; }}
  .squircle {{
    width: 940px;
    height: 940px;
    background: #0B0B0B;
    border-radius: 210px;
    display: flex;
    justify-content: center;
    align-items: center;
    color: #FFFFFF;
  }}
  .inner {{ width: 620px; height: 620px; }}
  svg {{ width: 100%; height: 100%; }}
</style></head>
<body><div class="squircle"><div class="inner">{svg_content}</div></div></body>
</html>"""
    render_html_to_png(html_squircle, 'temp_squircle_1024.png', 1024, 1024)
    img_squircle = Image.open('temp_squircle_1024.png').convert('RGBA')

    # Update Android splash screens
    splash_sizes = {
        'mdpi': 288,
        'hdpi': 432,
        'xhdpi': 576,
        'xxhdpi': 864,
        'xxxhdpi': 1152
    }
    for density, sz in splash_sizes.items():
        out_dir = f'android/app/src/main/res/drawable-{density}'
        os.makedirs(out_dir, exist_ok=True)
        out_path = os.path.join(out_dir, 'splashscreen_logo.png')
        img_splash.resize((sz, sz), Image.Resampling.LANCZOS).save(out_path, 'PNG')
        print(f'Updated {out_path} ({sz}x{sz})')

    # Update Android mipmap launcher icons
    mipmap_launcher_sizes = {
        'mdpi': 48,
        'hdpi': 72,
        'xhdpi': 96,
        'xxhdpi': 144,
        'xxxhdpi': 192
    }
    for density, sz in mipmap_launcher_sizes.items():
        out_dir = f'android/app/src/main/res/mipmap-{density}'
        os.makedirs(out_dir, exist_ok=True)
        # ic_launcher.webp
        p_launcher = os.path.join(out_dir, 'ic_launcher.webp')
        img_squircle.resize((sz, sz), Image.Resampling.LANCZOS).save(p_launcher, 'WEBP')
        # ic_launcher_round.webp
        p_round = os.path.join(out_dir, 'ic_launcher_round.webp')
        img_round.resize((sz, sz), Image.Resampling.LANCZOS).save(p_round, 'WEBP')
        print(f'Updated {p_launcher} and {p_round} ({sz}x{sz})')

    mipmap_foreground_sizes = {
        'mdpi': 108,
        'hdpi': 162,
        'xhdpi': 216,
        'xxhdpi': 324,
        'xxxhdpi': 432
    }
    for density, sz in mipmap_foreground_sizes.items():
        out_dir = f'android/app/src/main/res/mipmap-{density}'
        os.makedirs(out_dir, exist_ok=True)
        p_fg = os.path.join(out_dir, 'ic_launcher_foreground.webp')
        img_adaptive.resize((sz, sz), Image.Resampling.LANCZOS).save(p_fg, 'WEBP')
        print(f'Updated {p_fg} ({sz}x{sz})')

    # Cleanup temp files
    for tmp in ['temp_icon_1024.png', 'temp_adaptive_1024.png', 'temp_splash_1152.png',
                'temp_round_1024.png', 'temp_squircle_1024.png', 'test-emblem.svg',
                'test-contours.png', 'test-crop.png', 'test-emblem-clean.png',
                'test-render.html', 'test-squircle-transparent.png', 'test-svg-render.png',
                'temp_icon.html', 'temp_adaptive.html', 'temp_splash.html', 'temp_splash_512.png']:
        if os.path.exists(tmp):
            os.remove(tmp)

    print('Brand assets generation finished successfully!')

if __name__ == '__main__':
    main()
