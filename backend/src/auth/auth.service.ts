import { profileSelect } from '../user/user.select';
import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { LoginDto } from './dto/login.dto';
import { SignupDto } from './dto/signup.dto';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async me(id: string) {
    const user = await this.prisma.user.findUnique({where:{id},select:profileSelect});
    if(!user) throw new UnauthorizedException();
    return user;
  }

  async login(loginData: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: loginData.email },
      select: { ...profileSelect, password: true },
    });

    if (!user || !(await bcrypt.compare(loginData.password, user.password))) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const payload = { userId: user.id };
    const token = this.jwtService.sign(payload);

    const { password: _hash, ...profile } = user;
    return { user: profile, token };
  }

  async signup(signupData: SignupDto) {
    const {
      email,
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
        email,
        password: hashedPassword,
        firstName,
        lastName,
        ...(birthdate ? { birthdate: new Date(birthdate) } : {}),
        ...(position ? { position } : {}),
        ...(location ? { location } : {}),
        isAdmin: false,
      };

      const newUser = await this.prisma.user.create({
        data: userData,
        select: profileSelect,
      });

      const payload = { userId: newUser.id };
      const token = this.jwtService.sign(payload);

      return { user: newUser, token };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(`Email ${email} already exists.`);
      } else {
        throw new InternalServerErrorException('Something went wrong.');
      }
    }
  }

  private async hashPassword(password: string): Promise<string> {
    return await bcrypt.hash(password, 10);
  }
}
