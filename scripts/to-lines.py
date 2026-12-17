"""Stream boundary lines to tippecanoe, omitting personal and title data."""
import sys
import json
import io
import zipfile
import shapely
import shapely.geometry

kind, path = sys.argv[1:3]
if kind == "car":
    import pyarrow.parquet as pq
    import pyarrow.compute as pc
    total = 0
    for i, batch in enumerate(pq.ParquetFile(path).iter_batches(
            batch_size=20000, columns=["des_condic", "geometry"])):
        status = pc.utf8_lower(batch.column(0))
        keep = pc.invert(pc.starts_with(pc.fill_null(status, ""), "cancelado"))
        geometries = shapely.from_wkb(batch.column(1).filter(keep).to_numpy(zero_copy_only=False))
        boundaries = shapely.boundary(geometries)
        valid = ~(shapely.is_empty(boundaries) | shapely.is_missing(boundaries))
        lines = shapely.to_geojson(boundaries[valid])
        sys.stdout.write("\n".join(lines) + "\n")
        total += len(lines)
        if i % 20 == 0:
            print(total, file=sys.stderr, flush=True)
    print("CAR lines", total, file=sys.stderr)
elif kind == "saopaulo":
    from pathlib import Path
    seen = set()
    import os
    partial = os.getenv("HECTARA_PARTIAL_SNAPSHOT") == "1"
    total = duplicates = missing_geometry = 0
    pages = sorted(Path(path).glob("*.json"))
    for i, page in enumerate(pages):
        data = json.loads(page.read_bytes())
        offset = i * 30000
        count = data["numberMatched"]
        if int(page.stem) != offset or len(data["features"]) != min(30000, count - offset) or data["numberReturned"] != len(data["features"]):
            raise ValueError(f"Missing or incomplete page at {offset}")
        if total and count != total and not partial:
            raise ValueError("GeoSampa count changed")
        total = max(total, count)
        for row in data["features"]:
            if row["id"] in seen:
                if not partial:
                    raise ValueError("Duplicate feature ID, refresh snapshot")
                duplicates += 1
                continue
            seen.add(row["id"])
            if not row["geometry"]:
                missing_geometry += 1
                continue
            print(json.dumps({"type":"Feature", "geometry":row["geometry"],
                  "properties":{"lot":row["properties"]["cd_lote"]}},separators=(",",":")))
    if not pages or len(pages) != (total + 29999) // 30000:
        raise ValueError("Incomplete GeoSampa export")
    if len(seen) != total and not partial:
        raise ValueError(f"Expected {total}, read {len(seen)}")
    print("GeoSampa unique", len(seen), "largest reported total", total, "duplicates", duplicates, "without geometry", missing_geometry, file=sys.stderr)
elif kind in ("states", "municipalities"):
    import shapefile
    prefix = "UF" if kind == "states" else "MUN"
    count = 0
    with zipfile.ZipFile(path) as archive:
        files = {ext: io.BytesIO(archive.read(next(n for n in archive.namelist() if n.endswith("." + ext))))
                 for ext in ["shp", "shx", "dbf"]}
        for row in shapefile.Reader(**files).iterShapeRecords():
            # IBGE SIRGAS 2000 geographic coordinates, for display at regional scales.
            shape = shapely.geometry.shape(row.shape.__geo_interface__)
            geometry = shapely.simplify(shape.boundary, 0.00028)
            print(json.dumps({"type":"Feature", "geometry":shapely.geometry.mapping(geometry),
                "properties":{"name":row.record["NM_"+prefix], "code":row.record["CD_"+prefix]}}))
            count += 1
    print(kind, count, file=sys.stderr)
else:
    raise ValueError(kind)
