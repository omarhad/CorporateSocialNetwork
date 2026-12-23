-- Fail safely if historical accounts have duplicate case-insensitive addresses.
-- Do not merge or delete those accounts automatically.
CREATE UNIQUE INDEX "User_email_lower_key" ON "User" (lower("email"));
CREATE TABLE "SignupInvite" (
 "tokenHash" VARCHAR(64) NOT NULL,
 "email" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "expiresAt" TIMESTAMP(3) NOT NULL,
 "usedAt" TIMESTAMP(3),
 CONSTRAINT "SignupInvite_pkey" PRIMARY KEY ("tokenHash")
);
CREATE INDEX "SignupInvite_email_expiresAt_idx" ON "SignupInvite"("email","expiresAt");