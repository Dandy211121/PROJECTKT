"""Place matching browser evidence beside each other for manual review."""

from pathlib import Path

from PIL import Image, ImageDraw


folder = Path(__file__).resolve().parent
comparison = folder / "comparison"
comparison.mkdir(exist_ok=True)
for reference in sorted((folder / "reference").glob("*.jpg")):
    integrated = folder / "integrated" / reference.name
    if not integrated.exists():
        continue
    with Image.open(reference) as left, Image.open(integrated) as right:
        left.thumbnail((660, 2600), Image.Resampling.LANCZOS)
        right.thumbnail((660, 2600), Image.Resampling.LANCZOS)
        result = Image.new("RGB", (left.width + right.width + 12, max(left.height, right.height) + 30), "#e5ede5")
        draw = ImageDraw.Draw(result)
        draw.text((12, 8), "Kaora-App", fill="#203d31")
        draw.text((left.width + 24, 8), "PROJECTKT", fill="#203d31")
        result.paste(left, (0, 30))
        result.paste(right, (left.width + 12, 30))
        result.save(comparison / reference.name, quality=83, optimize=True)
