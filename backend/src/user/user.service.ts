import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { profileSelect } from './user.select';

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  async getUserById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: profileSelect,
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
            : undefined,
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
      return await this.prisma.user.delete({
        where: { id },
        select: profileSelect,
      });
    } catch (error) {
      throw new BadRequestException('Failed to delete user.');
    }
  }

  async getAllUsers() {
    try {
      return await this.prisma.user.findMany({ select: profileSelect });
    } catch (error) {
      throw new BadRequestException('Failed to fetch users.');
    }
  }
}
