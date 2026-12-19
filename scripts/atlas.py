"""Build Hectara's 2025 INCRA index from the PDF tables and SIMET's municipal keys."""
import json
import re
import subprocess
import sys
from decimal import Decimal
from pathlib import Path

import openpyxl

pdf, xlsx = sys.argv[1:]
text = subprocess.check_output(["pdftotext", "-layout", pdf, "-"], text=True)
parts = re.split(r"(?m)^\s*MRT ([A-Z]{2}-\d+): *([^\n]+)", text)
markets = {}
for code, name, section in zip(parts[1::3], parts[2::3], parts[3::3]):
    row = re.search(r"(?mi)^\s*0\s+Geral\s+([\d.,]+)\s+([\d.,]+)", section)
    if not row or code in markets:
        raise ValueError(code)
    prices = [int(Decimal(value.replace(".", "").replace(",", ".")) * 100) for value in row.groups()]
    if min(prices) <= 0:
        raise ValueError(code)
    markets[code] = [name.strip(), *prices]

# SIMET maps municipalities to markets. Take prices only from the published Atlas.
book = openpyxl.load_workbook(xlsx, read_only=True, data_only=True)
locations = book["dlocalizacao"].values
assert next(locations)[:5] == ("cd_mun", "nm_mun", "uf", "cd_mrt_2022", "cd_mrt_atual")
cities = {}
for key, name, uf, _, market, *_ in locations:
    code = f"{uf}-{market}"
    if code not in markets or str(key) in cities or not re.fullmatch(r"\d{7}", str(key)):
        raise ValueError((key, name, code))
    cities[str(key)] = [name, code]
assignments = {str(r[1]): r[3] for r in book["Tabela Fato"].values if r[0] == 2024 and r[2] == "0.00"}
assert len(cities) == len(assignments) == 5571
assert all(str(assignments[k]) == code.split("-")[1] for k, (_, code) in cities.items())
assert len(markets) == 248 and set(markets) == {v[1] for v in cities.values()}
assert len({v[1][:2] for v in cities.values()}) == 27
target = Path(__file__).resolve().parents[1] / "src/features/boundaries/atlas-2025.json"
target.write_text(json.dumps(dict(markets=markets, cities=cities), ensure_ascii=False, sort_keys=True, separators=(",", ":"))+"\n")
