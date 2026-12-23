import { LikeService } from './like.service';
import { Test, TestingModule } from '@nestjs/testing';
import { LikeController } from './like.controller';

describe('LikeController', () => {
  let controller: LikeController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [{ provide: LikeService, useValue: {} }],
      controllers: [LikeController],
    }).compile();

    controller = module.get<LikeController>(LikeController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
