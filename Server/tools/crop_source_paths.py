"""Separate editable crop sheets from files served to the client."""
from functools import lru_cache
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
RUNTIME_ITEMS = ROOT / "Server/assets/textures/items"
SOURCE_ITEMS = ROOT / "ArtSource/crops/items"
ATLAS_CONFIG = ROOT / "Web/assets/scripts/config/CropStageAtlasConfig.ts"


@lru_cache(maxsize=1)
def crop_atlas_layout() -> dict[str, int]:
    config = ATLAS_CONFIG.read_text(encoding="utf-8-sig")
    block = config.split("const CROP_STAGE_ATLAS_LAYOUT", 1)[1].split("export function", 1)[0]
    rows = re.findall(r'^\s*"([^"]+)":\s*\{\s*page:\s*(\d+),', block, re.MULTILINE)
    if not rows or len(dict(rows)) != len(rows):
        raise ValueError("Invalid crop stage atlas layout")
    return {crop: int(page) for crop, page in rows}


def sheet_directory(category: str, crop: str) -> Path:
    root = SOURCE_ITEMS if crop in crop_atlas_layout() else RUNTIME_ITEMS
    return root / category / crop
