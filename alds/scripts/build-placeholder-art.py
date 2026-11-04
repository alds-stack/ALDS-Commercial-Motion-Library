#!/usr/bin/env python3
"""Generate the original placeholder artwork used by ALDS presets and demo commercials.

Everything here is drawn from scratch for this repository (no third-party artwork, logos or
photos). Output goes to alds/public/{products,brand,clients}. The tote plate and its alpha
cutout share one drawing and one transform, so the behind-subject preset lines up exactly.

Run: python3 alds/scripts/build-placeholder-art.py
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "public"


def write(rel: str, svg: str) -> None:
    path = ROOT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(svg.strip() + "\n", encoding="utf-8")
    print(f"wrote {path.relative_to(ROOT.parent.parent)}")


# ---------------------------------------------------------------- tote (900 x 1100 drawing box)
TOTE_DEFS = """
<linearGradient id="canvas" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#d9c7a6"/><stop offset="1" stop-color="#bfa680"/>
</linearGradient>
<linearGradient id="sideShade" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#000" stop-opacity="0.28"/>
  <stop offset="0.18" stop-color="#000" stop-opacity="0"/>
  <stop offset="0.55" stop-color="#fff" stop-opacity="0.10"/>
  <stop offset="0.82" stop-color="#000" stop-opacity="0"/>
  <stop offset="1" stop-color="#000" stop-opacity="0.32"/>
</linearGradient>
<linearGradient id="leather" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#8a5532"/><stop offset="1" stop-color="#5e361d"/>
</linearGradient>
<linearGradient id="pocket" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#cdb893"/><stop offset="1" stop-color="#b59d77"/>
</linearGradient>
<radialGradient id="rivet" cx="0.35" cy="0.35" r="0.7">
  <stop offset="0" stop-color="#f3dc92"/><stop offset="0.6" stop-color="#c49a3c"/><stop offset="1" stop-color="#7c5a1c"/>
</radialGradient>
<pattern id="weave" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
  <rect width="8" height="8" fill="none"/><line x1="0" y1="0" x2="0" y2="8" stroke="#000" stroke-opacity="0.06" stroke-width="2"/>
</pattern>
"""

TOTE_BODY = """
<!-- back handle -->
<path d="M300 380 C 300 120, 600 120, 600 380" fill="none" stroke="#4a2a16" stroke-width="40" stroke-linecap="round"/>
<!-- body -->
<path d="M150 360 L750 360 L792 1010 Q795 1060 745 1062 L155 1062 Q105 1060 108 1010 Z" fill="url(#canvas)"/>
<path d="M150 360 L750 360 L792 1010 Q795 1060 745 1062 L155 1062 Q105 1060 108 1010 Z" fill="url(#weave)"/>
<path d="M150 360 L750 360 L792 1010 Q795 1060 745 1062 L155 1062 Q105 1060 108 1010 Z" fill="url(#sideShade)"/>
<!-- leather base -->
<path d="M112 980 L788 980 L792 1010 Q795 1060 745 1062 L155 1062 Q105 1060 108 1010 Z" fill="url(#leather)"/>
<path d="M120 994 L780 994" stroke="#e9d2b0" stroke-width="3" stroke-dasharray="12 9" opacity="0.7"/>
<!-- top leather trim -->
<rect x="148" y="352" width="604" height="56" rx="6" fill="url(#leather)"/>
<path d="M160 396 L740 396" stroke="#e9d2b0" stroke-width="3" stroke-dasharray="12 9" opacity="0.8"/>
<path d="M160 364 L740 364" stroke="#e9d2b0" stroke-width="3" stroke-dasharray="12 9" opacity="0.8"/>
<!-- front pocket -->
<rect x="250" y="560" width="400" height="320" rx="18" fill="url(#pocket)"/>
<rect x="250" y="560" width="400" height="320" rx="18" fill="url(#weave)"/>
<rect x="264" y="574" width="372" height="292" rx="12" fill="none" stroke="#f1e2c6" stroke-width="3" stroke-dasharray="11 8" opacity="0.85"/>
<rect x="250" y="560" width="400" height="44" rx="10" fill="url(#leather)"/>
<!-- debossed label patch -->
<rect x="390" y="660" width="120" height="58" rx="8" fill="#7a4a2a"/>
<rect x="398" y="668" width="104" height="42" rx="5" fill="none" stroke="#c99a68" stroke-width="2" opacity="0.8"/>
<line x1="420" y1="689" x2="480" y2="689" stroke="#c99a68" stroke-width="4" stroke-linecap="round" opacity="0.8"/>
<!-- front handle + tabs + rivets -->
<path d="M300 400 C 300 150, 600 150, 600 400" fill="none" stroke="url(#leather)" stroke-width="40" stroke-linecap="round"/>
<path d="M314 380 C 318 190, 582 190, 586 380" fill="none" stroke="#b07a4c" stroke-width="6" stroke-linecap="round" opacity="0.6"/>
<rect x="270" y="380" width="60" height="130" rx="10" fill="url(#leather)"/>
<rect x="570" y="380" width="60" height="130" rx="10" fill="url(#leather)"/>
<circle cx="300" cy="420" r="11" fill="url(#rivet)"/><circle cx="300" cy="476" r="11" fill="url(#rivet)"/>
<circle cx="600" cy="420" r="11" fill="url(#rivet)"/><circle cx="600" cy="476" r="11" fill="url(#rivet)"/>
"""

write(
    "products/tote.svg",
    f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1100" width="900" height="1100">
<defs>{TOTE_DEFS}</defs>{TOTE_BODY}</svg>""",
)

