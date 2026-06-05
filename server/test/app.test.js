const assert = require('node:assert/strict');
const test = require('node:test');
const request = require('supertest');
const bcrypt = require('bcryptjs');

const { createApp } = require('../src/app');
const { createMemoryRepository } = require('../src/repositories/memoryRepository');

test('serves auth, player, support, and admin APIs', async () => {
  const repository = createMemoryRepository();
  const player = await repository.createPlayer({
    name: 'Bin',
    team: 'BLG',
    position: 'Top',
    avatar_url: '',
    description: '上路进攻型选手',
    status: 'approved'
  });
  const app = createApp({ repository, jwtSecret: 'api-test-secret' });

  await request(app)
    .post('/api/auth/register')
    .send({ username: 'fan_api', password: '123456', nickname: '接口粉丝' })
    .expect(201);

  const login = await request(app)
    .post('/api/auth/login')
    .send({ username: 'fan_api', password: '123456' })
    .expect(200);
  assert.ok(login.body.data.token);

  const players = await request(app).get('/api/players').expect(200);
  assert.equal(players.body.data[0].name, 'Bin');

  await request(app)
    .post(`/api/players/${player.id}/support`)
    .set('Authorization', `Bearer ${login.body.data.token}`)
    .expect(200);

  await request(app)
    .post(`/api/players/${player.id}/support`)
    .set('Authorization', `Bearer ${login.body.data.token}`)
    .expect(400);

  await repository.createUser({
    username: 'admin_api',
    password_hash: await bcrypt.hash('123456', 10),
    nickname: '接口管理员',
    role: 'admin'
  });
  const adminLogin = await request(app)
    .post('/api/auth/login')
    .send({ username: 'admin_api', password: '123456' })
    .expect(200);

  const stats = await request(app)
    .get('/api/admin/stats')
    .set('Authorization', `Bearer ${adminLogin.body.data.token}`)
    .expect(200);
  assert.equal(stats.body.data.supportCount, 1);
  assert.deepEqual(
    stats.body.data.charts.playerSupports.map((item) => ({ name: item.name, value: item.value })),
    [{ name: 'Bin', value: 1 }]
  );
  assert.equal(stats.body.data.charts.supportTrend.length, 7);
  assert.equal(stats.body.data.charts.supportTrend.at(-1).value, 1);
  assert.deepEqual(stats.body.data.charts.commentStatuses, []);
});
