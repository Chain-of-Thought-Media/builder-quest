"""Regenerate the public practice backgrounds after editing paintValley.

Requires Chromium, Python Playwright and Pillow only when refreshing art.
Run "python scripts/valley.py" from the checkout. Set CHROME to a local Chrome
binary if it isn't /usr/bin/chromium. For reproducible files use the same
Chromium and WebP versions. Commit both site/valley-*.webp files together.
Ordinary builds and the self-contained game do not require a browser.
"""
import base64
from io import BytesIO
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from build import build

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def main():
    with TemporaryDirectory() as tmp, sync_playwright() as p:
        game = build(out=Path(tmp) / "practice.html")
        browser = p.chromium.launch(
            executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
            chromium_sandbox=os.getenv("CHROME_SANDBOX", "1") != "0",
        )
        page = browser.new_page(reduced_motion="reduce")
        url = "https://art.test/practice.html"
        page.route("**/*", lambda route: route.fulfill(path=game, content_type="text/html; charset=utf-8")
                   if route.request.url == url else route.abort())
        page.goto(url)
        for sky in ("day", "night"):
            png = page.evaluate("night => paintValley(night)", sky == "night")
            image = Image.open(BytesIO(base64.b64decode(png.split(",")[1]))).convert("RGBA")
            encoded = BytesIO()
            image.save(encoded, "WEBP", lossless=True, quality=100, method=6, exact=True)
            restored = Image.open(encoded).convert("RGBA")
            if image.tobytes() != restored.tobytes():
                raise ValueError(f"{sky} failed lossless conversion")
            path = ROOT / "site" / f"valley-{sky}.webp"
            path.write_bytes(encoded.getvalue())
            print(path.name, image.size, path.stat().st_size, "bytes")
        browser.close()


if __name__ == "__main__":
    main()
