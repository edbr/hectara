import { expect, test } from "vitest";
import { formatDistance } from "../src/features/measurement/units";
import { country } from "../src/config/countries";

test("Brazil defaults and automatic threshold use unrounded meters", () => {
  expect(country.center).toEqual([-53, -14]);
  expect(country.distanceUnits).toEqual(["m", "km"]);
  expect(formatDistance(999.99, "en", country.defaultUnit)).toBe("999.99 m");
  expect(formatDistance(1000, "en")).toBe("1 km");
});

test("overrides convert before formatting in each language", () => {
  expect(formatDistance(12.34, "pt-BR", "km")).toBe("0,01234 km");
  expect(formatDistance(1234.5, "en", "m")).toBe("1,234.5 m");
  expect(formatDistance(1234.5, "es")).toBe("1,2345 km");
  expect(() => formatDistance(NaN, "en")).toThrow(RangeError);
});
