"""Frame tiling (so small plates are seen near native resolution) and box geometry."""

from typing import Any

# The detector letterboxes its input to 384px, so a plate that is ~2-3% of a
# wide photo's width ends up ~10px and is missed. Besides the full frame we
# also run overlapping crops of a fixed pixel size (TILE_SIZE), so a small or
# distant plate is seen at roughly native resolution however large the photo
# is. MAX_TILES caps the cost on huge frames by growing the tile instead.
TILE_SIZE = 640
TILE_OVERLAP = 0.25  # a plate up to ~25% of a tile wide survives a tile seam
MAX_TILES = 24
MIN_TILED_SIDE = 768  # smaller frames have nothing to gain from tiling; if they read nothing they are retried upscaled
DUPLICATE_OVERLAP = 0.5  # intersection / smaller box area above this = same plate


EDGE_MARGIN = 3  # px


def touches_inner_edge(box: Any, tile: tuple[int, int, int, int], width: int, height: int) -> bool:
    """True if the box (tile coords) touches a tile side that is not also the frame's border, i.e. it may be cut by the seam."""
    x0, y0, x1, y1 = tile
    return (
        (x0 > 0 and box.x1 <= EDGE_MARGIN)
        or (y0 > 0 and box.y1 <= EDGE_MARGIN)
        or (x1 < width and box.x2 >= x1 - x0 - EDGE_MARGIN)
        or (y1 < height and box.y2 >= y1 - y0 - EDGE_MARGIN)
    )


def axis_starts(length: int, tile: int) -> list[int]:
    """Start offsets of the tiles along one axis: evenly spread, overlapping by about TILE_OVERLAP, last one flush with the end."""
    if length <= tile:
        return [0]
    step = max(1, int(tile * (1 - TILE_OVERLAP)))
    count = -(-(length - tile) // step) + 1  # ceil
    return [round(i * (length - tile) / (count - 1)) for i in range(count)]


def frame_tiles(width: int, height: int) -> list[tuple[int, int, int, int]]:
    """Regions (x0, y0, x1, y1) to detect in: the full frame first, then an overlapping grid of tiles for big frames."""
    tiles = [(0, 0, width, height)]
    if max(width, height) < MIN_TILED_SIDE:
        return tiles
    tile = TILE_SIZE
    while len(axis_starts(width, tile)) * len(axis_starts(height, tile)) > MAX_TILES:
        tile = int(tile * 1.15)
    tile_w, tile_h = min(tile, width), min(tile, height)
    for y0 in axis_starts(height, tile_h):
        for x0 in axis_starts(width, tile_w):
            tiles.append((x0, y0, x0 + tile_w, y0 + tile_h))
    return tiles


def overlap(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> float:
    """Intersection area / area of the smaller box (not IoU), so a small box inside a big one counts as a full overlap."""
    iw = min(a[2], b[2]) - max(a[0], b[0])
    ih = min(a[3], b[3]) - max(a[1], b[1])
    if iw <= 0 or ih <= 0:
        return 0.0
    smaller = min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1]))
    return (iw * ih) / smaller if smaller > 0 else 0.0
