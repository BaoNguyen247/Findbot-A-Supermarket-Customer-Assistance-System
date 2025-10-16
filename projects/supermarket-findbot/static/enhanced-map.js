class SupermarketMap {
    constructor() {
        this.canvas = document.getElementById('supermarketMap');
        this.ctx = this.canvas?.getContext('2d');
        this.mapData = {
            shelves: [],
            bots: []
        };
        this.initializeMap();
    }

    initializeMap() {
        if (!this.canvas || !this.ctx) return;
        this.canvas.width = 800;
        this.canvas.height = 600;
        this.canvas.addEventListener('click', this.handleClick.bind(this));
        this.canvas.addEventListener('mousemove', this.handleMouseMove.bind(this));
        this.draw();
    }

    updateMapData() {
        this.mapData.shelves = (window.products || []).map(p => ({
            id: p.vitri,
            x: (parseInt(p.vitri.slice(1)) * 100) + 100,
            y: (p.vitri.charCodeAt(0) - 65) * 100 + 100,
            width: 80,
            height: 40,
            category: p.category,
            products: 1
        }));
        // Ánh xạ vitri (1-10) sang tọa độ canvas
        const vitriToCoords = {
            1: { x: 100, y: 100 },
            2: { x: 200, y: 200 },
            3: { x: 300, y: 300 },
            4: { x: 400, y: 400 },
            5: { x: 500, y: 500 },
            6: { x: 600, y: 600 },
            7: { x: 100, y: 200 },
            8: { x: 200, y: 300 },
            9: { x: 300, y: 400 },
            10: { x: 400, y: 500 }
        };
        this.mapData.bots = (window.bots || []).map(b => ({
            id: b.ma_findbot,
            x: vitriToCoords[b.vitri]?.x || 100,
            y: vitriToCoords[b.vitri]?.y || 100,
            status: b.trangthaihd
        }));
    }

    draw() {
        if (!this.ctx) return;
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.mapData.shelves.forEach(shelf => {
            this.ctx.fillStyle = shelf.products > 0 ? '#36a2eb' : '#ccc';
            this.ctx.fillRect(shelf.x, shelf.y, shelf.width, shelf.height);
            this.ctx.fillStyle = '#000';
            this.ctx.fillText(shelf.id, shelf.x + 10, shelf.y + 20);
        });
        this.mapData.bots.forEach(bot => {
            this.ctx.fillStyle = bot.status ? '#00ff00' : '#ff0000';
            this.ctx.beginPath();
            this.ctx.arc(bot.x + 40, bot.y + 20, 10, 0, 2 * Math.PI); // Dịch chuyển để không đè lên kệ
            this.ctx.fill();
            this.ctx.fillStyle = '#000';
            this.ctx.fillText(bot.id, bot.x + 55, bot.y + 25);
        });
    }

    handleClick(event) {
        const rect = this.canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        const shelf = this.mapData.shelves.find(s => 
            x >= s.x && x <= s.x + s.width && y >= s.y && y <= s.y + s.height
        );
        if (shelf) {
            Swal.fire('Thông tin kệ', `Kệ: ${shelf.id}, Danh mục: ${shelf.category}`);
        }
    }

    handleMouseMove(event) {
        const rect = this.canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        const shelf = this.mapData.shelves.find(s => 
            x >= s.x && x <= s.x + s.width && y >= s.y && y <= s.y + s.height
        );
        this.canvas.style.cursor = shelf ? 'pointer' : 'default';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.SupermarketMap = new SupermarketMap();
});