# Plate (backdrop + tote + floor shadow) and cutout (tote only) share PLACE.
PLACE = 'transform="translate(68 430) scale(1.05)"'
write(
    "products/tote-plate.svg",
    f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">
<defs>{TOTE_DEFS}
<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#e9e0d1"/><stop offset="0.72" stop-color="#ddd0bb"/><stop offset="1" stop-color="#cbbca4"/>
</linearGradient>
<radialGradient id="key" cx="0.62" cy="0.32" r="0.75">
  <stop offset="0" stop-color="#fff9ee" stop-opacity="0.9"/><stop offset="1" stop-color="#fff9ee" stop-opacity="0"/>
</radialGradient>
<radialGradient id="shadow" cx="0.5" cy="0.5" r="0.5">
  <stop offset="0" stop-color="#3a2a1a" stop-opacity="0.55"/><stop offset="1" stop-color="#3a2a1a" stop-opacity="0"/>
</radialGradient>
</defs>
<rect width="1080" height="1920" fill="url(#wall)"/>
<rect width="1080" height="1920" fill="url(#key)"/>
<path d="M0 1480 Q 540 1440 1080 1480 L1080 1920 L0 1920 Z" fill="#cdbfa8" opacity="0.6"/>
<ellipse cx="540" cy="1556" rx="440" ry="48" fill="url(#shadow)"/>
<g {PLACE}>{TOTE_BODY}</g>
</svg>""",
)
write(
    "products/tote-cutout.svg",
    f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">
<defs>{TOTE_DEFS}</defs>
<g {PLACE}>{TOTE_BODY}</g>
</svg>""",
)

# ---------------------------------------------------------------- tech accessory: magnetic power puck
write(
    "products/power-puck.svg",
    """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 900" width="900" height="900">
<defs>
<linearGradient id="face" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#3a3f46"/><stop offset="0.55" stop-color="#22262b"/><stop offset="1" stop-color="#15181b"/>
</linearGradient>
<linearGradient id="edge" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#5a616a"/><stop offset="1" stop-color="#1b1e22"/>
</linearGradient>
<linearGradient id="sheen" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
</linearGradient>
<radialGradient id="ring" cx="0.5" cy="0.5" r="0.5">
  <stop offset="0.78" stop-color="#000" stop-opacity="0"/><stop offset="0.86" stop-color="#000" stop-opacity="0.35"/><stop offset="0.9" stop-color="#8b939c" stop-opacity="0.5"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
</radialGradient>
<clipPath id="faceClip"><rect x="150" y="130" width="600" height="600" rx="120"/></clipPath>
</defs>
<!-- thickness -->
<rect x="150" y="158" width="600" height="600" rx="120" fill="url(#edge)"/>
<rect x="150" y="130" width="600" height="600" rx="120" fill="url(#face)"/>
<g clip-path="url(#faceClip)">
  <rect x="-200" y="130" width="300" height="700" fill="url(#sheen)" transform="rotate(-28 450 430)"/>
</g>
<rect x="151.5" y="131.5" width="597" height="597" rx="118.5" fill="none" stroke="#6b737c" stroke-width="3" opacity="0.7"/>
<!-- magnetic ring -->
<circle cx="450" cy="430" r="210" fill="url(#ring)"/>
<circle cx="450" cy="430" r="182" fill="none" stroke="#0e1012" stroke-width="10" opacity="0.55"/>
<circle cx="450" cy="248" r="9" fill="#0e1012" opacity="0.6"/>
<!-- LED gauge -->
<g>
  <rect x="352" y="652" width="34" height="12" rx="6" fill="#c6f432"/>
  <rect x="398" y="652" width="34" height="12" rx="6" fill="#c6f432"/>
  <rect x="444" y="652" width="34" height="12" rx="6" fill="#c6f432"/>
  <rect x="490" y="652" width="34" height="12" rx="6" fill="#3a3f46"/>
</g>
<!-- USB-C port on the edge -->
<rect x="412" y="740" width="76" height="14" rx="7" fill="#0b0c0e"/>
</svg>""",
)

