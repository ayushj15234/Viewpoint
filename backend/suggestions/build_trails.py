"""Builds trails.json, the list of real trails that suggestions are picked from.

Run it by hand when the list should change. The live service only reads the result.

    pip install -r backend/suggestions/requirements-dev.txt
    python backend/suggestions/build_trails.py

Trail lines and county borders come from the US Geological Survey (public domain).
Heights come from the open Terrain Tiles on AWS. Neither says how hard a trail is, so
the climb is measured along the line and turned into a difficulty.
"""

import gzip
import json
import math
import re
import urllib.request
import zipfile
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

import networkx as nx
import numpy as np
import shapefile
from shapely import STRtree
from shapely.geometry import LineString, Point, shape

STATE = "Washington"
USGS = "https://prd-tnm.s3.amazonaws.com/StagedProducts"
HEIGHTS = "https://elevation-tiles-prod.s3.amazonaws.com/skadi"
DOWNLOADS = Path.home() / ".cache" / "viewpoint-trails"
OUTPUT = Path(__file__).with_name("trails.json")

MILE = 1609.344  # metres
FOOT = 0.3048  # metres
STEP = 60  # Metres between height readings along a trail.
MIN_MILES, MAX_MILES = 1, 20  # A day hike, there and back.
NEAR_ROAD = 0.001  # Degrees, about 100 metres.

# Lines that aren't a hike of their own, or aren't for walking in summer.
NOT_A_HIKE = re.compile(
    r"\b(spur|cg|connector|cutoff|cut off|access|campground|camp ?site|road|rd|4wd|atv|ohv|jeep|motorcycle|"
    r"xc|ski|snow ?shoe|snowmobile|sno-?park|nordic|horse|equestrian|stock|bike|unnamed|unknown|parking|"
    r"service|sidewalk|tie|paved|trailhead|national (scenic|historic) trail)\b|#|\d{3}", re.I)
SHORT_FORMS = {"mtn": "Mountain", "mt": "Mount",
               "cr": "Creek", "crk": "Creek", "fk": "Fork", "lk": "Lake",
               "n": "North", "s": "South", "e": "East", "w": "West",
               "tr": "Trail", "trl": "Trail", "trai": "Trail"}
OTHER_NAMES = {"Lake 22": "Lake Twentytwo"}  # Where the map's name isn't the one people use.
SMALL_WORDS = {"a", "and", "at", "by", "in", "of", "on", "the", "to", "via"}


def download(url: str) -> Path:
    path = DOWNLOADS / url.rsplit("/", 1)[1]
    if not path.exists():
        print("Downloading", url)
        DOWNLOADS.mkdir(parents=True, exist_ok=True)
        part = path.with_suffix(".part")
        urllib.request.urlretrieve(url, part)
        part.rename(path)
    return path


def read_shapes(url: str, layer: str) -> shapefile.Reader:
    files = zipfile.ZipFile(download(url))
    return shapefile.Reader(**{kind: files.open(f"Shape/{layer}.{kind}") for kind in ("shp", "shx", "dbf")})


@lru_cache(maxsize=None)
def height_tile(lat: int, lon: int) -> np.ndarray:
    """One square degree of heights in metres, one reading about every 30 metres."""
    name = f"{'N' if lat >= 0 else 'S'}{abs(lat):02}{'E' if lon >= 0 else 'W'}{abs(lon):03}"
    data = gzip.decompress(download(f"{HEIGHTS}/{name[:3]}/{name}.hgt.gz").read_bytes())
    return np.frombuffer(data, ">i2").reshape(3601, 3601)


def height(lon: float, lat: float) -> float:
    south, west = math.floor(lat), math.floor(lon)
    tile = height_tile(south, west)
    # The first row of a tile is its north edge. Blend the four readings around the point.
    y, x = (south + 1 - lat) * 3600, (lon - west) * 3600
    row, col = min(int(y), 3599), min(int(x), 3599)
    down, right = y - row, x - col
    square = tile[row:row + 2, col:col + 2].astype(float)
    return float(np.array([1 - down, down]) @ square @ np.array([1 - right, right]))


def measure(points: list[tuple[float, float]]) -> tuple[float, float]:
    """Length in metres, and metres climbed plus metres descended, along one line."""
    # Degrees of longitude shrink toward the poles, so scale them to get true distances.
    scale = math.cos(math.radians(points[0][1]))
    line = LineString([(lon * 111_320 * scale, lat * 111_320) for lon, lat in points])
    stops = max(2, round(line.length / STEP) + 1)
    path = LineString(points)
    heights = np.array([height(*path.interpolate(i / (stops - 1), normalized=True).coords[0]) for i in range(stops)])
    # The map line can sit a little beside the real trail, which reads as small bumps on a slope. Averaging hides them.
    if stops >= 5:
        padded = np.pad(heights, 2, mode="edge")
        heights = np.convolve(padded, np.ones(5) / 5, mode="valid")
    return line.length, float(np.abs(np.diff(heights)).sum())


