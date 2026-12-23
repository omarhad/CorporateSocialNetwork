import { UsePipes, ValidationPipe } from '@nestjs/common';
import { Controller, Post, Body, Get, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { SignupDto } from './dto/signup.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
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

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() req: InterfaceRequestWithUser) {
    return this.authService.me(req.user.id);
  }

  @Post('login')
  async login(@Body() loginData: LoginDto) {
    const result = await this.authService.login(loginData);
    return result;
  }

  @Post('signup')
  async signup(@Body() signupData: SignupDto) {
    const result = await this.authService.signup(signupData);
    return result;
  }
}
