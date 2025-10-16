const FindBotManager = {
    bots: [],
    isCardView: false,
    // Khởi tạo
    init() {
        this.bindEvents();
        this.fetchBots();
        this.setupSearchAndFilter();
        setInterval(this.fetchBots.bind(this), 60000);
    },

    // Gắn sự kiện cho các nút và form
    bindEvents() {
        document.getElementById('createNewBotBtn')?.addEventListener('click', () => {
            this.showCreateBotModal();
        });

        document.getElementById('createFindBotForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleCreateBot();
        });

        document.getElementById('cancelCreateBotBtn')?.addEventListener('click', () => {
            document.getElementById('createFindBotModal').style.display = 'none';
        });

        document.getElementById('toggleBotsView')?.addEventListener('click', () => {
            this.toggleView();
        });

        document.getElementById('startAllBots')?.addEventListener('click', () => {
            this.startAllBots();
        });

        document.getElementById('stopAllBots')?.addEventListener('click', () => {
            this.stopAllBots();
        });

        document.getElementById('refreshFindBots')?.addEventListener('click', () => {
            this.fetchBots();
        });
    },

    showCreateBotModal() {
        const modal = document.getElementById('createFindBotModal');
        modal.style.display = 'block';
        document.getElementById('createFindBotModalTitle').textContent = 'Tạo FindBot Mới';
        document.getElementById('findBotName').value = '';
        document.getElementById('findBotModel').value = '';
        document.getElementById('findBotLocation').value = '';
        document.getElementById('findBotVoice').value = '';
        document.getElementById('saveNewBotBtn').textContent = 'Tạo FindBot';
    },

    async handleCreateBot() {
        const botData = {
            ma_findbot: document.getElementById('findBotName').value,
            vitri: parseInt(document.getElementById('findBotLocation').value),
            trangthaihd: 1,
            giongnoi: document.getElementById('findBotVoice').value
        };

        if (!botData.ma_findbot || !botData.vitri || !botData.giongnoi) {
            Swal.fire({
                icon: 'error',
                title: 'Lỗi',
                text: 'Vui lòng điền đầy đủ thông tin.'
            });
            return;
        }
        if (botData.vitri < 1 || botData.vitri > 12) {
            Swal.fire({
                icon: 'error',
                title: 'Lỗi',
                text: 'Vị trí phải từ 1 đến 12  .'
            });
            return;
        }

        try {
            const response = await fetch('/add_findbot', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(botData)
            });
            const result = await response.json();
            if (response.ok) {
                Swal.fire({
                    icon: 'success',
                    title: 'Thành công',
                    text: 'FindBot đã được tạo!'
                });
                document.getElementById('createFindBotModal').style.display = 'none';
                this.fetchBots();
                // MQTT code removed
                window.supermarketMap.updateMap();
            } else {
                Swal.fire({
                    icon: 'error',
                    title: 'Lỗi',
                    text: result.error || 'Không thể tạo FindBot.'
                });
            }
        } catch (error) {
            Swal.fire({
                icon: 'error',
                title: 'Lỗi',
                text: 'Không thể kết nối đến server.'
            });
        }
    },

    async fetchBots() {
        try {
            const response = await fetch('/get_findbots');
            const bots = await response.json();
            this.bots = bots;
            this.updateBotStats();
            this.renderBotList();
        } catch (error) {
            Swal.fire({
                icon: 'error',
                title: 'Lỗi',
                text: 'Không thể tải danh sách FindBot.'
            });
        }
    },

    updateBotStats() {
        const totalBots = this.bots.length;
        const activeBots = this.bots.filter(bot => bot.trangthaihd === 1).length;
        const inactiveBots = this.bots.filter(bot => bot.trangthaihd === 2).length;
        const offlineBots = this.bots.filter(bot => bot.trangthaihd === 0).length;

        document.getElementById('totalBotsCount').textContent = totalBots;
        document.getElementById('activeBotsCount').textContent = activeBots;
        document.getElementById('inactiveBotsCount').textContent = inactiveBots;
        document.getElementById('offlineBotsCount').textContent = offlineBots;
    },

    renderBotList() {
        const tableBody = document.getElementById('findBotsTableBody');
        const cardsGrid = document.getElementById('findBotsCards');
        const filteredBots = this.getFilteredBots();

        tableBody.innerHTML = '';
        cardsGrid.innerHTML = '';

        if (this.isCardView) {
            cardsGrid.style.display = 'grid';
            document.getElementById('findBotsTable').style.display = 'none';
            filteredBots.forEach(bot => this.renderBotCard(bot));
        } else {
            cardsGrid.style.display = 'none';
            document.getElementById('findBotsTable').style.display = 'table';
            filteredBots.forEach(bot => this.renderBotRow(bot));
        }
    },

    renderBotRow(bot) {
        const tableBody = document.getElementById('findBotsTableBody');
        const row = document.createElement('tr');
        const statusText = (bot.trangthaihd === 1) ? 'Online' : 'Offline';

        row.innerHTML = `
            <td>${bot.ma_findbot}</td>
            <td>${statusText}</td>
            <td>${bot.vitri}</td>
            <td>${bot.giongnoi === 'nam' ? 'Nam' : 'Nữ'}</td>
            <td>
                <div class="action-buttons">
                    <button class="action-btn edit" onclick="window.FindBotManager.editBot('${bot.ma_findbot}')" title="Sửa">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="action-btn delete" onclick="window.FindBotManager.deleteBot('${bot.ma_findbot}')" title="Xóa">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </td>
        `;
        tableBody.appendChild(row);
    },

    renderBotCard(bot) {
        const cardsGrid = document.getElementById('findBotsCards');
        const card = document.createElement('div');
        card.className = 'bot-card';
        const statusText = (bot.trangthaihd === 1) ? 'Online' : 'Offline';
        card.innerHTML = `
            <div class="bot-card-header">
                <h4>${bot.ma_findbot}</h4>
                <span class="bot-status ${statusText.toLowerCase()}">${statusText}</span>
            </div>
            <div class="bot-card-body">
                <p><strong>Vị trí:</strong> ${bot.vitri}</p>
                <p><strong>Giọng nói:</strong> ${bot.giongnoi === 'nam' ? 'Nam' : 'Nữ'}</p>
            </div>
        `;
        cardsGrid.appendChild(card);
    },

    async editBot(ma_findbot) {
        const bot = this.bots.find(b => b.ma_findbot === ma_findbot);
        if (!bot) return;

        document.getElementById('createFindBotModal').style.display = 'block';
        document.getElementById('createFindBotModalTitle').textContent = 'Sửa FindBot';
        document.getElementById('findBotName').value = bot.ma_findbot;
        document.getElementById('findBotName').disabled = true;
        document.getElementById('findBotLocation').value = bot.vitri;
        document.getElementById('findBotVoice').value = bot.giongnoi;
        document.getElementById('saveNewBotBtn').textContent = 'Lưu Thay Đổi';

        document.getElementById('saveNewBotBtn').onclick = async () => {
            const updatedBot = {
                ma_findbot: bot.ma_findbot,
                vitri: parseInt(document.getElementById('findBotLocation').value),
                trangthaihd: bot.trangthaihd,
                giongnoi: document.getElementById('findBotVoice').value,
            };

            if (updatedBot.vitri < 1 || updatedBot.vitri > 13) {
                Swal.fire({
                    icon: 'error',
                    title: 'Lỗi',
                    text: 'Vị trí phải từ 1 đến 13.'
                });
                return;
            }

            try {
                const response = await fetch(`/update_findbot/${ma_findbot}`, {
                    method: 'PUT',
                    headers: { "Content-Type": "application/json", 'X-API-Key': '3f8a2b1c9e4d5f6g7h8i9j0k1l2m3n4o' },
                    body: JSON.stringify(updatedBot)
                });
                const result = await response.json();
                if (response.ok) {
                    Swal.fire({
                        icon: 'success',
                        title: 'Thành công',
                        text: 'FindBot đã được cập nhật!'
                    });
                    document.getElementById('createFindBotModal').style.display = 'none';
                    this.fetchBots();
                    // MQTT code removed
                } else {
                    Swal.fire({
                        icon: 'error',
                        title: 'Lỗi',
                        text: result.error || 'Không thể cập nhật FindBot.'
                    });
                }
            } catch (error) {
                Swal.fire({
                    icon: 'error',
                    title: 'Lỗi',
                    text: 'Không thể kết nối đến server.'
                });
            }
        };
    },

    async deleteBot(ma_findbot) {
        Swal.fire({
            title: 'Xác nhận',
            text: `Bạn có chắc muốn xóa FindBot ${ma_findbot}?`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Xóa',
            cancelButtonText: 'Hủy'
        }).then(async (result) => {
            if (result.isConfirmed) {
                try {
                    const response = await fetch(`/delete_findbot/${ma_findbot}`, {
                        method: 'DELETE'
                    });
                    const result = await response.json();
                    if (response.ok) {
                        Swal.fire({
                            icon: 'success',
                            title: 'Thành công',
                            text: 'FindBot đã được xóa!'
                        });
                        this.fetchBots();
                        // MQTT code removed
                        window.supermarketMap.updateMap();
                    } else {
                        Swal.fire({
                            icon: 'error',
                            title: 'Lỗi',
                            text: result.error || 'Không thể xóa FindBot.'
                        });
                    }
                } catch (error) {
                    Swal.fire({
                        icon: 'error',
                        title: 'Lỗi',
                        text: 'Không thể kết nối đến server.'
                    });
                }
            }
        });
    },

    async startAllBots() {
        try {
            const updates = this.bots.map(bot => ({
                ma_findbot: bot.ma_findbot,
                trangthaihd: 1
            }));
            for (const update of updates) {
                await fetch(`/update_findbot/${update.ma_findbot}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(update)
                });
                // MQTT code removed
            }
            this.fetchBots();
            window.supermarketMap.updateMap();
            Swal.fire({
                icon: 'success',
                title: 'Thành công',
                text: 'Đã khởi động tất cả FindBot!'
            });
        } catch (error) {
            Swal.fire({
                icon: 'error',
                title: 'Lỗi',
                text: 'Không thể khởi động tất cả FindBot.'
            });
        }
    },

    async stopAllBots() {
        try {
            const updates = this.bots.map(bot => ({
                ma_findbot: bot.ma_findbot,
                trangthaihd: 2
            }));
            for (const update of updates) {
                await fetch(`/update_findbot/${update.ma_findbot}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(update)
                });
                // MQTT code removed
            }
            this.fetchBots();
            window.supermarketMap.updateMap();
            Swal.fire({
                icon: 'success',
                title: 'Thành công',
                text: 'Đã dừng tất cả FindBot!'
            });
        } catch (error) {
            Swal.fire({
                icon: 'error',
                title: 'Lỗi',
                text: 'Không thể dừng tất cả FindBot.'
            });
        }
    },

    toggleView() {
        this.isCardView = !this.isCardView;
        document.getElementById('toggleBotsView').innerHTML = this.isCardView 
            ? '<i class="fas fa-table"></i>' 
            : '<i class="fas fa-th-large"></i>';
        this.renderBotList();
    },

    setupSearchAndFilter() {
        const searchInput = document.getElementById('botSearchInput');
        const statusFilter = document.getElementById('botStatusFilter');

        searchInput.addEventListener('input', () => this.renderBotList());
        statusFilter.addEventListener('change', () => this.renderBotList());
    },

    getFilteredBots() {
        const searchTerm = document.getElementById('botSearchInput').value.toLowerCase();
        const statusFilter = document.getElementById('botStatusFilter').value;

        return this.bots.filter(bot => {
            const matchesSearch = bot.ma_findbot.toLowerCase().includes(searchTerm);
            const matchesStatus = !statusFilter || 
                (statusFilter === 'active' && bot.trangthaihd === 1) ||
                (statusFilter === 'inactive' && bot.trangthaihd === 2) ||
                (statusFilter === 'offline' && bot.trangthaihd === 0);
            return matchesSearch && matchesStatus;
        });
    }
};

document.addEventListener('DOMContentLoaded', () => {
    window.FindBotManager = FindBotManager;
    FindBotManager.init();
});