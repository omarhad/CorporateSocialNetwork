import { Controller, Get, Patch, Delete, Body, Param, Query, Req, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { InterfaceRequestWithUser } from '../interface/interface.RequestWithUser';
import { AdminGuard } from './admin.guard';
import { AdminService } from './admin.service';
import { AdminPageDto, AdminContentPageDto, AdminUserPatchDto } from './admin.dto';
@Controller('admin')
@UseGuards(JwtAuthGuard,AdminGuard)
@UsePipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}))
export class AdminController {
  constructor(private readonly service:AdminService){}
  @Get('overview') overview(){return this.service.overview();}
  @Get('activity') activity(){return this.service.activity();}
  @Get('users') users(@Query() input:AdminPageDto){return this.service.users(input.search,input.page);}
  @Patch('users/:id') patch(@Param('id') id:string,@Body() input:AdminUserPatchDto,@Req() req:InterfaceRequestWithUser){return this.service.patchUser(req.user.id,id,input);}
  @Get('content') content(@Query() input:AdminContentPageDto){return this.service.content(input.kind,input.search,input.page);}
  @Get('content/:kind/:id') preview(@Param('kind') kind:string,@Param('id') id:string,@Query() input:AdminPageDto){return this.service.preview(kind,id,input.page);}
  @Delete('content/:kind/:id') deleteContent(@Param('kind') kind:string,@Param('id') id:string,@Req() req:InterfaceRequestWithUser){return this.service.deleteContent(req.user.id,kind,id);}
  @Get('audit') audit(@Query() input:AdminPageDto){return this.service.audit(input.page);}
}
