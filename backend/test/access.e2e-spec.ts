import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { join } from 'path';
import * as request from 'supertest';
import { PrismaService } from '../prisma/prisma.service';

describe('Access controls', () => {
  let app: INestApplication;
  let bearer: string;
  const account = {
    email: 'member@example.test',
    password: randomBytes(18).toString('hex'),
    firstName: 'Test',
    lastName: 'Member',
  };
  const member = { id: 'm', isAdmin: false, isActive:true, sessionVersion:0 };
  const db: any = {
    user: { findUnique: jest.fn(), findFirst: jest.fn().mockResolvedValue(null), create: jest.fn(), update: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    post: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn(),
      delete: jest.fn(),
    },
    signupInvite: {updateMany: jest.fn()},
    image: { deleteMany: jest.fn() },
    comment: { findUnique: jest.fn(), delete: jest.fn(), deleteMany: jest.fn() },
    $transaction: jest.fn((callback: (tx: any) => unknown) => callback(db)),
  };
  beforeAll(async () => {
    process.env.JWT_SECRET = randomBytes(32).toString('hex');
    const { AppModule } = await import('../src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(db)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    db.user.create.mockResolvedValue({id:"m",isAdmin:false,isActive:true});
    db.user.findUnique.mockResolvedValue(member);
    const response = await request(app.getHttpServer())
      .post('/auth/signup')
      .send(account)
      .expect(201);
    bearer = 'Bearer ' + response.body.token;
  });
  afterAll(async () => {
    await app?.close();
  });

  it('creates a regular member and excludes credentials from the signup projection', () => {
    const { data, select } = db.user.create.mock.calls[0][0];
    expect(data.isAdmin).toBe(false);
    expect(select).not.toHaveProperty('password');
    expect(select).not.toHaveProperty('avatarMedia');
    expect(select).toHaveProperty('avatarMimeType',true);
  });
  it('logs in with a real hash without returning it', async () => {
    db.user.findUnique.mockResolvedValueOnce({
      ...member,
      password: db.user.create.mock.calls[0][0].data.password,
    });
    const { body } = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: account.email, password: account.password })
      .expect(201);
    expect(body.user).toEqual({id:"m",isAdmin:false,isActive:true});
  });
  it('rejects role assignment on signup', async () => {
    await request(app.getHttpServer())
      .post('/auth/signup')
      .send({ ...account, isAdmin: true })
      .expect(400);
    expect(db.user.create).toHaveBeenCalledTimes(1);
  });
  it.each(['isAdmin', 'password', 'posts'])(
    'rejects profile field %s',
    async (key) => {
      await request(app.getHttpServer())
        .put('/user/profile?id=m')
        .set('Authorization', bearer)
        .send({ [key]: true })
        .expect(400);
      expect(db.user.update).not.toHaveBeenCalled();
    },
  );
  it.each(['/post', '/post/p', '/comments/p', '/comments/detail/c', '/user'])(
    'requires authentication at %s',
    async (path) => {
      await request(app.getHttpServer()).get(path).expect(401);
    },
  );
  it('selects only names, ids and avatar metadata for feed members', async () => {
    await request(app.getHttpServer())
      .get('/post')
      .set('Authorization', bearer)
      .expect(200);
    const { include } = db.post.findMany.mock.calls[0][0];
    for (const relation of [
      include.author,
      include.likes,
      include.comments.include.author,
      include.comments.include.likes,
    ]) {
      expect(relation.select).toEqual({
        id: true,
        firstName: true,
        lastName: true,
        avatarMimeType: true,
        avatarUpdatedAt: true,
      });
    }
  });
  it('allows the author to delete their post', async () => {
    db.post.findUnique.mockResolvedValueOnce({ authorId: 'm' });
    await request(app.getHttpServer())
      .delete('/post/p')
      .set('Authorization', bearer)
      .expect(200);
    expect(db.post.delete).toHaveBeenCalledWith({ where: { id: 'p' } });
    expect(db.image.deleteMany).toHaveBeenCalledWith({ where: { postId: 'p' } });
    expect(db.comment.deleteMany).toHaveBeenCalledWith({ where: { postId: 'p' } });
    expect(db.$transaction).toHaveBeenCalled();
  });
  it('denies deletion of another member’s comment', async () => {
    db.comment.findUnique.mockResolvedValueOnce({ authorId: 'other' });
    await request(app.getHttpServer())
      .delete('/comments/c')
      .set('Authorization', bearer)
      .expect(403);
    expect(db.comment.delete).not.toHaveBeenCalled();
  });

  it('limits directory and another member profile to names, IDs and avatar metadata', async () => {
    await request(app.getHttpServer()).get('/user').set('Authorization', bearer).expect(200);
    expect(db.user.findMany.mock.calls[0][0].select).toEqual({id:true,firstName:true,lastName:true,avatarMimeType:true,avatarUpdatedAt:true});
    await request(app.getHttpServer()).get('/user/profile?id=other').set('Authorization', bearer).expect(200);
    const calls = db.user.findUnique.mock.calls;
    expect(calls[calls.length-1][0].select).toEqual({id:true,firstName:true,lastName:true,avatarMimeType:true,avatarUpdatedAt:true});
    await request(app.getHttpServer()).get('/user/profile?id=m').set('Authorization', bearer).expect(200);
    expect(calls[calls.length-1][0].select).toHaveProperty('email', true);
  });
  it('rejects invalid post content and excessive page size', async () => {
    const http = request(app.getHttpServer());
    await http.post('/post').set('Authorization', bearer).send({content:12345}).expect(400);
    await http.post('/post').set('Authorization', bearer).send({content:'ok', authorId:'other'}).expect(400);
    await http.get('/post?limit=500').set('Authorization', bearer).expect(400);
  });
  it('rejects invalid or orphan comments', async () => {
    const http = request(app.getHttpServer());
    await http.post('/comments').set('Authorization', bearer).send({content:5,postId:'p'}).expect(400);
    db.post.findUnique.mockResolvedValueOnce(null);
    await http.post('/comments').set('Authorization', bearer).send({content:'ok',postId:'unknown'}).expect(404);
  });
  it('requires strong passwords on new accounts', async () => {
    await request(app.getHttpServer()).post('/auth/signup').send({...account,password:'x'}).expect(400);
  });

  it('requires an individual unused invitation for production signup', async () => {
    const oldEnv=process.env.NODE_ENV;
    try {
      process.env.NODE_ENV='production';
      const inviteToken=randomBytes(32).toString('base64url');
      db.signupInvite.updateMany.mockResolvedValueOnce({count:0}).mockResolvedValueOnce({count:1}).mockResolvedValueOnce({count:0});
      await request(app.getHttpServer()).post('/auth/signup').send({...account,email:'new@example.test'}).expect(403);
      await request(app.getHttpServer()).post('/auth/signup').send({...account,email:'other@example.test',inviteToken}).expect(403);
      await request(app.getHttpServer()).post('/auth/signup').send({...account,email:'New@example.test',inviteToken}).expect(201);
      await request(app.getHttpServer()).post('/auth/signup').send({...account,email:'new@example.test',inviteToken}).expect(403);
      expect(db.signupInvite.updateMany.mock.calls[1][0].where).toMatchObject({email:'new@example.test',usedAt:null});
      expect(db.signupInvite.updateMany.mock.calls[1][0].where.tokenHash).not.toBe(inviteToken);
    } finally {if(oldEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=oldEnv;}
  });
  it('rate limits repeated login attempts', async () => {
    for(let i=0;i<14;i++){
      db.user.findUnique.mockResolvedValueOnce(null);
      await request(app.getHttpServer()).post('/auth/login').send({email:account.email,password:'invalid'}).expect(401);
    }
    await request(app.getHttpServer()).post('/auth/login').send({email:account.email,password:'invalid'}).expect(429);
  }, 20000);

  it('requires authentication for avatar read, write and delete', async () => {
    const http=request(app.getHttpServer());
    await http.get('/user/avatar/m').expect(401);
    await http.put('/user/avatar').expect(401);
    await http.delete('/user/avatar').expect(401);
  });
  it('validates avatar before writing and only uses the connected account', async () => {
    const http=request(app.getHttpServer());
    await http.put('/user/avatar').set('Authorization', bearer).expect(400);
    await http.put('/user/avatar').set('Authorization', bearer)
      .attach('avatar',Buffer.from('not an image'),'fake.jpg').expect(400);
    await http.put('/user/avatar?id=other').set('Authorization', bearer)
      .attach('avatar',join(__dirname,'../../frontend/public/atelier-assets/atelier.jpg')).expect(400);
    await http.delete('/user/avatar?id=other').set('Authorization', bearer).expect(400);
    expect(db.user.update).not.toHaveBeenCalled();
    const meta={...member,avatarMimeType:'image/jpeg',avatarUpdatedAt:new Date()};
    db.user.update.mockResolvedValueOnce(meta);
    const response=await http.put('/user/avatar').set('Authorization', bearer)
      .attach('avatar',join(__dirname,'../../frontend/public/atelier-assets/atelier.jpg')).expect(200);
    expect(response.body.avatarMimeType).toBe('image/jpeg');
    expect(response.body).not.toHaveProperty('avatarMedia');
    const update=db.user.update.mock.calls[0][0];
    expect(update.where).toEqual({id:'m'});
    expect(Buffer.isBuffer(update.data.avatarMedia)).toBe(true);
    expect(update.select).not.toHaveProperty('avatarMedia');
    db.user.update.mockResolvedValueOnce({...member,avatarMimeType:null,avatarUpdatedAt:null});
    await http.delete('/user/avatar').set('Authorization',bearer).expect(200);
    expect(db.user.update.mock.calls[1][0].data).toEqual({avatarMedia:null,avatarMimeType:null,avatarUpdatedAt:null});
  });
  it('streams authenticated avatar bytes and returns 404 when absent', async () => {
    const http=request(app.getHttpServer());
    db.user.findUnique.mockResolvedValueOnce(member).mockResolvedValueOnce({avatarMedia:Buffer.from([1,2,3]),avatarMimeType:'image/jpeg'});
    const response=await http.get('/user/avatar/m').set('Authorization',bearer).expect(200);
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.headers['content-type']).toContain('image/jpeg');
    expect(response.body).toEqual(Buffer.from([1,2,3]));
    db.user.findUnique.mockResolvedValueOnce(member).mockResolvedValueOnce(null);
    await http.get('/user/avatar/m').set('Authorization',bearer).expect(404);
  });
});
