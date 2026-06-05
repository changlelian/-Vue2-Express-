function createMemoryRepository() {
  const state = {
    nextId: 1,
    users: [],
    players: [],
    supports: [],
    favorites: [],
    comments: []
  };

  function id() {
    return state.nextId++;
  }

  async function findUserByUsername(username) {
    return state.users.find((user) => user.username === username) || null;
  }

  async function findUserById(userId) {
    return state.users.find((user) => user.id === Number(userId)) || null;
  }

  async function createUser(data) {
    const user = {
      id: id(),
      role: 'user',
      avatar_url: '',
      created_at: new Date().toISOString(),
      ...data
    };
    state.users.push(user);
    return user;
  }

  async function createPlayer(data) {
    const player = {
      id: id(),
      total_supports: 0,
      status: 'pending',
      created_at: new Date().toISOString(),
      ...data
    };
    state.players.push(player);
    return player;
  }

  async function updatePlayer(playerId, patch) {
    const player = await findPlayerById(playerId);
    if (!player) return null;
    Object.assign(player, patch);
    return player;
  }

  async function deletePlayer(playerId) {
    const numericId = Number(playerId);
    state.players = state.players.filter((player) => player.id !== numericId);
    state.comments = state.comments.filter((comment) => comment.player_id !== numericId);
    state.favorites = state.favorites.filter((favorite) => favorite.player_id !== numericId);
    state.supports = state.supports.filter((support) => support.player_id !== numericId);
  }

  async function findPlayerById(playerId) {
    return state.players.find((player) => player.id === Number(playerId)) || null;
  }

  async function listPlayers({ includePending = false } = {}) {
    return state.players
      .filter((player) => includePending || player.status === 'approved')
      .map((player) => ({ ...player }));
  }

  async function hasSupportedToday({ userId, playerId, supportDate }) {
    return state.supports.some((support) => (
      support.user_id === Number(userId)
      && support.player_id === Number(playerId)
      && support.support_date === supportDate
    ));
  }

  async function addSupport({ userId, playerId, supportDate }) {
    const player = await findPlayerById(playerId);
    if (!player) return null;
    state.supports.push({
      id: id(),
      user_id: Number(userId),
      player_id: Number(playerId),
      support_date: supportDate,
      created_at: new Date().toISOString()
    });
    player.total_supports += 1;
    return { ...player };
  }

  async function listRankings() {
    return state.players
      .filter((player) => player.status === 'approved')
      .map((player) => ({
        ...player,
        today_supports: state.supports.filter((support) => (
          support.player_id === player.id
        )).length
      }))
      .sort((a, b) => b.total_supports - a.total_supports || a.id - b.id);
  }

  async function addFavorite({ userId, playerId }) {
    const exists = state.favorites.some((favorite) => (
      favorite.user_id === Number(userId) && favorite.player_id === Number(playerId)
    ));
    if (!exists) {
      state.favorites.push({
        id: id(),
        user_id: Number(userId),
        player_id: Number(playerId),
        created_at: new Date().toISOString()
      });
    }
  }

  async function removeFavorite({ userId, playerId }) {
    state.favorites = state.favorites.filter((favorite) => !(
      favorite.user_id === Number(userId) && favorite.player_id === Number(playerId)
    ));
  }

  async function listUserFavorites(userId) {
    const playerIds = state.favorites
      .filter((favorite) => favorite.user_id === Number(userId))
      .map((favorite) => favorite.player_id);
    return state.players.filter((player) => playerIds.includes(player.id));
  }

  async function listUserSupports(userId) {
    return state.supports
      .filter((support) => support.user_id === Number(userId))
      .map((support) => ({
        ...support,
        player: state.players.find((player) => player.id === support.player_id) || null
      }));
  }

  async function createComment({ userId, playerId, content }) {
    const user = await findUserById(userId);
    const comment = {
      id: id(),
      user_id: Number(userId),
      player_id: Number(playerId),
      content,
      status: 'approved',
      created_at: new Date().toISOString(),
      nickname: user ? user.nickname : ''
    };
    state.comments.push(comment);
    return { ...comment };
  }

  async function findCommentById(commentId) {
    return state.comments.find((comment) => comment.id === Number(commentId)) || null;
  }

  async function deleteComment(commentId) {
    state.comments = state.comments.filter((comment) => comment.id !== Number(commentId));
  }

  async function listCommentsByPlayer(playerId) {
    return state.comments
      .filter((comment) => comment.player_id === Number(playerId) && comment.status === 'approved')
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  async function listAllComments() {
    return state.comments
      .map((comment) => ({
        ...comment,
        player_name: (state.players.find((player) => player.id === comment.player_id) || {}).name || ''
      }))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  async function updateCommentStatus(commentId, status) {
    const comment = await findCommentById(commentId);
    if (!comment) return null;
    comment.status = status;
    return { ...comment };
  }

  async function getStats() {
    const lastSevenDays = getLastSevenDays();
    const commentStatusMap = state.comments.reduce((map, comment) => {
      map[comment.status] = (map[comment.status] || 0) + 1;
      return map;
    }, {});

    return {
      userCount: state.users.filter((user) => user.role === 'user').length,
      playerCount: state.players.length,
      supportCount: state.supports.length,
      commentCount: state.comments.length,
      charts: {
        playerSupports: state.players
          .filter((player) => Number(player.total_supports || 0) > 0)
          .map((player) => ({ name: player.name, value: Number(player.total_supports || 0) }))
          .sort((a, b) => b.value - a.value),
        supportTrend: lastSevenDays.map((date) => ({
          date,
          label: date.slice(5).replace('-', '/'),
          value: state.supports.filter((support) => support.support_date === date).length
        })),
        commentStatuses: Object.keys(commentStatusMap).map((status) => ({
          status,
          name: statusText(status),
          value: commentStatusMap[status]
        }))
      }
    };
  }

  return {
    state,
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

module.exports = { createMemoryRepository };
