import {
  Injectable,
  NotFoundException,
  BadRequestException, ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { UpdateUserDto } from './dto/update-user.dto';
import { memberSelect, profileSelect } from './user.select';

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  async getUserById(id: string, requester: { id: string; isAdmin: boolean }) {
    if (!id) throw new BadRequestException("User ID required.");
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: requester.id === id || requester.isAdmin ? profileSelect : memberSelect,
    });
    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found.`);
    }
    return user;
  }

  async updateUser(id: string, updateUserDto: UpdateUserDto) {
    try {
      return await this.prisma.user.update({
        where: { id },
        select: profileSelect,
        data: {
          firstName: updateUserDto.firstName,
          lastName: updateUserDto.lastName,
          birthdate: updateUserDto.birthdate
            ? new Date(updateUserDto.birthdate)
            : updateUserDto.birthdate === null ? null : undefined,
          position: updateUserDto.position,
          location: updateUserDto.location,
        },
      });
    } catch (error) {
      throw new BadRequestException('Failed to update user information.');
    }
  }

  async deleteUser(id: string) {
    try {
      return await this.prisma.$transaction(async tx => {
        const account=await tx.user.findUnique({where:{id},select:{isAdmin:true}});
        if(!account)throw new NotFoundException();
        if(account.isAdmin)throw new ForbiddenException("Un administrateur doit être rétrogradé avant de supprimer son compte.");
        await tx.storyLike.deleteMany({ where: { userId: id } });
        await tx.storyComment.deleteMany({ where: { authorId: id } });
        await tx.story.deleteMany({ where: { authorId: id } });
        await tx.comment.deleteMany({ where: { OR: [{ authorId: id }, { post: { authorId: id } }] } });
        await tx.image.deleteMany({ where: { post: { authorId: id } } });
        await tx.post.deleteMany({ where: { authorId: id } });
        return tx.user.delete({ where: { id }, select: profileSelect });
      },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
    } catch (error) {
      if(error instanceof ForbiddenException||error instanceof NotFoundException)throw error;
      throw new BadRequestException('Failed to delete user.');
    }
  }

  async getAvatar(id: string) {
    if (typeof id !== 'string' || !id || id.length > 128) throw new BadRequestException('Identifiant invalide.');
    const row = await this.prisma.user.findUnique({
      where: { id },
      select: { avatarMedia: true, avatarMimeType: true },
    });
    if (!row?.avatarMedia || !row.avatarMimeType) throw new NotFoundException('Photo de profil indisponible.');
    return { media: row.avatarMedia, mimeType: row.avatarMimeType };
  }

  async setAvatar(id: string, media: Buffer | null, mimeType: string | null) {
    try {
      return await this.prisma.user.update({
        where: { id },
        data: { avatarMedia: media, avatarMimeType: mimeType, avatarUpdatedAt: media ? new Date() : null },
        select: profileSelect,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('Utilisateur introuvable.');
      }
      throw error;
    }
  }

  async getAllUsers(limit=50,before?:string,search=''){
    if(!Number.isInteger(limit)||limit<1||limit>50||typeof search!=='string'||search.length>80||(before!==undefined&&(typeof before!=='string'||!before||before.length>128)))throw new BadRequestException('Pagination invalide.');
    const words=search.trim().split(/\s+/).filter(Boolean).slice(0,8);
    const where:Prisma.UserWhereInput=words.length?{AND:words.map(word=>({OR:[{firstName:{contains:word,mode:'insensitive'}},{lastName:{contains:word,mode:'insensitive'}}]}))}:{};
    if(before&&!await this.prisma.user.findFirst({where:{...where,id:before},select:{id:true}}))throw new NotFoundException('Curseur introuvable.');
    return this.prisma.user.findMany({where,select:memberSelect,orderBy:[{lastName:'asc'},{id:'asc'}],take:limit,...(before?{cursor:{id:before},skip:1}:{})});
  }
}
