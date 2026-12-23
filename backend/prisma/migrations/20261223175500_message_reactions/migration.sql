CREATE TABLE "PostReaction" (
 "postId" TEXT NOT NULL, "userId" TEXT NOT NULL, "emoji" VARCHAR(64) NOT NULL,
 CONSTRAINT "PostReaction_pkey" PRIMARY KEY ("postId","userId","emoji"),
 CONSTRAINT "PostReaction_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "PostReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "PostReaction_userId_idx" ON "PostReaction"("userId");
CREATE TABLE "CommentReaction" (
 "commentId" TEXT NOT NULL, "userId" TEXT NOT NULL, "emoji" VARCHAR(64) NOT NULL,
 CONSTRAINT "CommentReaction_pkey" PRIMARY KEY ("commentId","userId","emoji"),
 CONSTRAINT "CommentReaction_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "CommentReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CommentReaction_userId_idx" ON "CommentReaction"("userId");