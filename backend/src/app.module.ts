import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { UserModule } from './user/user.module';
import { PostModule } from './post/post.module';
import { CommentModule } from './comment/comment.module';
import { LikeModule } from './like/like.module';
import { StoryModule } from './story/story.module';
import { AdminModule } from './admin/admin.module';

@Module({
  imports: [AuthModule, UserModule, PostModule, CommentModule, LikeModule, StoryModule, AdminModule],
  controllers: [],
  providers: [],
})
export class AppModule {}
