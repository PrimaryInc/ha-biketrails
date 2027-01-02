# Biketrails

**Find bike trails near you in Home Assistant, and follow one on your phone.**

- Road, touring and mountain bike routes from OpenStreetMap, on a map with its own card
- Search by trail or place name, filter by type and length, save favourites
- Full screen map
- **Follow** mode: your live position, distance from the route, speed and distance ridden
- Sensors for the number of routes nearby and the nearest one
- English and Norwegian

## Install

1. In Home Assistant open **Settings → Marketplace** (HACS before 2026.11), choose **Custom repositories**,
   and add `https://github.com/PrimaryInc/ha-biketrails` with type **Integration**.
2. Download **Biketrails** and restart Home Assistant.
3. Add **Biketrails** under **Settings → Devices & services** and choose a location and radius.

## Card

```yaml
type: custom:biketrails-card
# entry_id: ...            optional, otherwise a picker appears when there are several
# location_entity: person.me   used when live GPS is not available
# height: 420
# show_list: true
# language: en             or no
# map: kartverket          or osm; default is Kartverket in Norway, OpenStreetMap elsewhere
```

## Follow mode

Select a route and press **Follow**. While you ride, the panel shows whether you are on the route, distance
ridden, time and speed, and says so if GPS goes quiet or is weak. The card uses the phone's own GPS, so:

- open Home Assistant over **https**,
- allow the Companion app (or browser) to use your location,
- keep the card on screen. It asks the phone to stay awake, and stops following when you leave the view.

If the app closes or reloads mid-ride, press **Resume** within 30 minutes to carry on with the same route,
time and distance.

If live GPS is not available, the card shows the location the Companion app reports for you, which updates
much less often. Off-route warnings vibrate where the phone allows it.

## Good to know

- Trails are only as complete as OpenStreetMap. Lengths are approximate and many trails have no difficulty rating.
- There are no live trail conditions.
- Place search sends what you type to Kartverket (Norway) and Photon by komoot (rest of the world).
- The public Overpass server is shared; a large search can take a while or fail when it is busy.

Route data © OpenStreetMap contributors (ODbL). Map tiles © Kartverket or OpenStreetMap contributors.
