import { expect, test } from "vitest";
import { locales, messages } from "../src/i18n/locales";

test("all exported languages have the same landing page fields", () => {
  expect(locales).toEqual(["pt-br", "en", "es"]);
  for (const translation of Object.values(messages)) {
    expect(Object.keys(translation).sort()).toEqual(Object.keys(messages.en).sort());
  }
});
