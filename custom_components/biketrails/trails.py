"""Turn OpenStreetMap elements into bike routes. Pure functions, no Home Assistant."""

from __future__ import annotations

from math import asin, cos, radians, sin, sqrt
import re

M_PER_DEG = 111_320.0


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    a = sin(radians(lat2 - lat1) / 2) ** 2
    a += cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lon2 - lon1) / 2) ** 2
    return 12742 * asin(sqrt(a))


def around_query(lat: float, lon: float, radius_km: float) -> str:
    return _query(f"(around:{radius_km * 1000:.0f},{lat:.5f},{lon:.5f})")


def box_query(box: dict) -> str:
    return _query(f"({box['min_lat']:.5f},{box['min_lon']:.5f},{box['max_lat']:.5f},{box['max_lon']:.5f})")


def _query(area: str) -> str:
    return (
        "[out:json][timeout:90];("
        f'relation["type"="route"]["route"~"^(bicycle|mtb)$"]{area};'
        f'way["mtb:scale"]["name"]{area};'
        ");out geom;"
    )


def route_query(route_id: str, name: str, lat: float, lon: float) -> str:
    """One route again, by id. A named path is several ways, so those are found by name."""
    if route_id.startswith("r"):
        return f"[out:json][timeout:90];relation({int(route_id[1:])});out geom;"
    safe = name.replace("\\", "\\\\").replace('"', '\\"')
    return f'[out:json][timeout:60];way["mtb:scale"]["name"="{safe}"](around:5000,{lat:.5f},{lon:.5f});out geom;'


def clamp_box(box: dict, max_km: float = 50) -> dict:
    """Keep an area search to a size the public server answers quickly."""
    lat = (box["min_lat"] + box["max_lat"]) / 2
    lon = (box["min_lon"] + box["max_lon"]) / 2
    half_lat = min((box["max_lat"] - box["min_lat"]) / 2, max_km / 2 / 111.32)
    half_lon = min((box["max_lon"] - box["min_lon"]) / 2, max_km / 2 / (111.32 * max(cos(radians(lat)), 0.1)))
    return {"min_lat": lat - half_lat, "max_lat": lat + half_lat,
            "min_lon": lon - half_lon, "max_lon": lon + half_lon}


def difficulty(value: str | None) -> int | None:
    """mtb:scale is 0-6, sometimes written as "2+" or "1-"."""
    found = re.match(r"\s*([0-6])", value or "")
    return int(found.group(1)) if found else None


def _line(geometry: list | None) -> list[list[float]]:
    return [[p["lat"], p["lon"]] for p in geometry or [] if p]


def length_km(lines: list) -> float:
    return sum(distance_km(*a, *b) for line in lines for a, b in zip(line, line[1:]))


def _tagged_km(value: str | None) -> float | None:
    found = re.fullmatch(r"\s*(\d+(?:[.,]\d+)?)\s*(?:km)?\s*", value or "")
    return float(found.group(1).replace(",", ".")) if found else None


def _route(route_id: str, name: str, tags: dict, lines: list, kind: str, scale: int | None) -> dict:
    website = tags.get("website") or ""
    return {
        "id": route_id,
        "name": name,
        "kind": kind,
        "network": tags.get("network"),
        "difficulty": scale,
        "length_km": round(_tagged_km(tags.get("distance")) or length_km(lines), 1),
        "surface": tags.get("surface"),
        "website": website if website.startswith(("https://", "http://")) else None,
        "lines": lines,
    }


def _touches(a: list, b: list, limit_km: float = 0.5) -> bool:
    ends_a = [p for line in a for p in (line[0], line[-1])]
    ends_b = [p for line in b for p in (line[0], line[-1])]
    return any(distance_km(*p, *q) <= limit_km for p in ends_a for q in ends_b)


