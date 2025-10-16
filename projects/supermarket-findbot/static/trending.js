// trending.js
// JavaScript riêng biệt để xử lý trang "Xu Hướng Tìm Kiếm"

document.addEventListener('DOMContentLoaded', () => {
    // Lắng nghe sự kiện click vào mục "Xu Hướng Tìm Kiếm" trên sidebar
    const trendingNavItem = document.querySelector('[data-tab="trending"]');
    if (trendingNavItem) {
        trendingNavItem.addEventListener('click', loadTrendingData);
    }
});

/**
 * Tải dữ liệu xu hướng từ API và hiển thị lên giao diện.
 */
async function loadTrendingData() {
    console.log("Đang tải dữ liệu xu hướng tìm kiếm...");

    const trendingContainer = document.querySelector('#trending');
    if (!trendingContainer) {
        console.error("Không tìm thấy container cho trang xu hướng.");
        return;
    }

    // Xóa nội dung cũ và hiển thị trạng thái đang tải
    trendingContainer.innerHTML = '';
    trendingContainer.innerHTML = `
        <header class="tab-header">
            <h2>Xu Hướng Tìm Kiếm</h2>
        </header>
        <div id="loading-state" class="loading-state">
            <i class="fas fa-spinner fa-spin"></i>
            <p>Đang tải dữ liệu xu hướng...</p>
        </div>
    `;

    try {
        const apiKey = "3f8a2b1c9e4d5f6g7h8i9j0k1l2m3n4o"; // Thay thế bằng khóa API Flask thực tế của bạn
        
        const response = await fetch('/generate_product_trends_csv', {
            method: 'GET',
            headers: {
                'X-API-Key': apiKey,
                'Content-Type': 'text/csv'
            }
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || `Lỗi từ server: ${response.status}`);
        }

        const csvText = await response.text();
        const trendingData = parseCSV(csvText);

        // Xóa trạng thái đang tải sau khi tải xong
        const loadingState = document.getElementById('loading-state');
        if (loadingState) {
            loadingState.remove();
        }
        
        // Tính tổng số lượt tìm kiếm
        const totalSearches = trendingData.reduce((sum, item) => sum + parseInt(item.number_question, 10), 0);
        
        // Cập nhật tiêu đề với tổng số lượt tìm kiếm
        const header = document.querySelector('#trending .tab-header h2');
        if (header) {
            header.innerHTML = `Xu Hướng Tìm Kiếm <span class="total-searches">(${totalSearches} lượt tìm kiếm)</span>`;
        }

        renderTrendingTable(trendingData);
        renderTrendingChart(trendingData);
        renderCategoryChart(trendingData);

    } catch (error) {
        console.error("Lỗi khi tải dữ liệu xu hướng:", error);
        const trendingHeader = document.querySelector('#trending header');
        if (trendingHeader) {
            trendingHeader.insertAdjacentHTML('afterend', `
                <div class="error-state">
                    <i class="fas fa-exclamation-triangle"></i>
                    <p>Không thể tải dữ liệu xu hướng. Vui lòng thử lại sau.</p>
                    <p>Chi tiết lỗi: ${error.message}</p>
                </div>
            `);
        }
    }
}

/**
 * Phân tích cú pháp chuỗi CSV thành một mảng các đối tượng.
 * @param {string} csvText - Nội dung CSV.
 * @returns {Array<Object>} Mảng các đối tượng chứa dữ liệu.
 */
function parseCSV(csvText) {
    const lines = csvText.trim().split('\n');
    const headers = lines[0].split(',');
    const data = [];

    for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',');
        const row = {};
        for (let j = 0; j < headers.length; j++) {
            row[headers[j].trim()] = values[j].trim();
        }
        data.push(row);
    }
    return data;
}

/**
 * Hiển thị dữ liệu xu hướng vào một bảng trên giao diện.
 * @param {Array<Object>} data - Dữ liệu xu hướng đã được phân tích.
 */
