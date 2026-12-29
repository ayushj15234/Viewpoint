from fastapi.testclient import TestClient

from backend.suggestions.api import app
from backend.suggestions.build_trails import difficulty, hike, join, tidy
from backend.suggestions.recommend import RatedHike, Trail, load_trails, recommend, similarity

client = TestClient(app)


def trail(name, miles=5.0, difficulty=3, location="King, Washington"):
    return Trail(name, location, miles, 1000, difficulty, 47.5, -121.5)


def loved(name, miles=5.0, difficulty=3, location="King, Washington"):
    return RatedHike(name, "Loved it", difficulty, location, miles)


def names(suggestions):
    return [suggestion.trail.name for suggestion in suggestions]


def test_a_twin_scores_one_and_an_opposite_scores_near_zero():
    assert similarity(trail("A"), loved("B")) == 1
    assert similarity(trail("A", miles=20, difficulty=5), loved("B", miles=1, difficulty=1, location="Pierce, Washington")) < 0.1


def test_the_closest_trail_comes_first():
    found = recommend([loved("Snow Lake")], [trail("Far", 15, 5), trail("Near", 5.2), trail("Middle", 8, 4)])
    assert names(found) == ["Near", "Middle", "Far"]


def test_hikes_like_a_disliked_one_sink():
    trails = [trail("Long and hard", 6, 4), trail("Short and easy", 4, 2)]
    assert names(recommend([loved("Snow Lake")], trails))[0] == "Long and hard"
    hikes = [loved("Snow Lake"), RatedHike("Mailbox Peak", "Not for me", 5, "King, Washington", 7)]
    assert names(recommend(hikes, trails))[0] == "Short and easy"


def test_hikes_already_logged_are_left_out():
    trails = [trail("Skyline", location="Pierce, Washington"), trail("Mount Si"), trail("New")]
    hikes = [loved("Skyline Trail", location="Pierce County, Washington"), RatedHike("Mt. Si", "It was okay", 4)]
    assert names(recommend(hikes, trails)) == ["New"]
    # The same name in another state is another hike.
    assert "Skyline" in names(recommend([loved("Skyline Trail", location="Page, Virginia")], trails))


def test_every_loved_hike_gets_a_turn():
    short, long = loved("Short one", 2, 1), loved("Long one", 12, 5)
    trails = [trail(f"Short {i}", 2, 1) for i in range(5)] + [trail(f"Long {i}", 12, 5) for i in range(5)]
    assert names(recommend([short, long], trails, 4)) == ["Short 0", "Long 0", "Short 1", "Long 1"]
    assert names(recommend([short], trails, 4)) == ["Short 0", "Short 1", "Short 2", "Short 3"]


def test_reasons_only_name_what_is_shared():
    def why(hike, found):
        return recommend([hike], [found])[0].why
    assert why(loved("Snow Lake"), trail("A")) == "You loved Snow Lake. This one is about as long, about as hard and also in King County."
    assert why(loved("Snow Lake", miles=None, location=None), trail("A")) == "You loved Snow Lake. This one is about as hard."
    assert why(loved("Snow Lake", 1, 1, "Page, Virginia"), trail("A", 9, 5)) == "The closest match to Snow Lake, which you loved."


def test_nothing_loved_means_no_suggestions():
    assert recommend([], load_trails()) == []
    assert recommend([RatedHike("Mailbox Peak", "Not for me", 5)], load_trails()) == []


def test_the_trail_list_is_usable():
    trails = load_trails()
    assert len(trails) > 500
    assert len({(item.name, item.location) for item in trails}) == len(trails)
    for item in trails:
        assert item.location.endswith(", Washington") and 1 <= item.difficulty <= 5 and 1 <= item.miles <= 20
        assert 45.5 < item.lat < 49.1 and -124.9 < item.lon < -116.9


def test_the_address_answers_and_refuses_bad_input():
    body = {"hikes": [{"name": "Snow Lake", "location": "King, Washington", "sentiment": "Loved it", "difficulty": 3, "miles": 7.2}]}
    answer = client.post("/api/suggestions", json=body, headers={"Origin": "http://localhost:8081"})
    assert answer.status_code == 200 and answer.headers["access-control-allow-origin"] == "*"
    found = answer.json()["suggestions"]
    assert len(found) == 6 and all(item["why"].startswith("You loved Snow Lake.") for item in found)
    assert client.post("/api/suggestions", json={"hikes": []}).json() == {"suggestions": []}
    for change in ({"difficulty": 9}, {"sentiment": "Meh"}, {"miles": -1}, {"name": "x" * 301}):
        assert client.post("/api/suggestions", json={"hikes": [body["hikes"][0] | change]}).status_code == 422


def test_names_and_difficulty_from_the_map_data():
    assert tidy("SNOW LAKE TR") == "Snow Lake Trail"
    assert tidy("Burroughs Mtn") == "Burroughs Mountain"
    assert [difficulty(miles, 1000) for miles in (1, 3, 8, 15, 30)] == [1, 2, 3, 4, 5]


def test_loops_are_walked_once_and_other_trails_there_and_back(monkeypatch):
    monkeypatch.setattr("backend.suggestions.build_trails.measure", lambda points: (1609.344, 304.8))
    a, b, c, d = (0, 0), (0, 1), (1, 1), (5, 5)
    [out_and_back] = join([("A", [a, b])])
    assert [round(value) for value in hike(out_and_back)] == [2, 1000]
    [loop] = join([("A", [a, b]), ("A", [b, c]), ("A", [c, a])])
    assert [round(value) for value in hike(loop)] == [3, 1500]
    [lollipop] = join([("A", [a, b]), ("A", [b, c]), ("A", [c, a]), ("A", [a, d])])
    assert [round(value) for value in hike(lollipop)] == [5, 2500]
