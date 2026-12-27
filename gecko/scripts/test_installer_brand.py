"""Regression checks for the actual branding assets embedded in Inno Setup."""

from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import sys

from PIL import Image

from installer_brand import ORANGE, PUBLIC, fit_logo, generate
import build_windows_installer


class InstallerBrandTests(unittest.TestCase):
    def test_generated_artwork_uses_transparency_and_the_onboarding_wordmark(self):
        with tempfile.TemporaryDirectory() as temp:
            output = Path(temp)
            generate(output)
            expected = {
                "installer-hero.png": (900, 420),
                "installer-mark.png": (512, 512),
                "installer-side.png": (328, 628),
            }
            for name, size in expected.items():
                with Image.open(output / name) as image:
                    self.assertEqual(image.size, size)
                    self.assertEqual(image.mode, "RGBA")
                    self.assertLessEqual(image.getpixel((0, 0))[3], 5)
                    self.assertGreater(image.getchannel("A").getextrema()[1], 240)
            with Image.open(output / "installer-hero.png") as hero:
                colors = hero.crop((0, 264, 900, 420)).getcolors(900 * 156)
                self.assertTrue(any(color == ORANGE for _, color in colors))
            with Image.open(output / "cuqui-setup.ico") as icon:
                sizes = icon.ico.sizes()
                self.assertTrue(sizes.issuperset({(16, 16), (32, 32), (48, 48), (256, 256)}))

    def test_logo_has_no_background_glow(self):
        with tempfile.TemporaryDirectory() as temp:
            output = Path(temp)
            generate(output)
            with Image.open(PUBLIC / "cuqui-icon.png") as source:
                logo = source.convert("RGBA")
            # The visible alpha outside the logo must be exactly zero.
            for name, size, center, logo_size, crop_height in (
                ("installer-hero.png", (900, 420), (450, 135), 238, 264),
                ("installer-mark.png", (512, 512), (256, 256), 366, 512),
                ("installer-side.png", (328, 628), (164, 300), 176, 628),
            ):
                expected = Image.new("L", size)
                fitted = fit_logo(logo, logo_size)
                expected.paste(fitted.getchannel("A"),
                               (center[0] - fitted.width // 2, center[1] - fitted.height // 2))
                box = (0, 0, size[0], crop_height)
                with Image.open(output / name) as image:
                    self.assertEqual(image.getchannel("A").crop(box).tobytes(),
                                     expected.crop(box).tobytes(), name)

    def test_build_embeds_branded_assets_and_only_defines_alpha_for_dev(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            package = root / "package with spaces"
            package.mkdir()
            (package / "cuqui.exe").write_bytes(b"test fixture")
            compiler = root / "ISCC.exe"
            compiler.touch()
            output = root / "output"

            def compile_installer(command, **kwargs):
                self.assertEqual(command[0], str(compiler.resolve()))
                self.assertTrue(kwargs["check"])
                self.assertIn(f"/DPackageFolder={package.resolve()}", command)
                brand = Path(next(arg.split("=", 1)[1] for arg in command if arg.startswith("/DBrandFolder=")))
                for filename in ("installer-hero.png", "installer-mark.png", "installer-side.png", "cuqui-setup.ico"):
                    self.assertTrue((brand / filename).is_file())
                self.assertEqual("/DCuquiAlpha" in command, alpha)
                (output / "Cuqui-Setup.exe").write_bytes(b"simulated compiler output")

            for alpha in (False, True):
                argv = [
                    "build_windows_installer.py", "--package-folder", str(package), "--output-folder", str(output),
                    "--version", "1.0.0", "--asset-name", "Cuqui-Setup", "--iscc", str(compiler),
                ]
                if alpha:
                    argv.append("--alpha")
                with patch.object(sys, "argv", argv), patch.object(
                    build_windows_installer.subprocess, "run", side_effect=compile_installer
                ):
                    build_windows_installer.main()

    def test_inno_setup_sets_publisher_and_clean_display_name(self):
        iss = (Path(__file__).resolve().parent / "cuqui-windows.iss").read_text(encoding="utf-8")
        self.assertIn("AppPublisher=TheDerpyMit\n", iss)
        self.assertIn("UninstallDisplayName=Cuqui Browser\n", iss)


if __name__ == "__main__":
    unittest.main()