def tidy(name: str) -> str:
    name = re.sub(r"\s+", " ", name.replace("_", " ")).strip(" -.")
    if name.isupper() or name.islower():
        words = name.lower().split(" ")
        name = " ".join(word if i and word in SMALL_WORDS else word[:1].upper() + word[1:] for i, word in enumerate(words))
    name = " ".join(SHORT_FORMS.get(word.lower().rstrip("."), word) for word in name.split(" "))
    return OTHER_NAMES.get(name, name)


def same_name(name: str) -> str:
    return re.sub(r"\b(the|trail)\b|[^a-z0-9]", "", name.lower())


def difficulty(miles: float, climb_feet: float) -> int:
    """The Shenandoah National Park rating, whose five steps match the app's Easy to Very hard."""
    rating = math.sqrt(2 * climb_feet * miles)
    return 1 + sum(rating >= limit for limit in (50, 100, 150, 200))


def read_segments():
    """Named lines people may walk, grouped by name."""
    segments = defaultdict(list)
    source = read_shapes(f"{USGS}/Tran/Shape/TRAN_{STATE}_State_Shape.zip", "Trans_TrailSegment")
    for item in source.iterShapeRecords():
        record = item.record.as_dict()
        name = tidy(record["name"] or "")
        if (not name or NOT_A_HIKE.search(name) or record["trailtype"] != "Terra Trail" or record["hikerpedes"] == "N"
                or record["ohvover50i"].startswith("Y") or record["motorcycle"].startswith("Y")):
            continue
        ends = list(item.shape.parts) + [len(item.shape.points)]
        for start, end in zip(ends, ends[1:]):
            points = [tuple(point[:2]) for point in item.shape.points[start:end]]
            if len(points) > 1:
                segments[same_name(name), record["sourceorig"]].append((name, points))
    return segments


def read_roads() -> STRtree:
    url = f"{USGS}/Tran/Shape/TRAN_{STATE}_State_Shape.zip"
    layers = [name[6:-4] for name in zipfile.ZipFile(download(url)).namelist() if re.search(r"/Trans_RoadSegment.*\.shp$", name)]
    return STRtree([LineString(road.points) for layer in layers for road in read_shapes(url, layer).iterShapes() if len(road.points) > 1])


def join(lines):
    """Splits lines sharing a name into separate trails, by which ones touch."""
    graph = nx.MultiGraph()
    for name, points in lines:
        # About 11 metres, because ends that should meet are often slightly apart.
        ends = [(round(lon, 4), round(lat, 4)) for lon, lat in (points[0], points[-1])]
        graph.add_edge(*ends, name=name, points=points)
    return [graph.subgraph(nodes) for nodes in nx.connected_components(graph)]


def hike(trail: nx.MultiGraph):
    """Miles and feet climbed for the whole outing."""
    # Without a bridge you never have to turn around: that part is a loop, walked once. A bridge is walked both ways.
    simple = nx.Graph(trail)
    bridges = {frozenset(edge) for edge in nx.bridges(simple) if trail.number_of_edges(*edge) == 1}
    metres = climb = 0
    for start, end, line in trail.edges(data=True):
        length, up_and_down = measure(line["points"])
        there_and_back = frozenset((start, end)) in bridges
        metres += length * (2 if there_and_back else 1)
        # What goes down on the way out comes up on the way back.
        climb += up_and_down * (1 if there_and_back else 0.5)
    return metres / MILE, climb / FOOT


def main():
    counties = [(shape(item.shape), item.record["COUNTY_NAM"]) for item in
                read_shapes(f"{USGS}/GovtUnit/Shape/GOVTUNIT_{STATE}_State_Shape.zip", "GU_CountyOrEquivalent").iterShapeRecords()]
    borders = STRtree([border for border, _ in counties])
    roads = read_roads()
    trails = {}
    for lines in read_segments().values():
        for trail in join(lines):
            miles, climb = hike(trail)
            if not MIN_MILES <= miles <= MAX_MILES:
                continue
            # A trail that only starts partway along another one would look far shorter than the day it takes.
            if not any(len(roads.query(Point(end), predicate="dwithin", distance=NEAR_ROAD)) for end in trail.nodes):
                continue
            points = [point for *_, line in trail.edges(data=True) for point in line["points"]]
            lon, lat = points[len(points) // 2]
            found = borders.query(Point(lon, lat), predicate="within")
            if not len(found):
                continue
            county = counties[found[0]][1]
            name = next(iter(trail.edges(data=True)))[2]["name"]
            entry = {
                "name": name, "location": f"{county}, {STATE}", "miles": round(miles, 1), "climb_feet": round(climb, -1),
                "difficulty": difficulty(miles, climb), "lat": round(lat, 4), "lon": round(lon, 4),
            }
            # The same trail can come from two agencies. Keep the longer line, which is usually the complete one.
            key = same_name(name), county
            if key not in trails or trails[key]["miles"] < entry["miles"]:
                trails[key] = entry
    listed = sorted(trails.values(), key=lambda trail: (trail["name"], trail["location"]))
    OUTPUT.write_text("[\n" + ",\n".join(json.dumps(trail) for trail in listed) + "\n]\n")
    print(f"{len(listed)} trails written to {OUTPUT}")


if __name__ == "__main__":
    main()
