"""Accept static garment photos only. Store re-encoded pixels, never the source."""

from io import BytesIO

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_FILE = 12 * 1024 * 1024
MAX_PIXELS = 26_000_000


def normalize(upload: UploadFile) -> dict[str, bytes]:
    if upload.size and upload.size > MAX_FILE:
        raise HTTPException(413, "Image too large")
    try:
        with Image.open(upload.file, formats=["JPEG", "PNG", "WEBP"]) as img:
            if img.width * img.height > MAX_PIXELS or getattr(img, "is_animated", False):
                raise HTTPException(422, "Unsupported dimensions or animation")
            img.draft("RGB", (1600, 1600))
            img.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
            photo = ImageOps.exif_transpose(img).convert("RGBA")
            photo.info.clear()
            result = {}
            for name, size in (("image", 1600), ("thumbnail", 420)):
                photo.thumbnail((size, size), Image.Resampling.LANCZOS)
                with BytesIO() as out:
                    photo.save(out, format="WEBP", quality=87)
                    result[name] = out.getvalue()
            return result
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError, SyntaxError):
        raise HTTPException(422, "Invalid image") from None
