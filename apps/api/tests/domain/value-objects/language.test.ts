import { describe, expect, it } from "vitest";

import { InvalidLanguageError } from "../../../src/domain/errors/registration-errors.js";
import { Language } from "../../../src/domain/value-objects/language.js";

describe("Language", () => {
  it("acepta es y en", () => {
    expect(Language.from("es").value).toBe("es");
    expect(Language.from("en").value).toBe("en");
  });

  it.each([undefined, null, "", "fr", "ES", "es-ES", 1])(
    "rechaza %p con InvalidLanguageError",
    (value) => {
      expect(() => Language.from(value)).toThrow(InvalidLanguageError);
    },
  );
});