# ---------------------------------------------------------------- creator service: cinema camera
write(
    "products/creator-camera.svg",
    """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 800" width="1000" height="800">
<defs>
<linearGradient id="body" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#2b2e33"/><stop offset="1" stop-color="#141619"/>
</linearGradient>
<radialGradient id="glass" cx="0.4" cy="0.38" r="0.65">
  <stop offset="0" stop-color="#5fd6d8"/><stop offset="0.25" stop-color="#1f5f66"/><stop offset="0.6" stop-color="#0a1416"/><stop offset="1" stop-color="#020404"/>
</radialGradient>
<linearGradient id="barrel" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#1a1c20"/><stop offset="0.5" stop-color="#3b3f45"/><stop offset="1" stop-color="#16181b"/>
</linearGradient>
</defs>
<!-- top handle -->
<rect x="250" y="120" width="420" height="44" rx="22" fill="#24272c"/>
<rect x="290" y="164" width="34" height="80" fill="#24272c"/><rect x="596" y="164" width="34" height="80" fill="#24272c"/>
<!-- body -->
<rect x="140" y="230" width="720" height="440" rx="48" fill="url(#body)"/>
<rect x="141.5" y="231.5" width="717" height="437" rx="46.5" fill="none" stroke="#4a4f57" stroke-width="3"/>
<!-- grip texture -->
<g opacity="0.5">
  <rect x="170" y="270" width="110" height="360" rx="30" fill="#1b1d21"/>
  <path d="M190 300 h70 M190 330 h70 M190 360 h70 M190 390 h70 M190 420 h70 M190 450 h70 M190 480 h70 M190 510 h70 M190 540 h70 M190 570 h70" stroke="#2f3238" stroke-width="8" stroke-linecap="round"/>
</g>
<!-- record dot + dial -->
<circle cx="770" cy="290" r="16" fill="#e5484d"/>
<circle cx="760" cy="590" r="44" fill="#1d2024" stroke="#3a3e45" stroke-width="6"/>
<!-- lens -->
<circle cx="530" cy="450" r="215" fill="url(#barrel)"/>
<circle cx="530" cy="450" r="196" fill="#0c0d0f" stroke="#454a52" stroke-width="5"/>
<circle cx="530" cy="450" r="160" fill="none" stroke="#2a2d32" stroke-width="18" stroke-dasharray="6 10"/>
<circle cx="530" cy="450" r="128" fill="url(#glass)"/>
<ellipse cx="482" cy="398" rx="44" ry="26" fill="#fff" opacity="0.28" transform="rotate(-30 482 398)"/>
<circle cx="590" cy="510" r="10" fill="#fff" opacity="0.18"/>
</svg>""",
)

# ---------------------------------------------------------------- marks (placeholder logos, not real brands)
write(
    "brand/alds-mark.svg",
    """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
<rect x="10" y="10" width="220" height="220" rx="56" fill="#2BAEB0"/>
<path d="M120 52 L182 188 H150 L138 160 H102 L90 188 H58 Z M120 104 L109 136 H131 Z" fill="#0B0B0C"/>
</svg>""",
)
write(
    "clients/tessel-mark.svg",
    """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
<circle cx="120" cy="120" r="110" fill="#B5532F"/>
<path d="M70 92 H170 M120 92 V178" stroke="#FFF8F0" stroke-width="22" stroke-linecap="round"/>
<path d="M84 150 Q120 196 156 150" fill="none" stroke="#FFF8F0" stroke-width="12" stroke-linecap="round"/>
</svg>""",
)
write(
    "clients/kilo-mark.svg",
    """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
<rect x="10" y="10" width="220" height="220" rx="48" fill="#C6F432"/>
<path d="M78 56 V184 M78 126 L160 56 M108 102 L164 184" stroke="#0E1012" stroke-width="26" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>""",
)
