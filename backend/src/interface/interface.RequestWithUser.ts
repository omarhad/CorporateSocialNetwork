import { Request } from '@nestjs/common';
import { User } from '@prisma/client';

export interface InterfaceRequestWithUser extends Request {
  user: Pick<User, 'id' | 'isAdmin'>;
  id: string;
}
