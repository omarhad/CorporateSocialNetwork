import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { randomBytes } from 'crypto';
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
  const member = { id: 'm', isAdmin: false };
  const db = {
    user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    post: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn(),
      delete: jest.fn(),
    },
    image: { deleteMany: jest.fn() },
    comment: { findUnique: jest.fn(), delete: jest.fn() },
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
    db.user.create.mockResolvedValue(member);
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
    expect(body.user).toEqual(member);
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
  it('selects only names and ids for feed members', async () => {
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
  });
  it('denies deletion of another member’s comment', async () => {
    db.comment.findUnique.mockResolvedValueOnce({ authorId: 'other' });
    await request(app.getHttpServer())
      .delete('/comments/c')
      .set('Authorization', bearer)
      .expect(403);
    expect(db.comment.delete).not.toHaveBeenCalled();
  });
});
