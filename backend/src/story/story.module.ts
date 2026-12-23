import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { StoryController } from './story.controller';

@Module({ imports: [PrismaModule], controllers: [StoryController] })
export class StoryModule {}
