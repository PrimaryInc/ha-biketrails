"""Constants."""

from datetime import timedelta

DOMAIN = "biketrails"
OVERPASS_URL = "https://overpass-api.de/api/interpreter"  # OpenStreetMap data
PLACES_URL = "https://ws.geonorge.no/stedsnavn/v1/navn"  # Kartverket, Norwegian place names
WORLD_PLACES_URL = "https://photon.komoot.io/api"  # OpenStreetMap places
USER_AGENT = "ha-biketrails (https://github.com/PrimaryInc/ha-biketrails)"

CONF_LOCATION = "location_entity"
CONF_RADIUS = "radius_km"

DEFAULT_RADIUS = 10
MAX_RADIUS = 25
DEFAULT_LOCATION = "zone.home"
SCAN_INTERVAL = timedelta(hours=24)  # trails rarely change
CACHE_SECONDS = 12 * 3600
MAX_FAVORITES = 12
MOVE_THRESHOLD_KM = 3.0  # refetch when the followed entity has moved this far