def build_routes(elements: list[dict]) -> list[dict]:
    routes: list[dict] = []
    paths: dict[str, list[dict]] = {}
    for element in elements:
        tags = element.get("tags") or {}
        if element["type"] == "relation":
            name = tags.get("name") or (f"{tags['ref']}" if tags.get("ref") else None)
            lines = [line for m in element.get("members", []) if m.get("type") == "way"
                     if len(line := _line(m.get("geometry"))) > 1]
            if name and lines:
                kind = "mtb" if tags.get("route") == "mtb" else "road"
                routes.append(_route(f"r{element['id']}", name, tags, lines, kind,
                                     difficulty(tags.get("mtb:scale"))))
        elif element["type"] == "way" and tags.get("name"):
            line = _line(element.get("geometry"))
            if len(line) > 1:
                paths.setdefault(tags["name"], []).append({"id": element["id"], "tags": tags, "lines": [line]})

    # Ways with the same name are one trail only where they actually meet.
    for name, parts in paths.items():
        groups: list[list[dict]] = []
        for part in parts:
            near = [g for g in groups if any(_touches(part["lines"], other["lines"]) for other in g)]
            merged = [part] + [p for g in near for p in g]
            groups = [g for g in groups if g not in near] + [merged]
        for group in groups:
            lines = [line for p in group for line in p["lines"]]
            scales = [s for p in group if (s := difficulty(p["tags"].get("mtb:scale"))) is not None]
            tags = {k: v for k, v in group[0]["tags"].items() if k != "distance"}
            routes.append(_route(f"w{min(p['id'] for p in group)}", name, tags, lines, "mtb",
                                 max(scales, default=None)))
    return routes


def simplify(line: list, tolerance_m: float) -> list:
    """Douglas-Peucker, without recursion."""
    if len(line) < 3:
        return [[round(a, 5), round(b, 5)] for a, b in line]
    scale = cos(radians(line[0][0]))
    xy = [(lon * M_PER_DEG * scale, lat * M_PER_DEG) for lat, lon in line]
    keep = {0, len(line) - 1}
    stack = [(0, len(line) - 1)]
    while stack:
        first, last = stack.pop()
        (ax, ay), (bx, by) = xy[first], xy[last]
        dx, dy = bx - ax, by - ay
        span = dx * dx + dy * dy
        worst, index = tolerance_m * tolerance_m, None
        for i in range(first + 1, last):
            px, py = xy[i]
            t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / span)) if span else 0.0
            gap = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2
            if gap > worst:
                worst, index = gap, i
        if index is not None:
            keep.add(index)
            stack += [(first, index), (index, last)]
    return [[round(line[i][0], 5), round(line[i][1], 5)] for i in sorted(keep)]


def present(routes: list[dict], lat: float, lon: float, tolerance_m: float) -> list[dict]:
    """Copies for the card: simplified, with the distance from a point, nearest first."""
    out = []
    for route in routes:
        lines = [simplify(line, tolerance_m) for line in route["lines"]]
        near = min((distance_km(lat, lon, *p) for line in route["lines"] for p in line), default=0)
        start = lines[0][0]
        out.append({**route, "lines": lines, "distance_km": round(near, 1), "lat": start[0], "lon": start[1]})
    return sorted(out, key=lambda r: (r["distance_km"], r["name"]))


def norwegian_places(body: dict) -> list[dict]:
    """Kartverket's place name register."""
    out = []
    for place in body.get("navn", []):
        point = place.get("representasjonspunkt") or {}
        if "nord" not in point:
            continue
        town = ", ".join(k["kommunenavn"] for k in place.get("kommuner", [])[:1])
        out.append({"name": place["skrivemåte"], "lat": point["nord"], "lon": point["øst"],
                    "place": ", ".join(filter(None, [place.get("navneobjekttype"), town]))})
    return out


def world_places(body: dict) -> list[dict]:
    """Photon (OpenStreetMap). Norway is left to Kartverket."""
    out = []
    for feature in body.get("features", []):
        tags = feature.get("properties") or {}
        if not tags.get("name") or tags.get("countrycode") == "NO":
            continue
        lon, lat = feature["geometry"]["coordinates"]
        parts = [tags.get("city"), tags.get("state"), tags.get("country")]
        out.append({"name": tags["name"], "lat": lat, "lon": lon,
                    "place": ", ".join(dict.fromkeys(p for p in parts if p and p != tags["name"]))})
    return out


def merge_places(norway: list[dict], world: list[dict], query: str, limit: int = 10) -> list[dict]:
    """Both sources get room, either fills what the other leaves, and exact names come first."""
    first = norway[: max(limit // 2, limit - len(world))]
    picked = first + world[: limit - len(first)]
    return sorted(picked, key=lambda p: p["name"].casefold() != query.strip().casefold())
