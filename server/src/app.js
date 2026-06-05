const path = require('path');
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const { createAuthService } = require('./services/authService');
const { createSupportService } = require('./services/supportService');
const { createCommentService } = require('./services/commentService');

function sendOk(res, data = null, message = 'ok', status = 200) {
  res.status(status).json({ code: 0, message, data });
}

function sendError(res, error, status = 400) {
  res.status(status).json({ code: status, message: error.message || String(error), data: null });
}

function createAuthMiddleware({ repository, jwtSecret }) {
  return async function authRequired(req, res, next) {
    try {
      const header = req.headers.authorization || '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      if (!token) {
        return sendError(res, new Error('请先登录'), 401);
      }
      const payload = jwt.verify(token, jwtSecret);
      const user = await repository.findUserById(payload.id);
      if (!user) {
        return sendError(res, new Error('登录状态已失效'), 401);
      }
      req.user = {
        id: user.id,
        username: user.username,
        nickname: user.nickname,
        role: user.role,
        avatar_url: user.avatar_url || ''
      };
      next();
    } catch (error) {
      sendError(res, new Error('登录状态已失效'), 401);
    }
  };
}

function adminRequired(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return sendError(res, new Error('需要管理员权限'), 403);
  }
  next();
}

function createApp({ repository, jwtSecret = 'dev-secret' }) {
  const app = express();
  const authService = createAuthService({ repository, jwtSecret });
  const supportService = createSupportService({ repository });
  const commentService = createCommentService({ repository });
  const authRequired = createAuthMiddleware({ repository, jwtSecret });

  const uploadDir = path.join(__dirname, '..', 'uploads');
  const upload = multer({
    dest: uploadDir,
    limits: { fileSize: 2 * 1024 * 1024 }
  });

  app.use(cors());
  app.use(express.json());
  app.use('/uploads', express.static(uploadDir));
  app.use(express.static(path.join(__dirname, '..', '..', 'client')));

  app.post('/api/auth/register', async (req, res) => {
    try {
      const user = await authService.register(req.body);
      sendOk(res, user, '注册成功', 201);
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      sendOk(res, await authService.login(req.body), '登录成功');
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get('/api/auth/me', authRequired, async (req, res) => {
    sendOk(res, req.user);
  });

  app.get('/api/players', async (req, res) => {
    sendOk(res, await repository.listPlayers());
  });

  app.get('/api/players/:id', async (req, res) => {
    const player = await repository.findPlayerById(req.params.id);
    if (!player || player.status !== 'approved') {
      return sendError(res, new Error('选手不存在'), 404);
    }
    sendOk(res, player);
  });

  app.post('/api/players/:id/support', authRequired, async (req, res) => {
    try {
      sendOk(res, await supportService.supportPlayer({
        userId: req.user.id,
        playerId: req.params.id
      }), '应援成功');
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/api/players/:id/favorite', authRequired, async (req, res) => {
    try {
      sendOk(res, await supportService.favoritePlayer({
        userId: req.user.id,
        playerId: req.params.id
      }), '收藏成功');
    } catch (error) {
      sendError(res, error);
    }
  });

  app.delete('/api/players/:id/favorite', authRequired, async (req, res) => {
    sendOk(res, await supportService.unfavoritePlayer({
      userId: req.user.id,
      playerId: req.params.id
    }), '已取消收藏');
  });

  app.get('/api/players/:id/comments', async (req, res) => {
    sendOk(res, await commentService.listByPlayer(req.params.id));
  });

  app.post('/api/comments', authRequired, async (req, res) => {
    try {
      sendOk(res, await commentService.createComment({
        userId: req.user.id,
        playerId: req.body.player_id,
        content: req.body.content
      }), '评论成功', 201);
    } catch (error) {
      sendError(res, error);
    }
  });

  app.delete('/api/comments/:id', authRequired, async (req, res) => {
    try {
      sendOk(res, await commentService.deleteComment({
        commentId: req.params.id,
        actor: req.user
      }), '删除成功');
    } catch (error) {
      sendError(res, error, error.message.includes('无权') ? 403 : 400);
    }
  });

  app.get('/api/rankings', async (req, res) => {
    sendOk(res, await supportService.getRankings());
  });

  app.get('/api/me/supports', authRequired, async (req, res) => {
    sendOk(res, await supportService.getUserSupports(req.user.id));
  });

  app.get('/api/me/favorites', authRequired, async (req, res) => {
    sendOk(res, await supportService.getUserFavorites(req.user.id));
  });

  app.get('/api/me/comments', authRequired, async (req, res) => {
    const comments = (await repository.listAllComments())
      .filter((comment) => Number(comment.user_id) === Number(req.user.id));
    sendOk(res, comments);
  });

  app.get('/api/admin/players', authRequired, adminRequired, async (req, res) => {
    sendOk(res, await repository.listPlayers({ includePending: true }));
  });

  app.post('/api/admin/players', authRequired, adminRequired, async (req, res) => {
    try {
      const player = await repository.createPlayer({
        name: req.body.name,
        team: req.body.team,
        position: req.body.position,
        avatar_url: req.body.avatar_url || '',
        description: req.body.description || '',
        status: req.body.status || 'approved'
      });
      sendOk(res, player, '新增成功', 201);
    } catch (error) {
      sendError(res, error);
    }
  });

  app.put('/api/admin/players/:id', authRequired, adminRequired, async (req, res) => {
    const player = await repository.updatePlayer(req.params.id, {
      name: req.body.name,
      team: req.body.team,
      position: req.body.position,
      avatar_url: req.body.avatar_url || '',
      description: req.body.description || '',
      status: req.body.status || 'approved'
    });
    if (!player) return sendError(res, new Error('选手不存在'), 404);
    sendOk(res, player, '保存成功');
  });

  app.delete('/api/admin/players/:id', authRequired, adminRequired, async (req, res) => {
    await repository.deletePlayer(req.params.id);
    sendOk(res, { deleted: true }, '删除成功');
  });

  app.post('/api/admin/upload', authRequired, adminRequired, upload.single('file'), (req, res) => {
    if (!req.file) {
      return sendError(res, new Error('请选择上传文件'));
    }
    sendOk(res, { url: `/uploads/${req.file.filename}` }, '上传成功');
  });

  app.get('/api/admin/comments', authRequired, adminRequired, async (req, res) => {
    sendOk(res, await repository.listAllComments());
  });

  app.put('/api/admin/comments/:id', authRequired, adminRequired, async (req, res) => {
    const comment = await repository.updateCommentStatus(req.params.id, req.body.status || 'approved');
    if (!comment) return sendError(res, new Error('评论不存在'), 404);
    sendOk(res, comment, '审核状态已更新');
  });

  app.delete('/api/admin/comments/:id', authRequired, adminRequired, async (req, res) => {
    await repository.deleteComment(req.params.id);
    sendOk(res, { deleted: true }, '删除成功');
  });

  app.get('/api/admin/stats', authRequired, adminRequired, async (req, res) => {
    sendOk(res, await repository.getStats());
  });

  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '..', '..', 'client', 'index.html'));
  });

  return app;
}

module.exports = { createApp };
