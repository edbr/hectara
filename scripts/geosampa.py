"""Resumable public GeoSampa WFS download. Keep only cadastral lot numbers and geometry."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import sys

folder = Path(sys.argv[1])
folder.mkdir(parents=True, exist_ok=True)
page_size = 30000
url = "https://wfs.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wfs?service=WFS&version=2.0.0&typeNames=geoportal:lote_cidadao&request=GetFeature&propertyName=ge_poligono,cd_lote&outputFormat=application/json&srsName=EPSG:4326&count=30000&startIndex="

def download(offset):
    path = folder / f"{offset:08}.json"
    if not path.exists():
        tmp = path.with_suffix(".partial")
        subprocess.run(["curl", "--compressed", "--silent", "--show-error", "--fail",
                        "--retry", "4", "--retry-all-errors", "--max-time", "180", url + str(offset), "-o", str(tmp)], check=True)
        data = json.loads(tmp.read_bytes())
        if data["numberReturned"] != min(page_size, data["numberMatched"] - offset):
            raise ValueError("Incomplete GeoSampa page")
        tmp.replace(path)
    else:
        data = json.loads(path.read_bytes())
    print(offset, len(data["features"]), flush=True)
    return data["numberMatched"]

total = download(0)
with ThreadPoolExecutor(max_workers=2) as pool:
    counts = list(pool.map(download, range(page_size, total, page_size)))
if any(n != total for n in counts):
    raise ValueError("GeoSampa changed during export. Use a fresh snapshot.")
