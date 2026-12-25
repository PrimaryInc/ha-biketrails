"""Serve the repo and fake the card's websocket commands with live data (no Home Assistant)."""
import functools, http.server, importlib.util, json, pathlib, subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("trails", ROOT / "custom_components/biketrails/trails.py")
trails = importlib.util.module_from_spec(spec)
spec.loader.exec_module(trails)
HOME, RADIUS = (59.9139, 10.7522), 8  # central Oslo
FAVORITES, CACHE = {}, {}


def curl(*args):
    return json.loads(subprocess.run(["curl", "-sf", "-m", "100", "-A", "ha-biketrails-dev/0.1", *args],
                                     capture_output=True, check=True).stdout)


def routes(query, tolerance=25):
    if query not in CACHE:
        CACHE[query] = trails.build_routes(
            curl("--data-urlencode", f"data={query}", "https://overpass-api.de/api/interpreter")["elements"])
    return trails.present(CACHE[query], *HOME, tolerance)


def answer(msg):
    kind = msg["type"].split("/")[1]
    if kind == "entries":
        return [{"entry_id": "dev", "title": "dev"}]
    if kind == "data":
        return {"title": "Bike trails (local)", "location_entity": "zone.home", "center": list(HOME),
                "routes": routes(trails.around_query(*HOME, RADIUS))}
    if kind == "area":
        return {"center": list(HOME), "routes": routes(trails.box_query(trails.clamp_box(msg)))}
    if kind == "route":
        found = routes(trails.route_query(msg["route_id"], msg["name"], msg["lat"], msg["lon"]), 3)
        return {**found[0], "id": msg["route_id"]}
    if kind == "places":
        norway = curl("-G", "https://ws.geonorge.no/stedsnavn/v1/navn", "-d", "fuzzy=false", "-d", "treffPerSide=10",
                      "-d", "utkoordsys=4258", "--data-urlencode", f"sok={msg['query']}*")
        world = curl("-G", "https://photon.komoot.io/api", "-d", "limit=10", "-d", "lang=en",
                     "--data-urlencode", f"q={msg['query']}")
        return trails.merge_places(trails.norwegian_places(norway), trails.world_places(world), msg["query"])
    if msg["type"].endswith("/set"):
        if msg["favorite"]:
            FAVORITES[msg["route_id"]] = {"id": msg["route_id"], **{k: msg[k] for k in ("name", "lat", "lon")}}
        else:
            FAVORITES.pop(msg["route_id"], None)
    return list(FAVORITES.values())


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_POST(self):
        msg = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        try:
            status, body = 200, answer(msg)
        except Exception as err:  # shown in the card
            status, body = 502, {"error": str(err)}
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())


http.server.ThreadingHTTPServer(("127.0.0.1", 8766), functools.partial(Handler, directory=str(ROOT))).serve_forever()
