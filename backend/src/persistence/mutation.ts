import { Prisma } from '@prisma/client';
import { ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';

/** Serialize mutations of a single logical key across API workers. Read committed
 * is intentional: unrelated members of a busy conversation must not contend on
 * the same serializable predicate. A hash collision only adds safe contention. */
export async function lockMutation(tx:Prisma.TransactionClient,...key:string[]){
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(key)},0))::text`;
}
export function mapPrismaError(error:unknown):unknown{
  if(error instanceof Prisma.PrismaClientKnownRequestError){
    if(error.code==='P2025'||error.code==='P2003')return new NotFoundException('Ressource introuvable ou supprimée.');
    if(error.code==='P2002'||error.code==='P2034')return new ConflictException('Modification concurrente. Réessayez.');
    if(error.code==='P2024')return new ServiceUnavailableException('Service temporairement occupé.');
  }
  return error;
}
