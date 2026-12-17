export const USER_TYPES = ["trader", "administrator"] as const;

export type UserType = (typeof USER_TYPES)[number];

export const isUserType = (value: unknown): value is UserType =>
  value === "trader" || value === "administrator";
