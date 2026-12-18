"""Build the navigation outline from IBGE BR_UF_2024.zip using uv run --with shapely --with pyshp."""
import io
import json
import sys
import zipfile
import shapefile
import shapely
from shapely.geometry import shape

with zipfile.ZipFile(sys.argv[1]) as archive:
    files = {ext: io.BytesIO(archive.read("BR_UF_2024." + ext)) for ext in ("shp","shx","dbf")}
    states = [shape(s.__geo_interface__) for s in shapefile.Reader(**files).shapes()]

# Delta-encode coordinates at 1e-5 degrees to keep the client asset small.
rings = []
country = shapely.union_all(states)
for part in sorted(country.geoms, key=lambda g: -g.area):
    x = y = 0
    data = []
    for lng,lat in part.simplify(0.00035).exterior.coords:
        a,b = round(lng*100000),round(lat*100000)
        data.extend([a-x,b-y])
        x,y = a,b
    rings.append(data)
print(len(rings),country.bounds)
with open("src/config/brazil.json","w") as out:
    json.dump(rings,out,separators=(",",":"))
