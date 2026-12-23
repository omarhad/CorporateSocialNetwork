import { UsePipes, ValidationPipe, CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import {
  Controller,
  Get,
  UseGuards,
  Put,
  Delete,
  Body,
  Query, DefaultValuePipe, ParseIntPipe,
  ForbiddenException, BadRequestException,
  Req, Param, Header, StreamableFile, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UserService } from './user.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { validatePhotoUpload } from '../media/media-validation';
import { mediaAdmission, drainRejectedMultipart } from '../media/media-admission';
import { Request } from 'express';

import { InterfaceRequestWithUser } from '../interface/interface.RequestWithUser';

@Injectable()
class AvatarTargetGuard implements CanActivate {
  async canActivate(context:ExecutionContext){
    const req=context.switchToHttp().getRequest<Request>();
    if(Object.keys(req.query).length!==0){await drainRejectedMultipart(req);throw new BadRequestException('La photo ne peut être modifiée que pour le compte connecté.');}
    return true;
  }
}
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
  getUserProfile(@Query('id') id: string, @Req() req: InterfaceRequestWithUser) {
    return this.userService.getUserById(id, req.user);
  }

  @UseGuards(JwtAuthGuard)
  @Put('/profile')
  async updateProfile(
    @Query('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @Req() req: InterfaceRequestWithUser,
  ) {
    if (!id) throw new BadRequestException("User ID required.");
    const currentUser = req.user;
    if (currentUser.id === id) {
      return this.userService.updateUser(id, updateUserDto);
    } else {
      throw new ForbiddenException(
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
    if (!id) throw new BadRequestException("User ID required.");
    const currentUser = req.user;
    if (currentUser.id === id) {
      return this.userService.deleteUser(id);
    } else {
      throw new ForbiddenException(
        "Vous n'êtes pas autorisé à supprimer ce profil.",
      );
    }
  }

  @Get('avatar/:id')
  @UseGuards(JwtAuthGuard)
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async getAvatar(@Param('id') id: string) {
    const { media, mimeType } = await this.userService.getAvatar(id);
    return new StreamableFile(media, { type: mimeType, length: media.length });
  }

  @Put('avatar')
  @UseGuards(JwtAuthGuard,AvatarTargetGuard)
  @UseInterceptors(mediaAdmission(5*1024*1024), FileInterceptor('avatar', {
    storage: memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0, fieldSize: 0, fieldNameSize: 64, parts: 1 },
  }))
  async uploadAvatar(@Req() req: InterfaceRequestWithUser, @UploadedFile() file: Express.Multer.File, @Query() query: Record<string, unknown>) {
    if (Object.keys(query).length !== 0) throw new BadRequestException('La photo ne peut être modifiée que pour le compte connecté.');
    if (!file?.buffer || !Buffer.isBuffer(file.buffer) || file.buffer.length > 5 * 1024 * 1024) {
      throw new BadRequestException('Photo requise, 5 Mo maximum.');
    }
    const mimeType = await validatePhotoUpload(file.buffer);
    return this.userService.setAvatar(req.user.id, file.buffer, mimeType);
  }

  @Delete('avatar')
  @UseGuards(JwtAuthGuard)
  async deleteAvatar(@Req() req: InterfaceRequestWithUser, @Query() query: Record<string, unknown>) {
    if (Object.keys(query).length !== 0) throw new BadRequestException('La photo ne peut être supprimée que pour le compte connecté.');
    return this.userService.setAvatar(req.user.id, null, null);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  async getUsers(@Query("limit",new DefaultValuePipe(50),ParseIntPipe) limit=50,@Query("before") before?:string,@Query("search",new DefaultValuePipe("")) search="") {
    return this.userService.getAllUsers(limit,before,search);
  }
}
