import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { InterfaceRequestWithUser } from '../interface/interface.RequestWithUser';
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const user=context.switchToHttp().getRequest<InterfaceRequestWithUser>().user;
    if(!user?.isAdmin||!user.isActive) throw new ForbiddenException('Accès administrateur requis.');
    return true;
  }
}
