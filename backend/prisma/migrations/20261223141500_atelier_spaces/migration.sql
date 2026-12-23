CREATE TYPE "PostSpace" AS ENUM ('REVUE', 'LINES');
ALTER TABLE "Post" ADD COLUMN "space" "PostSpace" NOT NULL DEFAULT 'REVUE';

CREATE TABLE "Story" (
  "id" TEXT NOT NULL, "title" TEXT NOT NULL, "caption" TEXT NOT NULL,
  "mimeType" TEXT, "media" BYTEA, "demoIndex" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "authorId" TEXT NOT NULL,
  CONSTRAINT "Story_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Story_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE "StoryComment" (
  "id" TEXT NOT NULL, "content" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "storyId" TEXT NOT NULL, "authorId" TEXT NOT NULL,
  CONSTRAINT "StoryComment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StoryComment_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StoryComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "StoryComment_storyId_createdAt_idx" ON "StoryComment"("storyId", "createdAt");
CREATE TABLE "StoryLike" (
  "storyId" TEXT NOT NULL, "userId" TEXT NOT NULL,
  CONSTRAINT "StoryLike_pkey" PRIMARY KEY ("storyId", "userId"),
  CONSTRAINT "StoryLike_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StoryLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
