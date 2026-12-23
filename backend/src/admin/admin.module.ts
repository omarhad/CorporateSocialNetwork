import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { PostModule } from '../post/post.module';
import { AdminController } from './admin.controller';
import { AdminGuard } from './admin.guard';
import { AdminService } from './admin.service';
@Module({imports:[PrismaModule,AuthModule,PostModule],controllers:[AdminController],providers:[AdminGuard,AdminService]})
export class AdminModule {}
