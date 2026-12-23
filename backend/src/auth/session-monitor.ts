import { Injectable } from '@nestjs/common';
import { merge, Subject, timer, of } from 'rxjs';
import { catchError, exhaustMap, filter, map } from 'rxjs/operators';
import { PrismaService } from '../../prisma/prisma.service';
@Injectable()
export class SessionMonitor {
  private readonly revoked = new Subject<string>();
  constructor(private readonly db: PrismaService) {}
  revoke(id: string) { this.revoked.next(id); }
  blocked(id: string, version: number, expiresAt?: number) {
    const direct=this.revoked.pipe(filter(value=>value===id));
    const recheck=timer(0,15_000).pipe(
      exhaustMap(()=>this.db.user.findUnique({where:{id},select:{isActive:true,sessionVersion:true}})),
      filter(user=>!user?.isActive||user.sessionVersion!==version),map(()=>id),catchError(()=>of(id)),
    );
    return expiresAt?merge(direct,recheck,timer(Math.max(0,expiresAt-Date.now())).pipe(map(()=>id))):merge(direct,recheck);
  }
}
