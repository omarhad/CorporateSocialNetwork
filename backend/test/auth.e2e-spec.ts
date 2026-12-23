import { randomUUID } from 'crypto';
import { join } from 'path';
import { readFileSync } from 'fs';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { SignupDto } from '../src/auth/dto/signup.dto';
import { LoginDto } from '../src/auth/dto/login.dto';
import { PrismaService } from '../prisma/prisma.service';

describe('AuthModule (e2e)', () => {
  const email = randomUUID() + '@example.test';
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    if (
      !process.env.TEST_DATABASE_URL ||
      process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL
    ) {
      throw new Error(
        'Use an isolated TEST_DATABASE_URL matching DATABASE_URL',
      );
    }
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    prisma = moduleFixture.get(PrismaService);
    await app.init();
  });

  afterEach(async () => {
    await prisma?.user.deleteMany({ where: { email } });
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('/auth/signup (POST)', () => {
    it('should create a new user and return a token', async () => {
      const signupDto: SignupDto = {
        email,
        password: 'Qa-test-password-2026',
        firstName: 'John',
        lastName: 'Doe',
      };

      const response = await request(app.getHttpServer())
        .post('/auth/signup')
        .send(signupDto)
        .expect(201);

      expect(response.body).toHaveProperty('user');
      expect(response.body.user.email).toEqual(signupDto.email);
      expect(response.body.user.firstName).toEqual(signupDto.firstName);
      expect(response.body.user.lastName).toEqual(signupDto.lastName);
      expect(response.body).toHaveProperty('token');
    });
  });

  it('keeps the feed private and enforces ownership across two accounts', async () => {
    const http = request(app.getHttpServer());
    const signup = async (address: string) => {
      const response = await http
        .post('/auth/signup')
        .send({
          email: address,
          password: randomUUID(),
          firstName: 'Test',
          lastName: 'Member',
        })
        .expect(201);
      expect(response.body.user).not.toHaveProperty('password');
      return 'Bearer ' + response.body.token;
    };
    const other = randomUUID() + '@example.test';
    const author = await signup(email);
    const reader = await signup(other);
    const post = await http
      .post('/post')
      .set('Authorization', author)
      .field('content', 'Test').attach('images',join(__dirname,'../../frontend/public/atelier-assets/atelier.jpg'))
      .expect(201);
    const path = '/post/' + post.body.id;
    await http.delete(path).set('Authorization', reader).expect(403);
    const comment = await http
      .post('/comments')
      .set('Authorization', reader)
      .send({ postId: post.body.id, content: 'Reply' })
      .expect(201);
    await http
      .post('/like/post/' + post.body.id)
      .set('Authorization', reader)
      .expect(201);
    const feed = await http
      .get('/post')
      .set('Authorization', reader)
      .expect(200);
    expect(feed.text).not.toContain('"password"');
    const item = feed.body.find((p: { id: string }) => p.id === post.body.id);
    expect(item.comments[0].author.id).toBe(item.likes[0].id);
    expect(item.images.length).toBe(1);
    const imageId=item.images[0].id;
    await http.delete(path).set('Authorization', author).expect(200);
    expect(await prisma.image.findUnique({where:{id:imageId}})).toBeNull();
    expect(await prisma.comment.findUnique({where:{id:comment.body.id}})).toBeNull();
    await prisma.user.delete({ where: { email: other } });
  });


  it('protects and persists member avatars without leaking bytes in JSON', async () => {
    const http=request(app.getHttpServer());
    const other=randomUUID()+'@example.test';
    const signup=async (address:string)=>{
      const response=await http.post('/auth/signup').send({email:address,password:randomUUID(),firstName:'Avatar',lastName:'QA'}).expect(201);
      expect(response.body.user.avatarMimeType).toBeNull();
      expect(response.body.user).not.toHaveProperty('avatarMedia');
      return {id:response.body.user.id,token:'Bearer '+response.body.token};
    };
    const owner=await signup(email), reader=await signup(other);
    const file=join(__dirname,'../../frontend/public/atelier-assets/atelier.jpg');
    try {
      await http.get('/user/avatar/'+owner.id).set('Authorization',reader.token).expect(404);
      await http.put('/user/avatar').set('Authorization',reader.token).attach('avatar',Buffer.from('invalid'),'fake.jpg').expect(400);
      await http.put('/user/avatar?id='+owner.id).set('Authorization',reader.token).attach('avatar',file).expect(400);
      const uploaded=await http.put('/user/avatar').set('Authorization',owner.token).attach('avatar',file).expect(200);
      expect(uploaded.body.avatarMimeType).toBe('image/jpeg');
      expect(uploaded.body.avatarUpdatedAt).toBeTruthy();
      expect(uploaded.body).not.toHaveProperty('avatarMedia');
      const profile=await http.get('/user/profile?id='+owner.id).set('Authorization',reader.token).expect(200);
      expect(profile.body.avatarUpdatedAt).toBe(uploaded.body.avatarUpdatedAt);
      expect(profile.body).not.toHaveProperty('avatarMedia');
      expect(profile.body).not.toHaveProperty('email');
      const list=await http.get('/user').set('Authorization',reader.token).expect(200);
      expect(list.body.find((m:{id:string})=>m.id===owner.id).avatarMimeType).toBe('image/jpeg');
      expect(list.text).not.toContain('"avatarMedia"');
      const me=await http.get('/auth/me').set('Authorization',owner.token).expect(200);
      expect(me.body.avatarMimeType).toBe('image/jpeg');
      expect(me.body).not.toHaveProperty('avatarMedia');
      await http.get('/user/avatar/'+owner.id).expect(401);
      const media=await http.get('/user/avatar/'+owner.id).set('Authorization',reader.token).expect(200);
      expect(media.headers['content-type']).toContain('image/jpeg');
      expect(media.body).toEqual(readFileSync(file));
      await http.delete('/user/avatar?id='+owner.id).set('Authorization',reader.token).expect(400);
      await http.get('/user/avatar/'+owner.id).set('Authorization',reader.token).expect(200);
      const removed=await http.delete('/user/avatar').set('Authorization',owner.token).expect(200);
      expect(removed.body.avatarMimeType).toBeNull();
      expect(removed.body.avatarUpdatedAt).toBeNull();
      await http.get('/user/avatar/'+owner.id).set('Authorization',reader.token).expect(404);
    } finally { await prisma.user.deleteMany({where:{email:other}}); }
  },30000);

  describe('/auth/login (POST)', () => {
    const testUser = {
      email,
      password: 'Qa-test-password-2026',
      firstName: 'John',
      lastName: 'Doe',
    };

    beforeEach(async () => {
      await request(app.getHttpServer()).post('/auth/signup').send(testUser);
    });

    it('should log in a user and return a token', async () => {
      const loginDto: LoginDto = {
        email: testUser.email,
        password: testUser.password,
      };

      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send(loginDto)
        .expect(201);

      expect(response.body).toHaveProperty('user');
      expect(response.body.user.email).toEqual(testUser.email);
      expect(response.body.user.firstName).toEqual(testUser.firstName);
      expect(response.body.user.lastName).toEqual(testUser.lastName);
      expect(response.body).toHaveProperty('token');
    });

    it('should return a 401 error for an invalid email or password', async () => {
      const loginDto: LoginDto = {
        email: testUser.email,
        password: 'wrongpassword',
      };

      await request(app.getHttpServer())
        .post('/auth/login')
        .send(loginDto)
        .expect(401);
    });
  });
});
