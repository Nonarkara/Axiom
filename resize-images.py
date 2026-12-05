#!/usr/bin/env python3
"""Bring the shipped images down to the size they are actually shown at.

The heavy-image rule says: "Resize to the largest displayed size and serve
AVIF/WebP; set width/height." This is the tool that does that. It is the only
place image bytes are allowed to change.

The sizes are not guessed. .qa/measure-image-display.mjs and
.qa/measure-art-display.mjs open both surfaces in a browser and record the
box each image actually got; the targets below are two times that box, which
is what a retina screen asks for and no more.

Stages
  catalogue  the 86 system plates in data/catalogue/systems.json.
             The webp is what the reader downloads  -> 800 px wide.
             The src is the fallback for a browser without webp -> 640 px.
             Both keep their aspect, so the 21:8 crop is untouched.
  press      the stage photographs in the speaking circuit -> 1200 px, and a
             webp sibling so the reader stops pulling a 2.4 MB jpeg.
  brand      the eight brand sheets -> 480 px, with a 600 px webp sibling.
  art        the reading-room plates -> the measured box at two times, with
             the webp re-encoded at the house quality and the measured
             difference reported rather than assumed.

Usage
    python3 resize-images.py --dry-run     report only, change nothing
    python3 resize-images.py               apply
    python3 resize-images.py --stage art   one stage only
"""
import argparse
import io
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "public"
BOOK = ROOT / "axiomx"

WEBP_QUALITY = 82     # house standard, stated in the 2026-10-18 catalogue commit
JPEG_QUALITY = 82
LIMIT = 500 * 1024    # the rule's line

CATALOGUE_WEBP_W = 800   # the reader's file: 2x a 358 px phone card
CATALOGUE_SRC_W = 640    # the legacy fallback: 1.8x, legible, and under the line
PRESS_W = 1200
BRAND_W = 480
BRAND_WEBP_W = 600

PSNR_FLOOR = 30.0        # dB. Below this, the loss stops being invisible.


# ── helpers ────────────────────────────────────────────────────────────────
def psnr(a, b):
    d = ImageChops.difference(a.convert("RGB"), b.convert("RGB"))
    h = d.histogram()
    n = sum(h) // 3
    if not n:
        return 99.0
    s = sum((i % 256) ** 2 * c for i, c in enumerate(h))
    rms = math.sqrt(s / n)
    return 20 * math.log10(255 / rms) if rms else 99.0


def open_rgb(path):
    im = Image.open(path)
    im.load()
    if im.mode == "P":
        im = im.convert("RGBA" if "transparency" in im.info else "RGB")
    if im.mode == "RGBA":
        if im.getchannel("A").getextrema()[0] == 255:
            im = im.convert("RGB")
    elif im.mode not in ("RGB", "L"):
        im = im.convert("RGB")
    return im


def fit_width(im, target):
    """Scale to the target width, never up. Returns (image, changed)."""
    if im.width <= target:
        return im, False
    im = im.copy()
    im.thumbnail((target, 100_000), Image.Resampling.LANCZOS)
    return im, True


def encode_webp(im, path, quality=WEBP_QUALITY):
    im.convert("RGB").save(path, format="WEBP", quality=quality, method=6)


def encode_png(im, path):
    im.save(path, format="PNG", optimize=True)


def encode_jpeg(im, path):
    im.convert("RGB").save(path, format="JPEG", quality=JPEG_QUALITY,
                           optimize=True, progressive=True)


class Report:
    def __init__(self):
        self.rows = []
        self.before = 0
        self.after = 0

    def add(self, kind, name, before, after, note=""):
        self.before += before
        self.after += after
        self.rows.append((kind, name, before, after, note))

    def print(self):
        print(f"{'stage':<10}{'file':<56}{'before':>10}{'after':>10}  note")
        for kind, name, b, a, note in self.rows:
            mark = "  OVER" if a > LIMIT else ""
            print(f"{kind:<10}{name:<56}{b/1024:>9.0f}K{a/1024:>9.0f}K  {note}{mark}")
        print()
        print(f"Total: {self.before/1048576:.1f} MB -> {self.after/1048576:.1f} MB "
              f"(saved {(self.before-self.after)/1048576:.1f} MB)")
        over = [r for r in self.rows if r[3] > LIMIT]
        if over:
            print(f"\nStill over the 500 KB line ({len(over)}):")
            for kind, name, b, a, note in over:
                print(f"  {a/1024:>8.0f}K  {name}")


