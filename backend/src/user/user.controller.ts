import { UsePipes, ValidationPipe } from '@nestjs/common';
import {
  Controller,
  Get,
  UseGuards,
  Put,
  Delete,
  Body,
  Query,
  UnauthorizedException,
  Req,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UserService } from './user.service';
import { UpdateUserDto } from './dto/update-user.dto';

import { InterfaceRequestWithUser } from '../interface/interface.RequestWithUser';

@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('/profile')
  @UseGuards(JwtAuthGuard)
  getUserProfile(@Query('id') id: string) {
    return this.userService.getUserById(id);
  }

  @UseGuards(JwtAuthGuard)
  @Put('/profile')
  async updateProfile(
    @Query('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @Req() req: InterfaceRequestWithUser,
  ) {
    const currentUser = req.user;
    if (currentUser.id === id || currentUser.isAdmin) {
      return this.userService.updateUser(id, updateUserDto);
    } else {
      throw new UnauthorizedException(
        "Vous n'êtes pas autorisé à modifier ce profil.",
      );
    }
  }

  @UseGuards(JwtAuthGuard)
  @Delete('profile')
  async deleteProfile(
    @Query('id') id: string,
    @Req() req: InterfaceRequestWithUser,
  ) {
    const currentUser = req.user;
    if (currentUser.id === id || currentUser.isAdmin) {
      return this.userService.deleteUser(id);
    } else {
      throw new UnauthorizedException(
        "Vous n'êtes pas autorisé à supprimer ce profil.",
      );
    }
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  async getUsers() {
    return this.userService.getAllUsers();
  }
}
