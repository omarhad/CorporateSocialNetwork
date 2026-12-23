import { SessionMonitor } from './session-monitor';
import { PrismaService } from '../../prisma/prisma.service';
describe('SessionMonitor',()=>{
  it('signals a same-process suspension immediately for only the affected session',async()=>{
    const db={user:{findUnique:jest.fn().mockResolvedValue({isActive:true,sessionVersion:0})}};
    const monitor=new SessionMonitor(db as unknown as PrismaService);
    const revoked=jest.fn(),unaffected=jest.fn();
    const a=monitor.blocked('a',0).subscribe(revoked),b=monitor.blocked('b',0).subscribe(unaffected);
    try{monitor.revoke('a');expect(revoked).toHaveBeenCalledWith('a');expect(unaffected).not.toHaveBeenCalled();}
    finally{a.unsubscribe();b.unsubscribe();}
  });
});
