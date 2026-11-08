"""Generate all Феникс PNG brand assets. Requires Pillow; no network access."""
from pathlib import Path
import re

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets"
SS = 8  # 256 * 8 = 2048, downsampled to 1024 for clean edges
PX = 256 * SS

PATHS = {
    "left_wing": "M119 139 C96 132 75 115 61 90 C55 80 51 67 49 53 C34 70 31 92 40 113 C30 108 23 100 17 90 C18 128 39 160 74 179 C89 187 105 188 119 181 Z",
    "right_wing": "M137 139 C160 132 181 115 195 90 C201 80 205 67 207 53 C222 70 225 92 216 113 C226 108 233 100 239 90 C238 128 217 160 182 179 C167 187 151 188 137 181 Z",
    "body": "M128 80 C140 96 142 112 136 127 C151 144 151 161 141 179 L128 204 L115 179 C105 161 105 144 120 127 C114 112 116 96 128 80 Z",
    "head": "M125 64 C132 57 143 58 149 65 L162 69 L150 75 C145 83 136 85 128 80 L120 89 C118 79 119 70 125 64 Z",
    "crest": "M126 65 C117 52 120 39 132 26 C128 42 139 47 137 59 C143 46 151 43 159 40 C151 51 154 59 146 66 Z",
    "tail": "M128 148 C143 172 140 198 128 224 C116 198 113 172 128 148 Z",
    "left_tail": "M116 148 C107 174 91 194 72 207 C81 184 88 161 108 143 Z",
    "right_tail": "M140 148 C149 174 165 194 184 207 C175 184 168 161 148 143 Z",
}
FEATHERS = "M105 151 C79 140 60 120 49 92 M151 151 C177 140 196 120 207 92"


def cubic(a, b, c, d, steps=28):
    result = []
    for i in range(1, steps + 1):
        t = i / steps
        u = 1 - t
        result.append((
            u**3 * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t**3 * d[0],
            u**3 * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t**3 * d[1],
        ))
    return result


def parse_path(data):
    tokens = re.findall(r"[MLCZ]|-?\d*\.?\d+", data)
    paths, points, current, start = [], [], None, None
    i = 0
    while i < len(tokens):
        command = tokens[i]
        i += 1
        if command in ("M", "L"):
            point = (float(tokens[i]), float(tokens[i + 1]))
            i += 2
            if command == "M":
                if points:
                    paths.append(points)
                points = [point]
                start = point
            else:
                points.append(point)
            current = point
        elif command == "C":
            values = list(map(float, tokens[i:i + 6]))
            i += 6
            b, c, d = (values[0], values[1]), (values[2], values[3]), (values[4], values[5])
            points.extend(cubic(current, b, c, d))
            current = d
        elif command == "Z":
            if start and points[-1] != start:
                points.append(start)
    if points:
        paths.append(points)
    return paths


PARSED = {name: parse_path(data) for name, data in PATHS.items()}
PARSED_FEATHERS = parse_path(FEATHERS)


def point(p, scale, tx, ty):
    return ((p[0] * scale + tx) * SS, (p[1] * scale + ty) * SS)


def shape_mask(names, scale, tx, ty):
    mask = Image.new("L", (PX, PX), 0)
    draw = ImageDraw.Draw(mask)
    for name in names:
        for path in PARSED[name]:
            draw.polygon([point(p, scale, tx, ty) for p in path], fill=255)
    return mask


def gradient(stops):
    image = Image.new("RGBA", (PX, PX))
    draw = ImageDraw.Draw(image)
    for y in range(PX):
        position = y / (PX - 1)
        for index in range(len(stops) - 1):
            p0, c0 = stops[index]
            p1, c1 = stops[index + 1]
            if p0 <= position <= p1:
                amount = (position - p0) / (p1 - p0)
                color = tuple(round(c0[channel] + (c1[channel] - c0[channel]) * amount) for channel in range(3))
                draw.line((0, y, PX, y), fill=(*color, 255))
                break
    return image


