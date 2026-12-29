"""The web address for suggestions: POST /api/suggestions with someone's ranking, best first.

Nothing sent here is stored or logged, and the service has no access to the database.
"""

from collections import defaultdict
from typing import Annotated, Literal

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .recommend import RatedHike, Suggestion, load_trails, home_state, recommend, split_place

app = FastAPI(title="Viewpoint suggestions")
# Phones and localhost call the live site's copy. No cookies or keys are involved, so any site may ask.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["POST"], allow_headers=["Content-Type"])

# Read once, when the service starts.
TRAILS = defaultdict(list)
for trail in load_trails():
    TRAILS[split_place(trail.location)[1]].append(trail)
NOTABLE = [trail for trails in TRAILS.values() for trail in trails if trail.notable]


# FastAPI checks every request against these and refuses anything that doesn't fit.
class HikeIn(BaseModel):
    name: str = Field(max_length=300)
    sentiment: Literal["Loved it", "It was okay", "Not for me"]
    difficulty: int = Field(ge=1, le=5)
    location: str | None = Field(None, max_length=300)
    miles: float | None = Field(None, gt=0, allow_inf_nan=False)


class Request(BaseModel):
    hikes: Annotated[list[HikeIn], Field(max_length=1000)]


class SuggestionOut(BaseModel):
    name: str
    location: str
    miles: float
    climb_feet: int
    difficulty: int
    lat: float
    lon: float
    why: str


class Answer(BaseModel):
    state: str | None  # The state most of the hikes are in, or None if no hike says where it was.
    in_state: list[SuggestionOut]
    other_states: list[SuggestionOut]


def listed(found: list[Suggestion]) -> list[SuggestionOut]:
    return [SuggestionOut(**vars(item.trail), why=item.why) for item in found]


@app.post("/api/suggestions")
def suggestions(request: Request) -> Answer:
    hikes = [RatedHike(**hike.model_dump()) for hike in request.hikes]
    state = home_state(hikes)
    # Few people travel for a neighborhood path, so other states only offer notable trails, each from a different state.
    elsewhere = [trail for trail in NOTABLE if split_place(trail.location)[1] != state]
    return Answer(
        state=state.title().replace(" Of ", " of ") if state else None,
        in_state=listed(recommend(hikes, TRAILS[state])) if state else [],
        other_states=listed(recommend(hikes, elsewhere, one_per_state=True)),
    )
