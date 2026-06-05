const api = axios.create({ baseURL: '/api' });

new Vue({
  el: '#app',
  data() {
    return {
      view: 'home',
      token: localStorage.getItem('token') || '',
      currentUser: JSON.parse(localStorage.getItem('user') || 'null'),
      players: [],
      rankings: [],
      comments: [],
      mySupports: [],
      myFavorites: [],
      myComments: [],
      adminPlayers: [],
      adminComments: [],
      stats: {},
      adminTab: 'players',
      adminPlayerKeyword: '',
      adminCommentKeyword: '',
      selectedPlayer: null,
      commentText: '',
      loginDialog: false,
      registerDialog: false,
      detailDialog: false,
      playerDialog: false,
      loginForm: { username: '', password: '' },
      registerForm: { username: '', nickname: '', password: '' },
      playerForm: {
        id: null,
        name: '',
        team: '',
        position: '',
        avatar_url: '',
        description: '',
        status: 'approved'
      }
    };
  },
  computed: {
    totalSupports() {
      return this.players.reduce((sum, item) => sum + Number(item.total_supports || 0), 0);
    },
    statCards() {
      return [
        { label: '用户', value: this.stats.userCount || 0, icon: 'el-icon-user', tone: 'cyan' },
        { label: '选手', value: this.stats.playerCount || 0, icon: 'el-icon-trophy', tone: 'blue' },
        { label: '应援', value: this.stats.supportCount || 0, icon: 'el-icon-star-on', tone: 'gold' },
        { label: '评论', value: this.stats.commentCount || 0, icon: 'el-icon-chat-dot-round', tone: 'pink' }
      ];
    },
    chartStats() {
      return this.stats.charts || {};
    },
    supportTrendItems() {
      return this.chartStats.supportTrend || [];
    },
    playerSupportItems() {
      return this.chartStats.playerSupports || [];
    },
    commentStatusItems() {
      return (this.chartStats.commentStatuses || []).map((item) => ({
        ...item,
        name: item.name || this.statusText(item.status),
        value: Number(item.value || 0)
      }));
    },
    chartGridLines() {
      return [26, 70, 114, 158, 180];
    },
    lineChartPoints() {
      const items = this.supportTrendItems;
      const maxValue = Math.max(1, ...items.map((item) => Number(item.value || 0)));
      const left = 40;
      const top = 24;
      const bottom = 180;
      const width = 580;
      const step = items.length > 1 ? width / (items.length - 1) : 0;
      return items.map((item, index) => {
        const value = Number(item.value || 0);
        return {
          label: item.label || item.date || '',
          value,
          x: left + step * index,
          y: bottom - (value / maxValue) * (bottom - top)
        };
      });
    },
    lineChartPolyline() {
      return this.lineChartPoints.map((point) => `${point.x},${point.y}`).join(' ');
    },
    normalizedPlayerBars() {
      const items = this.playerSupportItems;
      const maxValue = Math.max(1, ...items.map((item) => Number(item.value || 0)));
      const left = 44;
      const top = 26;
      const bottom = 178;
      const chartWidth = 456;
      const slot = items.length ? chartWidth / items.length : chartWidth;
      const width = Math.min(34, slot * 0.58);
      return items.map((item, index) => {
        const value = Number(item.value || 0);
        const height = (value / maxValue) * (bottom - top);
        const x = left + slot * index + (slot - width) / 2;
        return {
          name: item.name,
          value,
          x,
          y: bottom - height,
          width,
          height,
          center: x + width / 2
        };
      });
    },
    pieSegments() {
      const colors = ['#43f2dd', '#ffd166', '#ff4ecd', '#62a8ff'];
      let cursor = 0;
      return this.commentStatusItems
        .filter((item) => item.value > 0)
        .map((item, index) => {
          const start = cursor;
          cursor += item.value;
          return {
            ...item,
            color: colors[index % colors.length],
            start
          };
        });
    },
    pieGradient() {
      const total = this.pieSegments.reduce((sum, item) => sum + item.value, 0);
      if (!total) return 'rgba(132, 164, 255, 0.12)';
      let degrees = 0;
      const stops = this.pieSegments.map((item) => {
        const start = degrees;
        degrees += (item.value / total) * 360;
        return `${item.color} ${start}deg ${degrees}deg`;
      });
      return `conic-gradient(${stops.join(', ')})`;
    },
    filteredAdminPlayers() {
      const keyword = this.adminPlayerKeyword.trim().toLowerCase();
      if (!keyword) return this.adminPlayers;
      return this.adminPlayers.filter((item) => (
        item.name.toLowerCase().includes(keyword)
        || item.team.toLowerCase().includes(keyword)
        || item.position.toLowerCase().includes(keyword)
        || item.status.toLowerCase().includes(keyword)
      ));
    },
    filteredAdminComments() {
      const keyword = this.adminCommentKeyword.trim().toLowerCase();
      if (!keyword) return this.adminComments;
      return this.adminComments.filter((item) => (
        (item.player_name || '').toLowerCase().includes(keyword)
        || (item.nickname || '').toLowerCase().includes(keyword)
        || (item.content || '').toLowerCase().includes(keyword)
        || (item.status || '').toLowerCase().includes(keyword)
      ));
    }
  },
  created() {
    this.setupAuthHeader();
    this.loadInitial();
  },
  methods: {
    setupAuthHeader() {
      if (this.token) {
        api.defaults.headers.common.Authorization = `Bearer ${this.token}`;
      } else {
        delete api.defaults.headers.common.Authorization;
      }
    },
    async request(task) {
      try {
        const response = await task();
        return response.data.data;
      } catch (error) {
        const message = error.response && error.response.data
          ? error.response.data.message
          : error.message;
        this.$message.error(message);
        throw error;
      }
    },
    async loadInitial() {
      await Promise.all([this.loadPlayers(), this.loadRankings()]);
      if (this.currentUser) {
        await this.loadProfile();
        if (this.currentUser.role === 'admin') {
          await this.loadAdmin();
        }
      }
    },
    async loadPlayers() {
      this.players = await this.request(() => api.get('/players'));
    },
    async loadRankings() {
      this.rankings = await this.request(() => api.get('/rankings'));
    },
    async loadProfile() {
      if (!this.currentUser) return;
      const [supports, favorites, comments] = await Promise.all([
        this.request(() => api.get('/me/supports')),
        this.request(() => api.get('/me/favorites')),
        this.request(() => api.get('/me/comments'))
      ]);
      this.mySupports = supports;
      this.myFavorites = favorites;
      this.myComments = comments;
    },
    async loadAdmin() {
      if (!this.currentUser || this.currentUser.role !== 'admin') return;
      const [players, comments, stats] = await Promise.all([
        this.request(() => api.get('/admin/players')),
        this.request(() => api.get('/admin/comments')),
        this.request(() => api.get('/admin/stats'))
      ]);
      this.adminPlayers = players;
      this.adminComments = comments;
      this.stats = stats;
    },
    setView(view) {
      if (view === 'profile' && !this.ensureLogin()) return;
      if (view === 'admin' && (!this.ensureLogin() || this.currentUser.role !== 'admin')) {
        this.$message.warning('需要管理员账号');
        return;
      }
      this.view = view;
      if (view === 'rankings') this.loadRankings();
      if (view === 'profile') this.loadProfile();
      if (view === 'admin') this.loadAdmin();
    },
    ensureLogin() {
      if (!this.currentUser) {
        this.loginDialog = true;
        return false;
      }
      return true;
    },
    async register() {
      await this.request(() => api.post('/auth/register', this.registerForm));
      this.$message.success('注册成功');
      this.registerDialog = false;
      this.loginForm.username = this.registerForm.username;
      this.loginForm.password = this.registerForm.password;
      await this.login();
    },
    async login() {
      const data = await this.request(() => api.post('/auth/login', this.loginForm));
      this.token = data.token;
      this.currentUser = data.user;
      localStorage.setItem('token', this.token);
      localStorage.setItem('user', JSON.stringify(this.currentUser));
      this.setupAuthHeader();
      this.loginDialog = false;
      this.$message.success('登录成功');
      await this.loadInitial();
    },
    logout() {
      this.token = '';
      this.currentUser = null;
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      this.setupAuthHeader();
      this.view = 'home';
    },
    async support(player) {
      if (!this.ensureLogin()) return;
      try {
        await this.request(() => api.post(`/players/${player.id}/support`));
      } catch (error) {
        return;
      }
      this.$message.success('应援成功');
      await Promise.all([this.loadPlayers(), this.loadRankings(), this.loadProfile()]);
    },
    async favorite(player) {
      if (!this.ensureLogin()) return;
      try {
        await this.request(() => api.post(`/players/${player.id}/favorite`));
      } catch (error) {
        return;
      }
      this.$message.success('已收藏');
      await this.loadProfile();
    },
    async unfavorite(player) {
      try {
        await this.request(() => api.delete(`/players/${player.id}/favorite`));
      } catch (error) {
        return;
      }
      this.$message.success('已取消收藏');
      await this.loadProfile();
    },
    async openDetail(player) {
      this.selectedPlayer = player;
      this.detailDialog = true;
      this.commentText = '';
      this.comments = await this.request(() => api.get(`/players/${player.id}/comments`));
    },
    async createComment() {
      if (!this.ensureLogin() || !this.selectedPlayer) return;
      try {
        await this.request(() => api.post('/comments', {
          player_id: this.selectedPlayer.id,
          content: this.commentText
        }));
      } catch (error) {
        return;
      }
      this.$message.success('评论成功');
      this.commentText = '';
      await this.openDetail(this.selectedPlayer);
      await this.loadProfile();
      if (this.currentUser.role === 'admin') await this.loadAdmin();
    },
    async deleteComment(id) {
      try {
        await this.request(() => api.delete(`/comments/${id}`));
      } catch (error) {
        return;
      }
      this.$message.success('已删除');
      await this.loadProfile();
    },
    openPlayerForm(player) {
      this.playerForm = player
        ? { ...player }
        : { id: null, name: '', team: '', position: '', avatar_url: '', description: '', status: 'approved' };
      this.playerDialog = true;
    },
    async savePlayer() {
      try {
        if (this.playerForm.id) {
          await this.request(() => api.put(`/admin/players/${this.playerForm.id}`, this.playerForm));
        } else {
          await this.request(() => api.post('/admin/players', this.playerForm));
        }
      } catch (error) {
        return;
      }
      this.$message.success('保存成功');
      this.playerDialog = false;
      await Promise.all([this.loadPlayers(), this.loadAdmin()]);
    },
    async deletePlayer(player) {
      await this.$confirm(`确认删除 ${player.name}？`, '提示', { type: 'warning' });
      try {
        await this.request(() => api.delete(`/admin/players/${player.id}`));
      } catch (error) {
        return;
      }
      this.$message.success('已删除');
      await Promise.all([this.loadPlayers(), this.loadAdmin()]);
    },
    async setCommentStatus(comment, status) {
      try {
        await this.request(() => api.put(`/admin/comments/${comment.id}`, { status }));
      } catch (error) {
        return;
      }
      this.$message.success('状态已更新');
      await this.loadAdmin();
    },
    async deleteAdminComment(comment) {
      await this.$confirm('确认删除该评论？', '提示', { type: 'warning' });
      try {
        await this.request(() => api.delete(`/admin/comments/${comment.id}`));
      } catch (error) {
        return;
      }
      this.$message.success('已删除');
      await this.loadAdmin();
    },
    chartHasData(key) {
      const charts = this.stats.charts || {};
      return Array.isArray(charts[key]) && charts[key].some((item) => Number(item.value || 0) > 0);
    },
    formatDate(value) {
      if (!value) return '';
      return String(value).replace('T', ' ').slice(0, 16);
    },
    statusText(status) {
      const map = {
        approved: '已通过',
        pending: '待审核',
        hidden: '已隐藏'
      };
      return map[status] || status;
    },
    statusType(status) {
      const map = {
        approved: 'success',
        pending: 'warning',
        hidden: 'info'
      };
      return map[status] || 'info';
    }
  }
});
