import { profileSelect } from '../user/user.select';
import {
  ConflictException, BadRequestException, ForbiddenException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { LoginDto } from './dto/login.dto';
import { SignupDto } from './dto/signup.dto';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomBytes, createHash } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '@prisma/client';

const dummyHash = bcrypt.hashSync(randomBytes(32).toString("hex"), 10);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async me(id: string) {
    const user = await this.prisma.user.findUnique({where:{id},select:profileSelect});
    if(!user?.isActive) throw new UnauthorizedException();
    return user;
  }

  async login(loginData: LoginDto) {
    if(Buffer.byteLength(loginData.password,"utf8")>72)throw new UnauthorizedException('Invalid email or password.');
    const email=loginData.email.trim().toLowerCase();
    const select={...profileSelect,password:true,sessionVersion:true} as const;
    const user = await this.prisma.user.findUnique({where:{email},select}) ??
      await this.prisma.user.findFirst({where:{email:{equals:email,mode:'insensitive'}},select});
    const passwordMatches = await bcrypt.compare(loginData.password, user?.password ?? dummyHash);
    if (!user?.isActive || !passwordMatches) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const payload = { userId: user.id, sessionVersion:user.sessionVersion };
    const token = this.jwtService.sign(payload);

    const { password: _hash, sessionVersion:_version, ...profile } = user;
    return { user: profile, token };
  }

  async signup(signupData: SignupDto) {
    if (Buffer.byteLength(signupData.password, "utf8") > 72) throw new BadRequestException("Password exceeds bcrypt limit");
    const production=process.env.NODE_ENV==="production";
    const canonicalEmail=signupData.email.trim().toLowerCase();
    const invite=signupData.inviteToken;
    if(production&&(!invite||!/^[A-Za-z0-9_-]{43}$/.test(invite)))throw new ForbiddenException('Invitation required');
    const tokenHash=production?createHash('sha256').update(invite!).digest('hex'):null;
    const {
      password,
      firstName,
      lastName,
      birthdate,
      position,
      location,
    } = signupData;

    try {
      const hashedPassword = await this.hashPassword(password);

      const userData = {
        email:canonicalEmail,
        password: hashedPassword,
        firstName,
        lastName,
        ...(birthdate ? { birthdate: new Date(birthdate) } : {}),
        ...(position ? { position } : {}),
        ...(location ? { location } : {}),
        isAdmin: false,
      };

      const newUser = production?await this.prisma.$transaction(async tx=>{
        // An update with a single-use predicate is atomic, including concurrent redemption.
        const consumed=await tx.signupInvite.updateMany({where:{tokenHash:tokenHash!,email:canonicalEmail,usedAt:null,expiresAt:{gt:new Date()}},data:{usedAt:new Date()}});
        if(consumed.count!==1)throw new ForbiddenException('Invitation invalid or expired.');
        return tx.user.create({data:userData,select:profileSelect});
      }):await this.prisma.user.create({data:userData,select:profileSelect});
      const payload = { userId: newUser.id, sessionVersion:0 };
      const token = this.jwtService.sign(payload);

      return { user: newUser, token };
    } catch (error) {
      if(error instanceof ForbiddenException)throw error;
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Registration unavailable.');
      } else {
        throw new InternalServerErrorException('Something went wrong.');
      }
    }
  }

  private async hashPassword(password: string): Promise<string> {
    return await bcrypt.hash(password, 10);
  }
}
