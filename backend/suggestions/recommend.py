"""Picks real trails that are like the hikes someone loved, and says why.

Each trail is compared with every hike the person rated:

    similarity = 0.4 x length + 0.4 x difficulty + 0.2 x same county     (0 to 1)
    score      = similarity to the closest loved hike
                 - half the similarity to the closest "Not for me" hike

This is content-based filtering: it only needs one person's own hikes, not anyone else's.
"""

import json
import re
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

LOVED, DISLIKED = "Loved it", "Not for me"
LENGTH_WEIGHT, DIFFICULTY_WEIGHT, PLACE_WEIGHT = 0.4, 0.4, 0.2
DISLIKE_PENALTY = 0.5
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
    why: str
    score: float


def load_trails() -> list[Trail]:
    return [Trail(**trail) for trail in json.loads(Path(__file__).with_name("trails.json").read_text())]


def split_place(location: str | None) -> tuple[str, str]:
    """County and state in lower case. "King County, Washington" and "King, Washington" are the same place."""
    *before, state = (location or "").lower().split(",")
    return re.sub(r"\s+county$", "", before[0].strip()) if before else "", state.strip()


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
        reasons.append(f"also in {trail.location.split(',')[0]} County")
    if not reasons:
        return f"The closest match to {hike.name}, which you loved."
    listed = reasons[0] if len(reasons) == 1 else f"{', '.join(reasons[:-1])} and {reasons[-1]}"
    return f"You loved {hike.name}. This one is {listed}."


def already_hiked(trail: Trail, hikes: list[RatedHike]) -> bool:
    # Only the state has to match, because a trail on a county line can be filed under either county.
    state = split_place(trail.location)[1]
    return any(plain_name(hike.name) == plain_name(trail.name) and split_place(hike.location)[1] in ("", state) for hike in hikes)


def recommend(hikes: list[RatedHike], trails: list[Trail], count: int = 6) -> list[Suggestion]:
    """`hikes` is someone's ranking, best first."""
    loved = [hike for hike in hikes if hike.sentiment == LOVED]
    disliked = [hike for hike in hikes if hike.sentiment == DISLIKED]
    if not loved:
        return []

    # Each trail goes with the loved hike it is most like. max() keeps the first, so ties go to the higher-ranked hike.
    matches: dict[RatedHike, list[Suggestion]] = defaultdict(list)
    for trail in trails:
        if already_hiked(trail, hikes):
            continue
        closest = max(loved, key=lambda hike: similarity(trail, hike))
        penalty = DISLIKE_PENALTY * max((similarity(trail, hike) for hike in disliked), default=0)
        matches[closest].append(Suggestion(trail, explain(trail, closest), similarity(trail, closest) - penalty))
    for group in matches.values():
        group.sort(key=lambda suggestion: suggestion.score, reverse=True)

    # Take turns between the loved hikes, favorite first, so one of them doesn't decide the whole list.
    picked = []
    for turn in range(count):
        for hike in dict.fromkeys(loved):
            if turn < len(matches[hike]) and len(picked) < count:
                picked.append(matches[hike][turn])
    return picked
