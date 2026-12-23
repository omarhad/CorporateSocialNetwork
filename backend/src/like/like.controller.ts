import { Controller, Post, Put, Param, Req, Body, UseGuards, UsePipes, ValidationPipe, BadRequestException } from '@nestjs/common';
import { LikeService } from './like.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { InterfaceRequestWithUser } from '../interface/interface.RequestWithUser';

import { IsBoolean, IsString, MaxLength } from 'class-validator';
class SetLikeDto { @IsBoolean() active:boolean; }
class MessageReactionDto {
  @IsString() @MaxLength(32) emoji:string;
  @IsBoolean() active:boolean;
}
@Controller('like')
export class LikeController {
  constructor(private readonly likeService: LikeService) {}

  @UseGuards(JwtAuthGuard)
  @UsePipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}))
  @Put('reaction/:type/:id')
  reaction(@Param('type') type:string,@Param('id') id:string,@Body() dto:MessageReactionDto,@Req() req:InterfaceRequestWithUser){
    return this.likeService.setMessageReaction(req.user.id,type,id,dto.emoji,dto.active);
  }
  @UseGuards(JwtAuthGuard)
  @UsePipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}))
  @Put(':type/:id')
  setLike(@Param('type') type:string,@Param('id') id:string,@Body() dto:SetLikeDto,@Req() req:InterfaceRequestWithUser){
    if(type==='post')return this.likeService.toggleLikeOnPost(req.user.id,id,dto.active);
    if(type==='comment')return this.likeService.toggleLikeOnComment(req.user.id,id,dto.active);
    throw new BadRequestException('Unknown reaction type');
  }
  // Ajouter ou retirer un like d'un post ou d'un commentaire
  @UseGuards(JwtAuthGuard)
  @Post('/:type/:id')
  async toggleLike(
    @Param('type') type: 'post' | 'comment',
    @Param('id') id: string,
    @Req() req: InterfaceRequestWithUser,
  ) {
    const currentUser = req.user;

    if (type === 'post') {
      return this.likeService.toggleLikeOnPost(currentUser.id, id);
    } else if (type === 'comment') {
      return this.likeService.toggleLikeOnComment(currentUser.id, id);
    }
    throw new BadRequestException("Unknown reaction type");
  }
}
