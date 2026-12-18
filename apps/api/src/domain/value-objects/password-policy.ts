import { isValidPassword } from "@dcs723/contracts/registration-validation";

import {
  PasswordConfirmationMismatchError,
  PasswordPolicyViolationError,
} from "../errors/registration-errors.js";

export class PasswordPolicy {
  private constructor() {}

  static isValid(password: unknown): password is string {
    return isValidPassword(password);
  }

  static assertValid(password: unknown): asserts password is string {
    if (!PasswordPolicy.isValid(password)) {
      throw new PasswordPolicyViolationError();
    }
  }

  static assertConfirmationMatches(
    password: string,
    confirmation: unknown,
  ): asserts confirmation is string {
    if (typeof confirmation !== "string" || password !== confirmation) {
      throw new PasswordConfirmationMismatchError();
    }
  }
}
