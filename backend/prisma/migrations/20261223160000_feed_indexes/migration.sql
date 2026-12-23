CREATE INDEX "Post_space_createdAt_id_idx" ON "Post"("space", "createdAt", "id");
CREATE INDEX "Comment_postId_createdAt_idx" ON "Comment"("postId", "createdAt");