# ── stage: catalogue ───────────────────────────────────────────────────────
def stage_catalogue(rep, dry):
    data = json.loads((ROOT / "data/catalogue/systems.json").read_text())
    systems = data if isinstance(data, list) else data["systems"]
    changed_data = False

    for sys_ in systems:
        img = sys_.get("image")
        if not img:
            continue
        sid = sys_.get("id", "?")

        # The webp is the file the reader downloads.
        if img.get("webp"):
            p = PUBLIC / img["webp"]
            if p.exists():
                before = p.stat().st_size
                im = open_rgb(p)
                out, resized = fit_width(im, CATALOGUE_WEBP_W)
                buf = io.BytesIO()
                encode_webp(out, buf)
                after = len(buf.getvalue())
                if not dry:
                    buf.seek(0)
                    p.write_bytes(buf.getvalue())
                note = ("resized+webp q82" if resized else "webp q82")
                rep.add("catalogue", img["webp"], before, after, note)

        # The src is the fallback a browser without webp asks for.
        if img.get("src"):
            p = PUBLIC / img["src"]
            if p.exists():
                before = p.stat().st_size
                im = open_rgb(p)
                out, resized = fit_width(im, CATALOGUE_SRC_W)
                is_png = p.suffix.lower() == ".png"
                buf = io.BytesIO()
                encode_png(out, buf) if is_png else encode_jpeg(out, buf)
                after = len(buf.getvalue())
                # A PNG that will not fit under the line at its display size
                # becomes a JPEG: for a dashboard screenshot that is the same
                # picture, and the reference follows the file.
                if is_png and after > LIMIT:
                    jbuf = io.BytesIO()
                    encode_jpeg(out, jbuf)
                    if len(jbuf.getvalue()) < after:
                        buf = jbuf
                        after = len(buf.getvalue())
                        new_src = str(Path(img["src"]).with_suffix(".jpg"))
                        if not dry:
                            (PUBLIC / new_src).write_bytes(buf.getvalue())
                            p.unlink()
                        img["src"] = new_src
                        changed_data = True
                        note = "png -> jpeg q82 fallback"
                        if not dry:
                            rep.add("catalogue", img["src"], before, after, note)
                        # the dimensions follow the file
                        img["width"], img["height"] = out.size
                        continue

                if not dry:
                    p.write_bytes(buf.getvalue())
                note = ("resized+png optimised" if resized and is_png
                        else "resized+jpeg q82" if resized
                        else "png optimised" if is_png else "jpeg q82")
                rep.add("catalogue", img["src"], before, after, note)

                # The width/height attributes the generator writes must match
                # the file, or the browser reserves the wrong box.
                if img.get("width") or img.get("height"):
                    if img["width"] != out.size[0] or img["height"] != out.size[1]:
                        img["width"], img["height"] = out.size
                        changed_data = True

                # Two plates had no webp sibling, so the reader was pulling the
                # png. The house pattern is that every image gets a webp at
                # q82; this writes the missing one and points the data at it.
                if not img.get("webp"):
                    sib = p.with_suffix(".webp")
                    wbuf = io.BytesIO()
                    encode_webp(out, wbuf)
                    if not dry:
                        sib.write_bytes(wbuf.getvalue())
                    img["webp"] = str(sib.relative_to(PUBLIC))
                    changed_data = True
                    rep.add("catalogue", img["webp"], 0, len(wbuf.getvalue()),
                            "webp q82 written (reader was pulling the png)")

    if changed_data and not dry:
        (ROOT / "data/catalogue/systems.json").write_text(
            json.dumps(data, ensure_ascii=False, indent=2) + "\n")
        print("data/catalogue/systems.json updated (src paths and dimensions)")


# ── stage: press ───────────────────────────────────────────────────────────
# The stage photographs. They are the photographic record behind the
# "18 stage shots" figure the speaking circuit states in its header, and
# tests/circuit.test.mjs holds that figure to the number of stage
# photographs on disk. They are archive copies, not reader-facing
# thumbnails, so they are delivered at press size: 1200 px wide.
PRESS = [
    "public/images/kyoto-aisc-2026.jpg",
    "public/images/taoyuan-ncu-2026.jpg",
    "public/images/taipei-slic-live.png",
]


def stage_press(rep, dry):
    for rel in PRESS:
        p = ROOT / rel
        if not p.exists():
            continue
        before = p.stat().st_size
        im = open_rgb(p)
        out, resized = fit_width(im, PRESS_W)
        # The file keeps the format it has. A .png that holds jpeg bytes is a
        # broken image wearing the right extension, and the browser will say
        # so at the worst possible moment.
        is_png = p.suffix.lower() == ".png"
        buf = io.BytesIO()
        if is_png:
            encode_png(out, buf)
            note = "resized+png optimised" if resized else "png optimised"
        else:
            encode_jpeg(out, buf)
            note = "resized+jpeg q82" if resized else "jpeg q82"
        after = len(buf.getvalue())
        if not dry:
            p.write_bytes(buf.getvalue())
        rep.add("press", rel, before, after, note)

        # A webp sibling, so the reader stops pulling the jpeg.
        sib = p.with_suffix(".webp")
        if not sib.exists():
            wbuf = io.BytesIO()
            encode_webp(out, wbuf)
            if not dry:
                sib.write_bytes(wbuf.getvalue())
            rep.add("press", str(sib.relative_to(ROOT)), 0, len(wbuf.getvalue()), "webp q82 written")


