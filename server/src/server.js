require('dotenv').config();

const bcrypt = require('bcryptjs');
const { createApp } = require('./app');
const { createMemoryRepository } = require('./repositories/memoryRepository');
const { createMysqlRepository } = require('./repositories/mysqlRepository');

async function seedMemory(repository) {
  const adminHash = await bcrypt.hash('admin123', 10);
  const userHash = await bcrypt.hash('123456', 10);

  const admin = await repository.createUser({
    username: 'admin',
    password_hash: adminHash,
    nickname: '系统管理员',
    role: 'admin'
  });
  const fan = await repository.createUser({
    username: 'fan',
    password_hash: userHash,
    nickname: '电竞粉丝',
    role: 'user'
  });

  const players = [
    ['Bin', 'BLG', 'Top', '进攻性极强的上单选手，擅长在团战中打开局面。'],
    ['Knight', 'BLG', 'Mid', '稳定的中路核心，兼具对线压制和团战输出。'],
    ['Ruler', 'JDG', 'ADC', '经验丰富的下路选手，后期接管能力突出。'],
    ['JackeyLove', 'TES', 'ADC', '人气极高的明星选手，打法激进且观赏性强。'],
    ['Meiko', 'TES', 'Support', '指挥型辅助，比赛阅读能力出色。'],
    ['晨星', 'NOVA', 'Mid', '中文新秀中单，节奏敏锐，擅长游走支援。'],
    ['凌风', 'WOLF', 'Jungle', '中文打野选手，控图能力强，开团果断。'],
    ['青岚', 'TITAN', 'Support', '中文辅助选手，保护能力稳定，视野布控细腻。'],
    ['赤羽', 'PHX', 'ADC', '中文射手选手，后期输出稳定，团战站位优秀。'],
    ['墨白', 'DRG', 'Top', '中文上单选手，对线稳健，擅长承担前排压力。'],
    ['Nova', 'NOVA', 'Mid', 'English mid laner with sharp lane control and fast rotations.'],
    ['Blaze', 'PHX', 'ADC', 'English marksman known for explosive late-game damage.'],
    ['Shadow', 'WOLF', 'Jungle', 'English jungler with strong map pressure and objective timing.'],
    ['Iris', 'TITAN', 'Support', 'English support player focused on vision, peel, and clean engages.'],
    ['Atlas', 'DRG', 'Top', 'English top laner with durable team-fight presence.']
  ];

  const createdPlayers = [];
  for (const [name, team, position, description] of players) {
    const player = await repository.createPlayer({
      name,
      team,
      position,
      avatar_url: '',
      description,
      status: 'approved'
    });
    createdPlayers.push(player);
  }

  const supportDate = new Date().toISOString().slice(0, 10);
  for (const player of createdPlayers.slice(0, 8)) {
    await repository.addSupport({ userId: fan.id, playerId: player.id, supportDate });
  }
  for (const player of createdPlayers.slice(0, 6)) {
    await repository.addSupport({ userId: admin.id, playerId: player.id, supportDate });
  }

  const seededComments = [
    [admin.id, createdPlayers[0].id, '今天状态拉满，继续冲榜！', 'approved'],
    [admin.id, createdPlayers[1].id, '中路节奏太稳了，必须应援。', 'pending'],
    [fan.id, createdPlayers[2].id, '后期输出值得期待。', 'hidden'],
    [fan.id, createdPlayers[3].id, '这波人气必须安排上。', 'approved'],
    [admin.id, createdPlayers[4].id, '辅助开团很漂亮。', 'hidden'],
    [fan.id, createdPlayers[5].id, '新秀表现越来越亮眼。', 'pending']
  ];

  for (const [userId, playerId, content, status] of seededComments) {
    const comment = await repository.createComment({ userId, playerId, content });
    await repository.updateCommentStatus(comment.id, status);
  }
}

async function main() {
  const useMysql = process.env.USE_MYSQL === 'true';
  const repository = useMysql ? createMysqlRepository() : createMemoryRepository();

  if (!useMysql) {
    await seedMemory(repository);
  }

  const app = createApp({
    repository,
    jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me'
  });
  const port = Number(process.env.PORT || 3000);

  app.listen(port, () => {
    const mode = useMysql ? 'MySQL' : 'memory demo';
    console.log(`电竞应援小站已启动: http://localhost:${port} (${mode})`);
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
