"""The web address for suggestions: POST /api/suggestions with someone's ranking, best first.

Nothing sent here is stored or logged, and the service has no access to the database.
"""

from typing import Annotated, Literal

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .recommend import RatedHike, load_trails, recommend

app = FastAPI(title="Viewpoint suggestions")
# Phones and localhost call the live site's copy. No cookies or keys are involved, so any site may ask.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["POST"], allow_headers=["Content-Type"])

TRAILS = load_trails()  # Read once, when the service starts.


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
    suggestions: list[SuggestionOut]


@app.post("/api/suggestions")
def suggestions(request: Request) -> Answer:
    hikes = [RatedHike(**hike.model_dump()) for hike in request.hikes]
    return Answer(suggestions=[SuggestionOut(**vars(found.trail), why=found.why) for found in recommend(hikes, TRAILS)])
