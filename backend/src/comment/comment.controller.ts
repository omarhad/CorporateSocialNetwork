import { Comment as PrismaComment } from '@prisma/client';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Req, Query, DefaultValuePipe, ParseIntPipe,
  UseGuards, UsePipes, ValidationPipe,
} from '@nestjs/common';
import { CommentService } from './comment.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { InterfaceRequestWithUser } from '../interface/interface.RequestWithUser';

@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
@UseGuards(JwtAuthGuard)
@Controller('comments')
export class CommentController {
  constructor(private readonly commentService: CommentService) {}

  // Récupérer tous les commentaires
  @Get(':postId')
  async getAllComments(
    @Param('postId') postId: string,
    @Query('limit',new DefaultValuePipe(50),ParseIntPipe) limit=50,@Query('before') before?:string,
  ): Promise<PrismaComment[]> {
    return this.commentService.getAllComments(postId,limit,before);
  }

  // Récupérer un commentaire spécifique
  @Get('detail/:id')
  async getCommentById(@Param('id') id: string): Promise<PrismaComment | null> {
    return this.commentService.getCommentById(id);
  }

  // Créer un nouveau commentaire
  @Post()
  async createComment(
    @Req() req: InterfaceRequestWithUser,
    @Body() createCommentDto: CreateCommentDto,
  ): Promise<PrismaComment> {
    const userId = req.user.id;

    if (!createCommentDto.content) {
      throw new BadRequestException('Le commentaire doit avoir un contenu.');
    }

    return this.commentService.createComment(userId, createCommentDto);
  }

  // Mettre à jour un commentaire existant
  @Put(':id')
  async updateComment(
    @Param('id') id: string,
    @Body() updateCommentDto: UpdateCommentDto,
    @Req() req: InterfaceRequestWithUser,
  ) {
    return this.commentService.updateComment(id, updateCommentDto, req.user);
  }

  // Supprimer un commentaire existant
  @Delete(':id')
  async deleteComment(
    @Param('id') id: string,
    @Req() req: InterfaceRequestWithUser,
  ) {
    return this.commentService.deleteComment(id, req.user);
  }
}
