import { randomUUID } from 'crypto';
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
        password: 'test1234',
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
      .send({ content: 'Test' })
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
    await http
      .delete('/comments/' + comment.body.id)
      .set('Authorization', reader)
      .expect(200);
    await http.delete(path).set('Authorization', author).expect(200);
    await prisma.user.delete({ where: { email: other } });
  });

  describe('/auth/login (POST)', () => {
    const testUser = {
      email,
      password: 'test1234',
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