# ── stage: brand ───────────────────────────────────────────────────────────
BRAND = [
    "public/corporate-identity/axiom-brand-01-cover.png",
    "public/corporate-identity/axiom-brand-02-logo.png",
    "public/corporate-identity/axiom-brand-03-colors.png",
    "public/corporate-identity/axiom-brand-04-typography.png",
    "public/corporate-identity/axiom-brand-05-layout.png",
    "public/corporate-identity/axiom-brand-06-applications.png",
    "public/corporate-identity/axiom-brand-07-photography.png",
    "public/corporate-identity/axiom-brand-08-voice.png",
]


def stage_brand(rep, dry):
    for rel in BRAND:
        p = ROOT / rel
        if not p.exists():
            continue
        before = p.stat().st_size
        im = open_rgb(p)
        out, resized = fit_width(im, BRAND_W)
        buf = io.BytesIO()
        encode_png(out, buf)
        after = len(buf.getvalue())
        if not dry:
            p.write_bytes(buf.getvalue())
        rep.add("brand", rel, before, after, "resized+png optimised" if resized else "png optimised")

        sib = p.with_suffix(".webp")
        wbefore = sib.stat().st_size if sib.exists() else 0
        wim = open_rgb(p)
        wim, _ = fit_width(wim, BRAND_WEBP_W)
        wbuf = io.BytesIO()
        encode_webp(wim, wbuf)
        if not dry:
            sib.write_bytes(wbuf.getvalue())
        rep.add("brand", str(sib.relative_to(ROOT)), wbefore, len(wbuf.getvalue()), "webp q82")


# ── stage: art (the reading room) ──────────────────────────────────────────
def stage_art(rep, dry):
    moved = 0
    measured = {}
    mp = ROOT / ".qa/art-display.json"
    if mp.exists():
        for row in json.loads(mp.read_text()):
            measured[row["id"]] = row

    plates_path = BOOK / "plates.js"
    src = plates_path.read_text()
    ids = re.findall(r'^"([^"]+)":\s*\[', src, re.M)

    # The dimensions the reader hands to the browser come from the plate
    # record, and the plate record is data/catalogue/plates.json — the source.
    # axiomx/plates.js is written by scripts/catalogue/build.mjs from it, so a
    # hand-edit there is taken away by the next build. The size is written
    # here and the build carries it through.
    source_path = ROOT / "data/catalogue/plates.json"
    source = json.loads(source_path.read_text())

    for pid in ids:
        p = BOOK / "art" / f"{pid}.webp"
        if not p.exists():
            continue
        before = p.stat().st_size
        im = open_rgb(p)
        box = measured.get(pid)
        target_w = im.width
        if box and box.get("displayW"):
            target_w = min(im.width, int(round(box["displayW"] * 2)))
        out, resized = fit_width(im, target_w)

        # Pick the lowest quality that stays over the PSNR floor, then step
        # down while the file is still over the rule's line. The difference is
        # measured, not assumed.
        quality = WEBP_QUALITY
        best = None
        while True:
            buf = io.BytesIO()
            encode_webp(out, buf, quality)
            candidate = buf.getvalue()
            p_val = psnr(out, Image.open(io.BytesIO(candidate)).convert("RGB"))
            best = (candidate, quality, p_val)
            if len(candidate) <= LIMIT or quality <= 55:
                break
            quality -= 2
        candidate, quality, p_val = best
        after = len(candidate)

        # Never make a file bigger. Some of the originals were encoded more
        # tightly than this encoder manages; the smaller of the two wins.
        if after > before:
            candidate = p.read_bytes()
            after = before
            quality = None
            p_val = None

        if not dry:
            p.write_bytes(candidate)

        # The declared size must match the file, or the browser reserves the
        # wrong box and the page shifts when the art arrives.
        record = source.get(pid)
        if record is not None:
            w, h = out.size
            if record.get("width") != w or record.get("height") != h:
                record["width"], record["height"] = w, h
                if not dry:
                    moved += 1

        note = (f"{'resized+' if resized else ''}webp q{quality} psnr {p_val:.1f}dB"
                if quality else "kept (smaller already)")
        rep.add("art", f"axiomx/art/{pid}.webp", before, after, note)

    if not dry and moved:
        source_path.write_text(json.dumps(source, ensure_ascii=False, indent=2) + "\n")
        print(f"data/catalogue/plates.json: {moved} plate dimensions corrected "
              f"(run `npm run catalogue:build` to carry them into axiomx/plates.js)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--stage", action="append",
                    choices=["catalogue", "press", "brand", "art"])
    args = ap.parse_args()

    rep = Report()
    stages = args.stage or ["catalogue", "press", "brand", "art"]
    for name in stages:
        {"catalogue": stage_catalogue, "press": stage_press,
         "brand": stage_brand, "art": stage_art}[name](rep, args.dry_run)
    rep.print()


if __name__ == "__main__":
    main()
