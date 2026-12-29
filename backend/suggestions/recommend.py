"""Picks real trails that are like the hikes someone loved, and says why.

Each trail is compared with every hike the person rated:

    similarity = 0.4 x length + 0.4 x difficulty + 0.2 x same county     (0 to 1)
    score      = similarity to the closest loved hike
                 - half the similarity to the closest "Not for me" hike

This is content-based filtering: it only needs one person's own hikes, not anyone else's.
"""

import json
import re
import zlib
from collections import Counter, defaultdict
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

LOVED, DISLIKED = "Loved it", "Not for me"
LENGTH_WEIGHT, DIFFICULTY_WEIGHT, PLACE_WEIGHT = 0.4, 0.4, 0.2
DISLIKE_PENALTY = 0.5
CLOSE_LOOK = 15  # Only the top loved and disliked hikes are compared, so a long journal stays fast.
STATES = dict(entry.split(" ", 1) for entry in (
    "al alabama,ak alaska,az arizona,ar arkansas,ca california,co colorado,ct connecticut,de delaware,dc district of columbia,fl florida,"
    "ga georgia,hi hawaii,id idaho,il illinois,in indiana,ia iowa,ks kansas,ky kentucky,la louisiana,me maine,md maryland,ma massachusetts,"
    "mi michigan,mn minnesota,ms mississippi,mo missouri,mt montana,ne nebraska,nv nevada,nh new hampshire,nj new jersey,nm new mexico,"
    "ny new york,nc north carolina,nd north dakota,oh ohio,ok oklahoma,or oregon,pa pennsylvania,ri rhode island,sc south carolina,"
    "sd south dakota,tn tennessee,tx texas,ut utah,vt vermont,va virginia,wa washington,wv west virginia,wi wisconsin,wy wyoming").split(","))
UNKNOWN = 0.5  # A missing length or place counts neither for nor against.


@dataclass(frozen=True)
class Trail:
    name: str
    location: str  # "King, Washington"
    miles: float
    climb_feet: float
    difficulty: int  # 1 to 5, as in the app
    lat: float
    lon: float
    notable: bool  # Run by the National Park Service, or a National Recreation Trail.


@dataclass(frozen=True)
class RatedHike:
    name: str
    sentiment: str
    difficulty: int
    location: str | None = None
    miles: float | None = None


@dataclass(frozen=True)
class Suggestion:
    trail: Trail
    like: RatedHike  # The loved hike it is closest to.
    score: float

    @property
    def why(self) -> str:
        return explain(self.trail, self.like)


def load_trails() -> list[Trail]:
    files = sorted(Path(__file__).with_name("trails").glob("*.json"))
    return [Trail(**trail) for file in files for trail in json.loads(file.read_text())]


@lru_cache(maxsize=10_000)
def split_place(location: str | None) -> tuple[str, str]:
    """County and state in lower case. "King County, WA" and "King, Washington" are the same place."""
    *before, state = (location or "").lower().split(",")
    return re.sub(r"\s+county$", "", before[0].strip()) if before else "", STATES.get(state.strip(), state.strip())


def home_state(hikes: list[RatedHike]) -> str | None:
    """The US state most of someone's hikes are in. A tie goes to the higher-ranked hike."""
    states = Counter(state for hike in hikes if (state := split_place(hike.location)[1]) in STATES.values())
    return max(states, key=states.get) if states else None


def plain_name(name: str) -> str:
    """"Skyline Trail" and "Skyline" are the same hike."""
    name = re.sub(r"\bmt\b\.?", "mount", name.lower())
    return re.sub(r"\b(the|trail)\b|[^a-z0-9]", "", name)


def length_similarity(trail: Trail, hike: RatedHike) -> float:
    if not hike.miles:
        return UNKNOWN
    return min(trail.miles, hike.miles) / max(trail.miles, hike.miles)


def difficulty_similarity(trail: Trail, hike: RatedHike) -> float:
    return 1 - abs(trail.difficulty - hike.difficulty) / 4


def place_similarity(trail: Trail, hike: RatedHike) -> float:
    county, state = split_place(hike.location)
    if not county:
        return UNKNOWN
    return float((county, state) == split_place(trail.location))


def similarity(trail: Trail, hike: RatedHike) -> float:
    return (LENGTH_WEIGHT * length_similarity(trail, hike)
            + DIFFICULTY_WEIGHT * difficulty_similarity(trail, hike)
            + PLACE_WEIGHT * place_similarity(trail, hike))


def explain(trail: Trail, hike: RatedHike) -> str:
    """Only names what the two really have in common."""
    reasons = []
    if hike.miles and length_similarity(trail, hike) >= 0.8:
        reasons.append("about as long")
    if trail.difficulty == hike.difficulty:
        reasons.append("about as hard")
    if place_similarity(trail, hike) == 1:
        county, state = trail.location.split(", ")
        # These have boroughs and parishes instead of counties.
        reasons.append(f"also in the {county} area" if state in ("Alaska", "Louisiana", "District of Columbia") else f"also in {county} County")
    if not reasons:
        return f"The closest match to {hike.name}, which you loved."
    listed = reasons[0] if len(reasons) == 1 else f"{', '.join(reasons[:-1])} and {reasons[-1]}"
    return f"You loved {hike.name}. This one is {listed}."


def recommend(hikes: list[RatedHike], trails: list[Trail], count: int = 6, one_per_state: bool = False) -> list[Suggestion]:
    """`hikes` is someone's ranking, best first."""
    loved = [hike for hike in hikes if hike.sentiment == LOVED][:CLOSE_LOOK]
    disliked = [hike for hike in hikes if hike.sentiment == DISLIKED][-CLOSE_LOOK:]
    if not loved:
        return []

    # Only the state has to match, because a trail on a county line can be filed under either county.
    logged = {(plain_name(hike.name), split_place(hike.location)[1]) for hike in hikes}

    # Each trail goes with the loved hike it is most like. max() keeps the first, so ties go to the higher-ranked hike.
    matches: dict[RatedHike, list[Suggestion]] = defaultdict(list)
    for trail in trails:
        name = plain_name(trail.name)
        if (name, split_place(trail.location)[1]) in logged or (name, "") in logged:
            continue
        closest = max(loved, key=lambda hike: similarity(trail, hike))
        penalty = DISLIKE_PENALTY * max((similarity(trail, hike) for hike in disliked), default=0)
        matches[closest].append(Suggestion(trail, closest, similarity(trail, closest) - penalty))
    for group in matches.values():
        # Equal scores are common when a hike has no length. The checksum mixes those, so they aren't all from Alabama.
        group.sort(key=lambda item: (-item.score, zlib.crc32(item.trail.name.encode())))

    # Take turns between the loved hikes, favorite first, so one of them doesn't decide the whole list.
    picked = []
    states = set()
    queues = [iter(matches[hike]) for hike in dict.fromkeys(loved)]
    while queues and len(picked) < count:
        for queue in list(queues):
            found = next((item for item in queue if not one_per_state or split_place(item.trail.location)[1] not in states), None)
            if found is None:
                queues.remove(queue)
            elif len(picked) < count:
                picked.append(found)
                states.add(split_place(found.trail.location)[1])
    return picked
