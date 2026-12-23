import { UsePipes, ValidationPipe, HttpException, HttpStatus } from '@nestjs/common';
import { Controller, Post, Body, Get, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { SignupDto } from './dto/signup.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import type { Request } from 'express';
import { InterfaceRequestWithUser } from '../interface/interface.RequestWithUser';

@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}
  private readonly attempts = new Map<string, { count: number; expires: number }>();

  private rateLimit(ip: string, kind: string) {
    const now = Date.now();
    const key = kind + ":" + ip;
    let entry = this.attempts.get(key);
    if (!entry || entry.expires <= now) {
      for (const [id, value] of this.attempts) if (value.expires <= now) this.attempts.delete(id);
      if (this.attempts.size >= 10000) throw new HttpException("Too many requests", HttpStatus.TOO_MANY_REQUESTS);
      entry = { count: 0, expires: now + 60_000 };
      this.attempts.set(key, entry);
    }
    if (++entry.count > (kind === "login" ? 15 : 8)) throw new HttpException("Too many requests", HttpStatus.TOO_MANY_REQUESTS);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() req: InterfaceRequestWithUser) {
    return this.authService.me(req.user.id);
  }

  @Post('login')
  async login(@Body() loginData: LoginDto, @Req() req: Request) {
    this.rateLimit(req.ip || req.socket.remoteAddress || "unknown", "login");
    const result = await this.authService.login(loginData);
    return result;
  }

  @Post('signup')
  async signup(@Body() signupData: SignupDto, @Req() req: Request) {
    this.rateLimit(req.ip || req.socket.remoteAddress || "unknown", "signup");
    const result = await this.authService.signup(signupData);
    return result;
  }
}
