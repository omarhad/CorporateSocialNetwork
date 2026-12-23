import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      algorithms: ['HS256'],
      secretOrKey: process.env.JWT_SECRET, // Utilisez une variable d'environnement pour stocker la clé secrète
    });
  }

  async validate(payload: { userId?: unknown; sessionVersion?: unknown; exp?: number }) {
    if (typeof payload?.userId !== 'string' || !payload.userId)
      throw new UnauthorizedException();
    const user = await this.prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, isAdmin: true, isActive:true, sessionVersion:true },
    });

    if (!user?.isActive || user.sessionVersion !== (payload.sessionVersion ?? 0)) {
      throw new UnauthorizedException();
    }

    return {...user,expiresAt:payload.exp ? payload.exp*1000 : undefined};
  }
}