def background(rounded=False):
    image = gradient([(0, (75, 43, 35)), (1, (33, 23, 20))])
    glow = Image.new("RGBA", (PX, PX), (0, 0, 0, 0))
    draw = ImageDraw.Draw(glow)
    draw.ellipse((-70 * SS, -85 * SS, 170 * SS, 155 * SS), fill=(196, 95, 59, 105))
    glow = glow.filter(ImageFilter.GaussianBlur(38 * SS))
    image = Image.alpha_composite(image, glow)
    if rounded:
        mask = Image.new("L", (PX, PX), 0)
        ImageDraw.Draw(mask).rounded_rectangle((3 * SS, 3 * SS, 253 * SS, 253 * SS), radius=62 * SS, fill=255)
        image.putalpha(mask)
    return image



def mark(scale, tx, ty, monochrome=False, shadow=True):
    wings = ["left_tail", "right_tail", "left_wing", "right_wing"]
    flames = ["tail", "body", "crest", "head"]
    all_shapes = wings + flames
    combined = shape_mask(all_shapes, scale, tx, ty)
    if monochrome:
        layer = Image.new("RGBA", (PX, PX), (0, 0, 0, 0))
        layer.paste((255, 255, 255, 255), (0, 0, PX, PX), combined)
        return layer

    layer = Image.new("RGBA", (PX, PX), (0, 0, 0, 0))
    if shadow:
        shadow_mask = Image.new("L", (PX, PX), 0)
        shadow_mask.paste(combined, (0, 5 * SS))
        shadow_mask = shadow_mask.filter(ImageFilter.GaussianBlur(6 * SS))
        shadow_layer = Image.new("RGBA", (PX, PX), (25, 12, 8, 0))
        shadow_layer.putalpha(shadow_mask.point(lambda alpha: round(alpha * 0.42)))
        layer = Image.alpha_composite(layer, shadow_layer)

    fire = gradient([(0, (255, 215, 142)), (0.48, (244, 154, 98)), (1, (217, 95, 63))])
    wing_mask = shape_mask(wings, scale, tx, ty)
    fire.putalpha(wing_mask)
    layer = Image.alpha_composite(layer, fire)

    flame = gradient([(0, (255, 240, 189)), (0.5, (245, 160, 95)), (1, (196, 95, 59))])
    flame_mask = shape_mask(flames, scale, tx, ty)
    flame.putalpha(flame_mask)
    layer = Image.alpha_composite(layer, flame)

    draw = ImageDraw.Draw(layer)
    for path in PARSED_FEATHERS:
        draw.line([point(p, scale, tx, ty) for p in path], fill=(255, 243, 214, 122), width=max(1, round(4 * scale * SS)), joint="curve")
    eye_center = point((144, 69), scale, tx, ty)
    eye_radius = 2.4 * scale * SS
    draw.ellipse((eye_center[0] - eye_radius, eye_center[1] - eye_radius, eye_center[0] + eye_radius, eye_center[1] + eye_radius), fill=(75, 43, 35, 255))
    return layer


def save(image, name):
    image.resize((1024, 1024), Image.Resampling.LANCZOS).save(OUT / name, optimize=True)


def main():
    OUT.mkdir(exist_ok=True)
    base = background()
    icon = Image.alpha_composite(base, mark(0.78, 28, 22))
    splash = Image.alpha_composite(background(rounded=True), mark(0.72, 36, 28))
    save(icon, "icon.png")
    save(base, "android-icon-background.png")
    save(mark(0.64, 46, 44), "android-icon-foreground.png")
    save(mark(0.64, 46, 44, monochrome=True, shadow=False), "android-icon-monochrome.png")
    save(splash, "splash-icon.png")
    icon.resize((64, 64), Image.Resampling.LANCZOS).save(OUT / "favicon.png", optimize=True)
    print("Generated Феникс icon, adaptive icon, splash and favicon in", OUT)


if __name__ == "__main__":
    main()
