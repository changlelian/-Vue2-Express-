const mysql = require('mysql2/promise');

function rowDate(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

function getLastSevenDays() {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    return date.toISOString().slice(0, 10);
  });
}

function statusText(status) {
  const map = {
    approved: '已通过',
    pending: '待审核',
    hidden: '已隐藏'
  };
  return map[status] || status;
}

function createMysqlRepository(options = {}) {
  const pool = mysql.createPool({
    host: options.host || process.env.DB_HOST || '127.0.0.1',
    port: Number(options.port || process.env.DB_PORT || 3306),
    user: options.user || process.env.DB_USER || 'root',
    password: options.password || process.env.DB_PASSWORD || '',
    database: options.database || process.env.DB_NAME || 'esports_support',
    waitForConnections: true,
    connectionLimit: 10,
    namedPlaceholders: true
  });

  async function one(sql, params = {}) {
    const [rows] = await pool.execute(sql, params);
    return rows[0] || null;
  }

  async function all(sql, params = {}) {
    const [rows] = await pool.execute(sql, params);
    return rows;
  }

  async function run(sql, params = {}) {
    const [result] = await pool.execute(sql, params);
    return result;
  }

  async function findUserByUsername(username) {
    return one('SELECT * FROM users WHERE username = :username', { username });
  }

  async function findUserById(userId) {
    return one('SELECT * FROM users WHERE id = :userId', { userId });
  }

  async function createUser(data) {
    const result = await run(
      `INSERT INTO users (username, password_hash, nickname, role, avatar_url)
       VALUES (:username, :password_hash, :nickname, :role, :avatar_url)`,
      { avatar_url: '', role: 'user', ...data }
    );
    return findUserById(result.insertId);
  }

  async function createPlayer(data) {
    const result = await run(
      `INSERT INTO players (name, team, position, avatar_url, description, status)
       VALUES (:name, :team, :position, :avatar_url, :description, :status)`,
      { avatar_url: '', description: '', status: 'approved', ...data }
    );
    return findPlayerById(result.insertId);
  }

  async function updatePlayer(playerId, patch) {
    await run(
      `UPDATE players
       SET name = :name, team = :team, position = :position,
           avatar_url = :avatar_url, description = :description, status = :status
       WHERE id = :playerId`,
      { playerId, ...patch }
    );
    return findPlayerById(playerId);
  }

  async function deletePlayer(playerId) {
    await run('DELETE FROM players WHERE id = :playerId', { playerId });
  }

  async function findPlayerById(playerId) {
    return one('SELECT * FROM players WHERE id = :playerId', { playerId });
  }

  async function listPlayers({ includePending = false } = {}) {
    if (includePending) return all('SELECT * FROM players ORDER BY id DESC');
    return all("SELECT * FROM players WHERE status = 'approved' ORDER BY total_supports DESC, id DESC");
  }

  async function hasSupportedToday({ userId, playerId, supportDate }) {
    const found = await one(
      `SELECT id FROM supports
       WHERE user_id = :userId AND player_id = :playerId AND support_date = :supportDate`,
      { userId, playerId, supportDate }
    );
    return Boolean(found);
  }

  async function addSupport({ userId, playerId, supportDate }) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute(
        `INSERT INTO supports (user_id, player_id, support_date)
         VALUES (:userId, :playerId, :supportDate)`,
        { userId, playerId, supportDate }
      );
      await connection.execute(
        'UPDATE players SET total_supports = total_supports + 1 WHERE id = :playerId',
        { playerId }
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return findPlayerById(playerId);
  }

  async function listRankings() {
    const today = rowDate(new Date());
    return all(
      `SELECT p.*,
        SUM(CASE WHEN s.support_date = :today THEN 1 ELSE 0 END) AS today_supports
       FROM players p
       LEFT JOIN supports s ON s.player_id = p.id
       WHERE p.status = 'approved'
       GROUP BY p.id
       ORDER BY p.total_supports DESC, today_supports DESC, p.id ASC`,
      { today }
    );
  }

  async function addFavorite({ userId, playerId }) {
    await run(
      `INSERT IGNORE INTO favorites (user_id, player_id)
       VALUES (:userId, :playerId)`,
      { userId, playerId }
    );
  }

  async function removeFavorite({ userId, playerId }) {
    await run(
      'DELETE FROM favorites WHERE user_id = :userId AND player_id = :playerId',
      { userId, playerId }
    );
  }

  async function listUserFavorites(userId) {
    return all(
      `SELECT p.* FROM favorites f
       JOIN players p ON p.id = f.player_id
       WHERE f.user_id = :userId
       ORDER BY f.created_at DESC`,
      { userId }
    );
  }

  async function listUserSupports(userId) {
    return all(
      `SELECT s.*, p.name AS player_name, p.team, p.avatar_url
       FROM supports s
       JOIN players p ON p.id = s.player_id
       WHERE s.user_id = :userId
       ORDER BY s.created_at DESC`,
      { userId }
    );
  }

  async function createComment({ userId, playerId, content }) {
    const result = await run(
      `INSERT INTO comments (user_id, player_id, content, status)
       VALUES (:userId, :playerId, :content, 'approved')`,
      { userId, playerId, content }
    );
    return findCommentById(result.insertId);
  }

  async function findCommentById(commentId) {
    return one(
      `SELECT c.*, u.nickname, p.name AS player_name
       FROM comments c
       JOIN users u ON u.id = c.user_id
       JOIN players p ON p.id = c.player_id
       WHERE c.id = :commentId`,
      { commentId }
    );
  }

  async function deleteComment(commentId) {
    await run('DELETE FROM comments WHERE id = :commentId', { commentId });
  }

  async function listCommentsByPlayer(playerId) {
    return all(
      `SELECT c.*, u.nickname
       FROM comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.player_id = :playerId AND c.status = 'approved'
       ORDER BY c.created_at DESC`,
      { playerId }
    );
  }

  async function listAllComments() {
    return all(
      `SELECT c.*, u.nickname, p.name AS player_name
       FROM comments c
       JOIN users u ON u.id = c.user_id
       JOIN players p ON p.id = c.player_id
       ORDER BY c.created_at DESC`
    );
  }

  async function updateCommentStatus(commentId, status) {
    await run('UPDATE comments SET status = :status WHERE id = :commentId', { commentId, status });
    return findCommentById(commentId);
  }

  async function getStats() {
    const userCount = await one("SELECT COUNT(*) AS count FROM users WHERE role = 'user'");
    const playerCount = await one('SELECT COUNT(*) AS count FROM players');
    const supportCount = await one('SELECT COUNT(*) AS count FROM supports');
    const commentCount = await one('SELECT COUNT(*) AS count FROM comments');
    const playerSupports = await all(
      `SELECT name, total_supports AS value
       FROM players
       WHERE total_supports > 0
       ORDER BY total_supports DESC, id DESC
       LIMIT 8`
    );
    const supports = await all('SELECT support_date FROM supports');
    const commentStatuses = await all(
      `SELECT status, COUNT(*) AS value
       FROM comments
       GROUP BY status
       ORDER BY value DESC`
    );
    const lastSevenDays = getLastSevenDays();

    return {
      userCount: userCount.count,
      playerCount: playerCount.count,
      supportCount: supportCount.count,
      commentCount: commentCount.count,
      charts: {
        playerSupports: playerSupports.map((item) => ({
          name: item.name,
          value: Number(item.value || 0)
        })),
        supportTrend: lastSevenDays.map((date) => ({
          date,
          label: date.slice(5).replace('-', '/'),
          value: supports.filter((support) => rowDate(support.support_date) === date).length
        })),
        commentStatuses: commentStatuses.map((item) => ({
          status: item.status,
          name: statusText(item.status),
          value: Number(item.value || 0)
        }))
      }
    };
  }

  return {
    pool,
    findUserByUsername,
    findUserById,
    createUser,
    createPlayer,
    updatePlayer,
    deletePlayer,
    findPlayerById,
    listPlayers,
    hasSupportedToday,
    addSupport,
    listRankings,
    addFavorite,
    removeFavorite,
    listUserFavorites,
    listUserSupports,
    createComment,
    findCommentById,
    deleteComment,
    listCommentsByPlayer,
    listAllComments,
    updateCommentStatus,
    getStats
  };
}

module.exports = { createMysqlRepository };
