export const memberSelect = { id: true, firstName: true, lastName: true } as const;

export const profileSelect = {
  ...memberSelect,
  email: true,
  birthdate: true,
  position: true,
  location: true,
  isAdmin: true,
} as const;
