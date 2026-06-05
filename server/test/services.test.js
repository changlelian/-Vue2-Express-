const assert = require('node:assert/strict');
const test = require('node:test');

const { createAuthService } = require('../src/services/authService');
const { createSupportService } = require('../src/services/supportService');
const { createCommentService } = require('../src/services/commentService');
const { createMemoryRepository } = require('../src/repositories/memoryRepository');

function makeServices() {
  const repository = createMemoryRepository({
    today: () => '2026-06-05'
  });

  return {
    repository,
    auth: createAuthService({ repository, jwtSecret: 'test-secret' }),
    support: createSupportService({ repository, today: () => '2026-06-05' }),
    comments: createCommentService({ repository })
  };
}

test('registers users with encrypted passwords and rejects duplicate usernames', async () => {
  const { auth, repository } = makeServices();

  const user = await auth.register({
    username: 'fan01',
    password: '123456',
    nickname: '热血粉丝'
  });

  assert.equal(user.username, 'fan01');
  const stored = await repository.findUserByUsername('fan01');
  assert.notEqual(stored.password_hash, '123456');

  await assert.rejects(
    auth.register({ username: 'fan01', password: '123456', nickname: '重复用户' }),
    /用户名已存在/
  );
});

test('logs in with JWT payload and rejects wrong passwords', async () => {
  const { auth, repository } = makeServices();

  const bcrypt = require('bcryptjs');
  await repository.createUser({
    username: 'admin',
    password_hash: await bcrypt.hash('123456', 10),
    nickname: '管理员',
    role: 'admin'
  });
  const result = await auth.login({ username: 'admin', password: '123456' });

  assert.equal(result.user.role, 'admin');
  assert.match(result.token, /^[\w-]+\.[\w-]+\.[\w-]+$/);

  await assert.rejects(
    auth.login({ username: 'admin', password: 'bad-password' }),
    /用户名或密码错误/
  );
});

test('public registration always creates normal users', async () => {
  const { auth } = makeServices();

  const user = await auth.register({
    username: 'role_try',
    password: '123456',
    nickname: '权限尝试',
    role: 'admin'
  });

  assert.equal(user.role, 'user');
});

test('limits each user to one support per player per day and updates rankings', async () => {
  const { repository, support } = makeServices();
  const user = await repository.createUser({
    username: 'fan02',
    password_hash: 'hash',
    nickname: '榜单粉丝',
    role: 'user'
  });
  const player = await repository.createPlayer({
    name: 'Knight',
    team: 'BLG',
    position: 'Mid',
    avatar_url: '',
    description: '中路选手',
    status: 'approved'
  });

  const first = await support.supportPlayer({ userId: user.id, playerId: player.id });
  assert.equal(first.total_supports, 1);

  await assert.rejects(
    support.supportPlayer({ userId: user.id, playerId: player.id }),
    /今日已应援/
  );

  const rankings = await support.getRankings();
  assert.equal(rankings[0].id, player.id);
  assert.equal(rankings[0].total_supports, 1);
});

test('favorites are idempotent and can be removed', async () => {
  const { repository, support } = makeServices();
  const user = await repository.createUser({
    username: 'fan03',
    password_hash: 'hash',
    nickname: '收藏粉丝',
    role: 'user'
  });
  const player = await repository.createPlayer({
    name: 'Ruler',
    team: 'JDG',
    position: 'ADC',
    avatar_url: '',
    description: '下路选手',
    status: 'approved'
  });

  await support.favoritePlayer({ userId: user.id, playerId: player.id });
  await support.favoritePlayer({ userId: user.id, playerId: player.id });
  assert.equal((await support.getUserFavorites(user.id)).length, 1);

  await support.unfavoritePlayer({ userId: user.id, playerId: player.id });
  assert.equal((await support.getUserFavorites(user.id)).length, 0);
});

test('comments can be deleted by owner or admin only', async () => {
  const { repository, comments } = makeServices();
  const owner = await repository.createUser({
    username: 'owner',
    password_hash: 'hash',
    nickname: '评论者',
    role: 'user'
  });
  const stranger = await repository.createUser({
    username: 'stranger',
    password_hash: 'hash',
    nickname: '路人',
    role: 'user'
  });
  const admin = await repository.createUser({
    username: 'root',
    password_hash: 'hash',
    nickname: '管理员',
    role: 'admin'
  });
  const player = await repository.createPlayer({
    name: 'JackeyLove',
    team: 'TES',
    position: 'ADC',
    avatar_url: '',
    description: '明星选手',
    status: 'approved'
  });

  const comment = await comments.createComment({
    userId: owner.id,
    playerId: player.id,
    content: '今天也要加油！'
  });

  await assert.rejects(
    comments.deleteComment({ commentId: comment.id, actor: stranger }),
    /无权删除/
  );

  await comments.deleteComment({ commentId: comment.id, actor: admin });
  assert.equal((await comments.listByPlayer(player.id)).length, 0);
});
