export const memberSelect = {
  id: true,
  firstName: true,
  lastName: true,
  avatarMimeType: true,
  avatarUpdatedAt: true,
} as const;

export const profileSelect = {
  ...memberSelect,
  email: true,
  birthdate: true,
  position: true,
  location: true,
  isAdmin: true,
  isActive: true,
} as const;
