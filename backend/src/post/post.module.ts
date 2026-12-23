import { Module } from '@nestjs/common';
import { PostController } from './post.controller';
import { PostService } from './post.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { UploadMiddleware } from '../../multer.config';

@Module({
  imports: [PrismaModule, UploadMiddleware],
  controllers: [PostController],
  providers: [PostService],
})
export class PostModule {}
