"""Generate all Феникс PNG assets from the approved vector mark. Requires Pillow."""
from pathlib import Path
import re
import shutil
import xml.etree.ElementTree as ET

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets"
SVG = OUT / "phoenix-mark.svg"
SITE_PUBLIC = ROOT.parent / "onix-site" / "public"
SS = 4                                                              
PX = 512 * SS


def cubic(a, b, c, d, steps=40):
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
        elif command == "Z" and start:
            if points[-1] != start:
                points.append(start)
            current = start
    if points:
        paths.append(points)
    return paths


def load_paths():
    root = ET.parse(SVG).getroot()
    namespace = "{http://www.w3.org/2000/svg}"
    result = []
    for group in root.iter(f"{namespace}g"):
        translate = re.findall(r"-?\d*\.?\d+", group.get("transform", ""))
        dx, dy = (float(translate[0]), float(translate[1])) if len(translate) >= 2 else (0, 0)
        for element in group.findall(f"{namespace}path"):
            result.append({
                "paths": parse_path(element.get("d", "")),
                "dx": dx,
                "dy": dy,
                "fill": element.get("fill", group.get("fill", "none")),
                "stroke": element.get("stroke", group.get("stroke", "none")),
                "width": float(element.get("stroke-width", group.get("stroke-width", "1"))),
            })
    if not result:
        raise RuntimeError(f"No paths found in {SVG}")
    return result


PATHS = load_paths()


def rgba(value, monochrome=False):
    if monochrome:
        return (255, 255, 255, 255)
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def mark(scale, tx, ty, monochrome=False):
    layer = Image.new("RGBA", (PX, PX), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    for item in PATHS:
        for path in item["paths"]:
            points = [
                (((x + item["dx"]) * scale + tx) * SS, ((y + item["dy"]) * scale + ty) * SS)
                for x, y in path
            ]
            if item["fill"] != "none":
                draw.polygon(points, fill=rgba(item["fill"], monochrome))
            if item["stroke"] != "none":
                width = max(1, round(item["width"] * scale * SS))
                color = rgba(item["stroke"], monochrome)
                draw.line(points, fill=color, width=width)
                                                                                          
                radius = width / 2
                for x, y in points:
                    draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=color)
                if points[0] != points[-1]:
                    radius = width / 2
                    for x, y in (points[0], points[-1]):
                        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=rgba(item["stroke"], monochrome))
    return layer


def background(rounded=False):
    image = Image.new("RGBA", (PX, PX), (247, 244, 235, 255))
    if rounded:
        mask = Image.new("L", (PX, PX), 0)
        ImageDraw.Draw(mask).rounded_rectangle((3 * SS, 3 * SS, 509 * SS, 509 * SS), radius=112 * SS, fill=255)
        image.putalpha(mask)
    return image


def save(image, path):
    image.resize((1024, 1024), Image.Resampling.LANCZOS).save(path, optimize=True)


def main():
    OUT.mkdir(exist_ok=True)
    SITE_PUBLIC.mkdir(parents=True, exist_ok=True)
    base = background()
    icon = Image.alpha_composite(base, mark(1, 0, 0))
    splash = Image.alpha_composite(background(rounded=True), mark(0.84, 40.96, 40.96))
    save(icon, OUT / "icon.png")
    save(icon, SITE_PUBLIC / "icon.png")
    save(base, OUT / "android-icon-background.png")
    save(mark(0.82, 46.08, 46.08), OUT / "android-icon-foreground.png")
    save(mark(0.82, 46.08, 46.08, monochrome=True), OUT / "android-icon-monochrome.png")
    save(splash, OUT / "splash-icon.png")
    icon.resize((64, 64), Image.Resampling.LANCZOS).save(OUT / "favicon.png", optimize=True)
    shutil.copyfile(SVG, SITE_PUBLIC / "favicon.svg")
    shutil.copyfile(OUT / "favicon.png", SITE_PUBLIC / "favicon.png")
    print_generated_assets(SVG)


def print_generated_assets(source):
    print("Generated Феникс SVG, icon, adaptive icon, splash and favicon from", source)


if __name__ == "__main__":
    main()
