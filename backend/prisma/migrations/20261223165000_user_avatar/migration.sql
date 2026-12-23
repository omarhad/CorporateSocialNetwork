ALTER TABLE "User" ADD COLUMN "avatarMedia" BYTEA,
ADD COLUMN "avatarMimeType" TEXT,
ADD COLUMN "avatarUpdatedAt" TIMESTAMP(3);
