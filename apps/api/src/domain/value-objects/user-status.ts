export const USER_STATUSES = ["pending", "active"] as const;

export type UserStatus = (typeof USER_STATUSES)[number];

export const isUserStatus = (value: unknown): value is UserStatus =>
  value === "pending" || value === "active";
