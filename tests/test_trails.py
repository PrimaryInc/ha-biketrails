import importlib.util
import pathlib

spec = importlib.util.spec_from_file_location(
    "trails", pathlib.Path(__file__).resolve().parent.parent / "custom_components/biketrails/trails.py")
trails = importlib.util.module_from_spec(spec)
spec.loader.exec_module(trails)


def pts(*pairs):
    return [{"lat": a, "lon": b} for a, b in pairs]


def test_relation_without_name_or_ref_is_skipped():
    rel = {"type": "relation", "id": 1, "tags": {"route": "bicycle"},
           "members": [{"type": "way", "geometry": pts((60, 10), (60.01, 10))}]}
    assert trails.build_routes([rel]) == []
    rel["tags"]["ref"] = "7"
    (route,) = trails.build_routes([rel])
    assert (route["id"], route["name"], route["kind"]) == ("r1", "7", "road")
    assert 1.0 < route["length_km"] < 1.2


def test_ways_with_one_name_merge_only_where_they_meet():
    def way(i, a, b, scale):
        return {"type": "way", "id": i, "tags": {"name": "Stien", "mtb:scale": scale}, "geometry": pts(a, b)}
    routes = trails.build_routes([
        way(5, (60, 10), (60.001, 10), "1"),
        way(3, (60.001, 10), (60.002, 10), "2+"),
        way(9, (61, 10), (61.001, 10), "0-"),
    ])
    assert sorted((r["id"], r["difficulty"]) for r in routes) == [("w3", 2), ("w9", 0)]


def test_simplify_keeps_corners_and_drops_straight_points():
    line = [[60, 10], [60.001, 10], [60.002, 10], [60.002, 10.002]]
    assert trails.simplify(line, 5) == [[60, 10], [60.002, 10], [60.002, 10.002]]


def test_present_sorts_by_distance():
    far = {"name": "b", "lines": [[[61, 10], [61.01, 10]]]}
    near = {"name": "a", "lines": [[[60, 10], [60.01, 10]]]}
    assert [r["name"] for r in trails.present([far, near], 60, 10, 5)] == ["a", "b"]


def test_route_query_escapes_names():
    assert r'"name"="A \"B\""' in trails.route_query("w1", 'A "B"', 60, 10)


def test_clamp_box():
    box = trails.clamp_box({"min_lat": 55, "max_lat": 65, "min_lon": 0, "max_lon": 20})
    assert round((box["max_lat"] - box["min_lat"]) * 111.32) == 50


def test_places_skip_norway_from_the_world_source_and_share_the_list():
    feature = {"geometry": {"coordinates": [-109.5, 38.6]},
               "properties": {"name": "Moab", "state": "Utah", "country": "United States", "countrycode": "US"}}
    norwegian = {"geometry": {"coordinates": [10, 60]}, "properties": {"name": "X", "countrycode": "NO"}}
    (place,) = trails.world_places({"features": [feature, norwegian]})
    assert (place["lat"], place["lon"], place["place"]) == (38.6, -109.5, "Utah, United States")
    norway = [{"name": f"Moaberg {i}"} for i in range(10)]
    world = [{"name": "Moab"}] + [{"name": f"Moabit {i}"} for i in range(9)]
    merged = trails.merge_places(norway, world, "moab ")
    assert len(merged) == 10 and merged[0]["name"] == "Moab" and merged[1]["name"] == "Moaberg 0"
    assert trails.merge_places(norway, [], "x") == norway
    assert trails.merge_places([], world, "x") == world
