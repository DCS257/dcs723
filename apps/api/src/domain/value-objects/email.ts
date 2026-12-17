import { isValidEmail } from "@dcs723/contracts/registration-validation";

import { InvalidEmailError } from "../errors/registration-errors.js";

/** Correo literal sin normalizar (sin `trim` ni `toLowerCase`). */
export class Email {
  readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  static from(value: unknown): Email {
    if (!isValidEmail(value)) {
      throw new InvalidEmailError();
    }
    return new Email(value);
  }

  toString(): string {
    return this.value;
  }
}
