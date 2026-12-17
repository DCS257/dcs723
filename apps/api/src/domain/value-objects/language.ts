import {
  isValidLanguage,
  type RegistrationLanguage,
} from "@dcs723/contracts/registration-validation";

import { InvalidLanguageError } from "../errors/registration-errors.js";

export class Language {
  readonly value: RegistrationLanguage;

  private constructor(value: RegistrationLanguage) {
    this.value = value;
  }

  static from(value: unknown): Language {
    if (!isValidLanguage(value)) {
      throw new InvalidLanguageError();
    }
    return new Language(value);
  }

  static isValid(value: unknown): value is RegistrationLanguage {
    return isValidLanguage(value);
  }

  toString(): string {
    return this.value;
  }
}
