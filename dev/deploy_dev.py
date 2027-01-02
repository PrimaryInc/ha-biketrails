"""Copy the integration to Home Assistant as a separate "biketrails_dev" integration.

The dev copy has its own domain, card (custom:biketrails-card-dev), websocket commands, storage
and entities, so it runs beside the released one without touching it.

    python3 dev/deploy_dev.py [/Volumes/config]

Python changes need a Home Assistant restart. Card-only changes only need a browser refresh.
"""
import json, pathlib, sys

SRC = pathlib.Path(__file__).resolve().parent.parent / "custom_components/biketrails"
CONFIG = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/Volumes/config")
DST = CONFIG / "custom_components/biketrails_dev"

# (file name pattern, old, new). Every "old" must be found, so a rename cannot be silently missed.
RENAMES = [
    ("const.py", 'DOMAIN = "biketrails"', 'DOMAIN = "biketrails_dev"'),
    ("__init__.py", '"biketrails/', '"biketrails_dev/'),
    ("__init__.py", "/biketrails-card.js", "/biketrails-card-dev.js"),
    ("__init__.py", '"frontend" / "biketrails-card.js"', '"frontend" / "biketrails-card-dev.js"'),
    # Storage keys first, or this would also rename the new tag.
    ("biketrails-card.js", '"biketrails-card-', '"biketrails-dev-card-'),
    ("biketrails-card.js", 'const TAG = "biketrails-card"', 'const TAG = "biketrails-card-dev"'),
    ("biketrails-card.js", '"biketrails/', '"biketrails_dev/'),
    ("biketrails-card.js", 'name: "Biketrails"', 'name: "Biketrails (DEV)"'),
    ("config_flow.py", 'f"Bike trails near {place}"', 'f"DEV bike trails near {place}"'),
]

if not (CONFIG / "custom_components").is_dir():
    sys.exit(f"SHARE NOT MOUNTED: {CONFIG}")
# Mount names move around. Only deploy to the Home Assistant that already runs Biketrails.
if not (CONFIG / "custom_components/biketrails").is_dir():
    sys.exit(f"{CONFIG} has no Biketrails installed, so it is probably another Home Assistant")

files = {}
for f in SRC.rglob("*"):
    if f.is_file() and "__pycache__" not in f.parts and not f.name.startswith("."):
        files[f.relative_to(SRC)] = f.read_bytes()

for name, old, new in RENAMES:
    path = next(p for p in files if p.name == name)
    if old.encode() not in files[path]:
        sys.exit(f"Rename not found in {name}: {old}")
    files[path] = files[path].replace(old.encode(), new.encode())

manifest = json.loads(files[pathlib.Path("manifest.json")])
manifest.update(domain="biketrails_dev", name="Biketrails (DEV)", version=manifest["version"] + "-dev")
files[pathlib.Path("manifest.json")] = (json.dumps(manifest, indent=2) + "\n").encode()

card = next(data for path, data in files.items() if path.name == "biketrails-card.js")
if b'const TAG = "biketrails-card-dev";' not in card:
    sys.exit("The dev card has the wrong tag")

for relative, data in files.items():
    if relative.name == "biketrails-card.js":
        relative = relative.with_name("biketrails-card-dev.js")
    target = DST / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)  # plain writes: rsync fails on the SMB share
    if target.read_bytes() != data:
        sys.exit(f"Copy did not verify: {relative}")
print(f"Deployed {len(files)} files to {DST} ({manifest['version']})")