function renderTrendingTable(data) {
    const trendingGrid = document.querySelector('#trending');
    if (!trendingGrid) {
        return;
    }

    // Lấy 10 sản phẩm hàng đầu
    const top10Data = data.slice(0, 10);

    const tableHTML = `
        <div class="trending-card">
            <h3>Bảng Xếp Hạng Top 10 Sản Phẩm Tháng Này</h3>
            <div class="table-container">
                <table class="products-table trending-table">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Tên Sản Phẩm</th>
                            <th>Danh Mục</th>
                            <th>Số Lượng Câu Hỏi</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${top10Data.map((item, index) => `
                            <tr>
                                <td>${index + 1}</td>
                                <td>${item.name}</td>
                                <td>${item.category}</td>
                                <td>${item.number_question}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    trendingGrid.insertAdjacentHTML('beforeend', tableHTML);
}

/**
 * Hiển thị biểu đồ cột xu hướng sản phẩm.
 * @param {Array<Object>} data - Dữ liệu xu hướng đã được phân tích.
 */
function renderTrendingChart(data) {
    const trendingGrid = document.querySelector('#trending');
    if (!trendingGrid) {
        return;
    }

    const chartCardHTML = `
        <div class="trending-card">
            <h3>Biểu Đồ Xu Hướng Tìm Kiếm</h3>
            <div class="chart-container">
                <canvas id="trendingChart"></canvas>
            </div>
        </div>
    `;

    trendingGrid.insertAdjacentHTML('beforeend', chartCardHTML);

    const labels = data.map(item => item.name);
    const questionCounts = data.map(item => parseInt(item.number_question, 10));

    const ctx = document.getElementById('trendingChart').getContext('2d');
    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Số Lượng Câu Hỏi',
                data: questionCounts,
                backgroundColor: 'rgba(75, 192, 192, 0.6)',
                borderColor: 'rgba(75, 192, 192, 1)',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            scales: {
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: 'Số Lượng Câu Hỏi'
                    },
                    ticks: {
                        precision: 0 // Đảm bảo các giá trị trên trục y là số nguyên
                    }
                },
                x: {
                    title: {
                        display: true,
                        text: 'Tên Sản Phẩm'
                    }
                }
            },
            plugins: {
                legend: {
                    display: false
                }
            }
        }
    });
}

/**
 * Hiển thị biểu đồ tròn xu hướng theo danh mục.
 * @param {Array<Object>} data - Dữ liệu xu hướng đã được phân tích.
 */
function renderCategoryChart(data) {
    const trendingGrid = document.querySelector('#trending');
    if (!trendingGrid) {
        return;
    }

    // Gom nhóm dữ liệu theo danh mục và tính tổng số lượng câu hỏi
    const categoryData = data.reduce((acc, item) => {
        const category = item.category;
        const count = parseInt(item.number_question, 10);
        acc[category] = (acc[category] || 0) + count;
        return acc;
    }, {});

    const labels = Object.keys(categoryData);
    const questionCounts = Object.values(categoryData);

    // Tạo màu sắc ngẫu nhiên cho mỗi danh mục
    const backgroundColors = labels.map(() => {
        const r = Math.floor(Math.random() * 255);
        const g = Math.floor(Math.random() * 255);
        const b = Math.floor(Math.random() * 255);
        return `rgba(${r}, ${g}, ${b}, 0.6)`;
    });

    const chartCardHTML = `
        <div class="trending-card">
            <h3>Tỷ Lệ Tìm Kiếm Theo Danh Mục</h3>
            <div class="chart-container">
                <canvas id="categoryChart"></canvas>
            </div>
        </div>
    `;

    trendingGrid.insertAdjacentHTML('beforeend', chartCardHTML);

    const ctx = document.getElementById('categoryChart').getContext('2d');
    new Chart(ctx, {
        type: 'pie',
        data: {
            labels: labels,
            datasets: [{
                label: 'Số Lượng Câu Hỏi',
                data: questionCounts,
                backgroundColor: backgroundColors,
                borderColor: '#fff',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: {
                    position: 'top',
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            let label = context.label || '';
                            if (label) {
                                label += ': ';
                            }
                            if (context.parsed !== null) {
                                label += context.parsed;
                            }
                            return label;
                        }
                    }
                }
            }
        }
    });
}
