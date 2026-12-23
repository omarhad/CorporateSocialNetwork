import { PostService } from './post.service';
import { Test, TestingModule } from '@nestjs/testing';
import { PostController } from './post.controller';
import { SessionMonitor } from '../auth/session-monitor';
import { InterfaceRequestWithUser } from '../interface/interface.RequestWithUser';
import { NEVER } from 'rxjs';

describe('PostController', () => {
  let controller: PostController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [{ provide: PostService, useValue: {} },{provide:SessionMonitor,useValue:{blocked:()=>NEVER}}],
      controllers: [PostController],
    }).compile();

    controller = module.get<PostController>(PostController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
  it('shares one snapshot source between simultaneous viewers', async () => {
    const fetch = jest.fn().mockResolvedValue([]);
    const c = new PostController({getAllPosts:fetch} as unknown as PostService,{blocked:()=>NEVER} as unknown as SessionMonitor);
    const req={user:{id:"m",sessionVersion:0}} as unknown as InterfaceRequestWithUser;
    const first = jest.fn(), second = jest.fn();
    const a = c.live(req).subscribe(first);
    const b = c.live(req).subscribe(second);
    try {
      await Promise.resolve();
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(first).toHaveBeenCalledWith({data:[]});
      expect(second).toHaveBeenCalledWith({data:[]});
    } finally { a.unsubscribe(); b.unsubscribe(); }
  });
  it('sends an initial snapshot then only changed posts, with a fresh baseline for new viewers',async()=>{
    const row=(id:string,content:string)=>({id,content});
    const fetch=jest.fn().mockResolvedValueOnce([row('a','first'),row('b','keep')]).mockResolvedValue([row('a','changed'),row('c','new')]);
    const controller=new PostController({getAllPosts:fetch} as unknown as PostService,{blocked:()=>NEVER} as unknown as SessionMonitor);
    const req={user:{id:'m',sessionVersion:0}} as unknown as InterfaceRequestWithUser;
    const first=jest.fn(),second=jest.fn();
    const a=controller.live(req,'delta').subscribe(first);
    try{
      await Promise.resolve();
      expect(first).toHaveBeenNthCalledWith(1,{data:{type:'snapshot',version:1,posts:[row('a','first'),row('b','keep')]}});
      await new Promise(resolve=>setTimeout(resolve,1100));
      expect(first).toHaveBeenNthCalledWith(2,{data:{type:'delta',version:2,upserts:[row('a','changed'),row('c','new')],removed:['b']}});
      const b=controller.live(req,'delta').subscribe(second);
      try{expect(second).toHaveBeenCalledWith({data:{type:'snapshot',version:1,posts:[row('a','changed'),row('c','new')]}});}
      finally{b.unsubscribe();}
    }finally{a.unsubscribe();}
  });
});
