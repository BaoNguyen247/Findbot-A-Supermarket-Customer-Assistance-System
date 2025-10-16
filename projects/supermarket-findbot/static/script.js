// Global variables
window.PRODUCT_CATEGORIES = {};
window.products = [];
window.bots = [];

async function loadDataFromBucket() {
    try {
        const response = await fetch('http://localhost:5000/load_data', {
            headers: { 'X-API-Key': '3f8a2b1c9e4d5f6g7h8i9j0k1l2m3n4o' }
        });
        if (!response.ok) throw new Error('Failed to load data');
        const data = await response.json();
        
        window.products = data.products || [];
        window.bots = data.findbots || [];

        // Xây dựng PRODUCT_CATEGORIES
        window.PRODUCT_CATEGORIES = {};
        const uniqueCategories = [...new Set(data.products.map(p => p.category))];
        uniqueCategories.forEach(category => {
            const categoryProducts = data.products.filter(p => p.category === category);
            window.PRODUCT_CATEGORIES[category] = {
                name: category.charAt(0) + category.slice(1),
                key: category,
                shelf_id: parseInt(categoryProducts[0].vitri.slice(0, 2)), // Lấy hai chữ số đầu
                positions: categoryProducts.map(p => {
                    const row = p.vitri.charCodeAt(2) - 65; // Lấy ký tự thứ ba (A=0, B=1,...)
                    const col = parseInt(p.vitri.slice(0, 2)) - 1; // Lấy hai chữ số đầu
                    return [row, col];
                }),
                color: [Math.random() * 255, Math.random() * 255, Math.random() * 255],
                description: `Kệ cho ${category}`
            };
        });
        // const response2 = await fetch('http://localhost:5000/generate_product_trends_csv', {
        //     headers: { 'X-API-Key': '3f8a2b1c9e4d5f6g7h8i9j0k1l2m3n4o' }
        // });
        // Cập nhật UI
        if (window.ChartsSystem) {
            window.ChartsSystem.prepareData();
            window.ChartsSystem.refreshCharts();
        }
        if (window.SupermarketMap) {
            window.SupermarketMap.updateMapData();
            window.SupermarketMap.draw();
        }
        if (window.findBotManager) {
            window.findBotManager.bots = window.bots;
            window.findBotManager.updateBotStats();
            window.findBotManager.renderBotList();
        }

        // Cập nhật các thành phần khác
        updateDashboard();
        renderProductsTable();
        populateFilters();
    } catch (error) {
        console.error('Error loading data from bucket:', error);
        Swal.fire('Error', 'Không tải được dữ liệu từ Appwrite', 'error');
    }
}

async function loadDataFromLocal() {
    try {
        const response = await fetch('/get_sanpham', {
            headers: { 'X-API-Key': '3f8a2b1c9e4d5f6g7h8i9j0k1l2m3n4o' }
        });
        if (!response.ok) throw new Error('Failed to load data');
        const data = await response.json();
        
        window.products = data.products || [];
        window.bots = data.findbots || [];

        // Xây dựng PRODUCT_CATEGORIES
        window.PRODUCT_CATEGORIES = {};
        const uniqueCategories = [...new Set(data.products.map(p => p.category))];
        uniqueCategories.forEach(category => {
            const categoryProducts = data.products.filter(p => p.category === category);
            window.PRODUCT_CATEGORIES[category] = {
                name: category.charAt(0) + category.slice(1),
                key: category,
                shelf_id: parseInt(categoryProducts[0].vitri.slice(0, 2)), // Lấy hai chữ số đầu
                positions: categoryProducts.map(p => {
                    const row = p.vitri.charCodeAt(2) - 65; // Lấy ký tự thứ ba (A=0, B=1,...)
                    const col = parseInt(p.vitri.slice(0, 2)) - 1; // Lấy hai chữ số đầu
                    return [row, col];
                }),
                color: [Math.random() * 255, Math.random() * 255, Math.random() * 255],
                description: `Kệ cho ${category}`
            };
        });

        // Cập nhật UI
        if (window.ChartsSystem) {
            window.ChartsSystem.prepareData();
            window.ChartsSystem.refreshCharts();
        }
        if (window.SupermarketMap) {
            window.SupermarketMap.updateMapData();
            window.SupermarketMap.draw();
        }
        if (window.findBotManager) {
            window.findBotManager.bots = window.bots;
            window.findBotManager.updateBotStats();
            window.findBotManager.renderBotList();
        }

        // Cập nhật các thành phần khác
        updateDashboard();
        renderProductsTable();
        populateFilters();
    } catch (error) {
        console.error('Error loading data from bucket:', error);
        Swal.fire('Error', 'Không tải được dữ liệu từ Appwrite', 'error');
    }
}


// DOM Elements
const navItems = document.querySelectorAll(".nav-item");
const tabContents = document.querySelectorAll(".tab-content");
const pageTitle = document.querySelector(".page-title");
const menuToggle = document.querySelector(".menu-toggle");
const sidebar = document.querySelector(".sidebar");
const productModal = document.getElementById("productModal");
const addProductBtn = document.getElementById("addProductBtn");
const modalClose = document.querySelector(".modal-close");
const cancelBtn = document.getElementById("cancelBtn");
const saveBtn = document.getElementById("saveBtn");
const productForm = document.getElementById("productForm");

// Initialize Search Tab Button Event Listeners
function initializeSearchTabButtons() {
    console.log('Initializing search tab buttons...');
    
    // Remove existing listeners first (if any)
    const saveBtn = document.getElementById('saveDatabase');
    const updateBtn = document.getElementById('updateDatabaseBtn');
    const versionBtn = document.getElementById('updateVersionBtn');
    
    if (saveBtn) {
        saveBtn.replaceWith(saveBtn.cloneNode(true));
        document.getElementById('saveDatabase').addEventListener('click', async () => {
            console.log('saveDatabase button clicked!');
            try {
                Swal.fire({
                    title: 'Đang lưu dữ liệu...',
                    allowOutsideClick: false,
                    didOpen: () => Swal.showLoading()
                });
                
                const response = await fetch('/save_database', {
                    method: 'POST',
                    headers: { 'X-API-Key': '3f8a2b1c9e4d5f6g7h8i9j0k1l2m3n4o' }
                });
                const result = await response.json();
                
                Swal.close();
                if (response.ok && result.success) {
                    Swal.fire('Thành công', result.message, 'success');
                } else {
                    Swal.fire('Lỗi', result.error || 'Không thể lưu dữ liệu.', 'error');
                }
            } catch (error) {
                Swal.close();
                Swal.fire('Lỗi', 'Không thể kết nối đến server.', 'error');
            }
        });
    }
    
    if (updateBtn) {
        updateBtn.replaceWith(updateBtn.cloneNode(true));
        document.getElementById('updateDatabaseBtn').addEventListener('click', async () => {
            console.log('updateDatabaseBtn button clicked!');
            try {
                Swal.fire({
                    title: 'Đang cập nhật dữ liệu...',
                    allowOutsideClick: false,
                    didOpen: () => Swal.showLoading()
                });
                
                // Create AbortController with 5 minute timeout
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 300000); // 5 minutes
                
                const response = await fetch('/update_database', {
                    method: 'POST',
                    headers: { 'X-API-Key': '3f8a2b1c9e4d5f6g7h8i9j0k1l2m3n4o' },
                    signal: controller.signal
                });
                
                clearTimeout(timeoutId);
                const result = await response.json();
                
                Swal.close();
                if (response.ok && result.status === 'completed') {
                    const success_count = result.success_count || 0;
                    const total_count = result.success_count + result.error_count || 0;
                    const message = `Đã cập nhật thành công ${success_count}/${total_count} thiết bị.`;
                    
                    Swal.fire({
                        icon: success_count > 0 ? 'success' : 'warning',
                        title: 'Kết quả cập nhật',
                        html: message,
                        confirmButtonText: 'Đóng'
                    });
                } else if (response.status === 404 && result.error) {
                    Swal.fire('Thông báo', result.error, 'warning');
                } else {
                    Swal.fire('Lỗi', result.error || 'Không thể cập nhật dữ liệu.', 'error');
                }
            } catch (error) {
                Swal.close();
                if (error.name === 'AbortError') {
                    Swal.fire('Timeout', 'Yêu cầu cập nhật dữ liệu đã hết thời gian chờ (5 phút). Vui lòng thử lại.', 'warning');
                } else {
                    Swal.fire('Lỗi', 'Không thể kết nối đến server.', 'error');
                }
            }
        });
    }
    
    if (versionBtn) {
        versionBtn.replaceWith(versionBtn.cloneNode(true));
        document.getElementById('updateVersionBtn').addEventListener('click', async () => {
            console.log('updateVersionBtn button clicked!');
            try {
                Swal.fire({
                    title: 'Đang cập nhật phiên bản...',
                    allowOutsideClick: false,
                    didOpen: () => Swal.showLoading()
                });
                
                const response = await fetch('/update_version', {
                    method: 'POST',
                    headers: { 'X-API-Key': '3f8a2b1c9e4d5f6g7h8i9j0k1l2m3n4o' }
                });
                const result = await response.json();
                
                Swal.close();
                if (response.ok && result.success) {
                    Swal.fire('Thành công', result.message, 'success');
                } else {
                    Swal.fire('Lỗi', result.error || 'Không thể cập nhật phiên bản.', 'error');
                }
            } catch (error) {
                Swal.close();
                Swal.fire('Lỗi', 'Không thể kết nối đến server.', 'error');
            }
        });
    }
    
    console.log('Search tab buttons initialized successfully!');
}

// Initialize App
document.addEventListener("DOMContentLoaded", async () => {
    await loadDataFromBucket(); // Load data on startup
    initializeApp();
    setupEventListeners();
    updateDashboard();
    renderProductsTable();
    initializeMap();
    populateFilters();
    setupSearch();

    // Auto-reload data every 1 minute (60 seconds)
    setInterval(loadDataFromLocal, 60000);

});

// App Initialization
function initializeApp() {
    showTab("dashboard");

    const darkModeToggle = document.getElementById("darkModeToggle");
    if (darkModeToggle) {
        darkModeToggle.addEventListener("change", toggleDarkMode);
    }

    if (typeof authSystem !== "undefined") {
        authSystem.checkAuthStatus();
    }

    if (typeof enhancedMapSystem !== "undefined") {
        enhancedMapSystem.createEnhancedLegend();
    }
}

// Event Listeners Setup
function setupEventListeners() {
    navItems.forEach((item) => {
        item.addEventListener("click", () => {
            const tabName = item.dataset.tab;
            showTab(tabName);
        });
    });

    if (menuToggle) {
        menuToggle.addEventListener("click", () => {
            sidebar.classList.toggle("active");
        });
    }

    if (addProductBtn) addProductBtn.addEventListener("click", () => openProductModal());
    if (modalClose) modalClose.addEventListener("click", () => closeProductModal());
    if (cancelBtn) cancelBtn.addEventListener("click", () => closeProductModal());
    if (saveBtn) saveBtn.addEventListener("click", () => saveProduct(currentEditingProduct));

    const globalSearch = document.getElementById("globalSearch");
    if (globalSearch) {
        globalSearch.addEventListener("input", handleGlobalSearch);
    }

    const categoryFilter = document.getElementById("categoryFilter");
    const shelfFilter = document.getElementById("shelfFilter");
    const productSearch = document.getElementById("productSearch");

    if (categoryFilter) categoryFilter.addEventListener("change", filterProducts);
    if (shelfFilter) shelfFilter.addEventListener("change", filterProducts);
    if (productSearch) productSearch.addEventListener("input", filterProducts);

    const advancedSearchBtn = document.getElementById("advancedSearchBtn");
    if (advancedSearchBtn) {
        advancedSearchBtn.addEventListener("click", performAdvancedSearch);
    }

    const resetMapBtn = document.getElementById("resetMapBtn");
    const toggleGridBtn = document.getElementById("toggleGridBtn");

    if (resetMapBtn) resetMapBtn.addEventListener("click", resetMap);
    if (toggleGridBtn) toggleGridBtn.addEventListener("click", toggleGrid);

    const sortSelect = document.getElementById("sortResults");
    if (sortSelect) {
        sortSelect.addEventListener("change", (e) => sortResults(e.target.value));
    }

    const sortOptionSelect = document.getElementById("sortOption");
    if (sortOptionSelect) {
        sortOptionSelect.addEventListener("change", (e) => {
            const value = e.target.value;
            let sortKey = "";
            switch (value) {
                case "name": sortKey = "name"; break;
                case "name-desc": sortKey = "name-desc"; break;
                default: sortKey = "";
            }
            if (sortKey) sortResults(sortKey);
        });
    }
}

// Tab Navigation
function showTab(tabName) {
    navItems.forEach((item) => {
        item.classList.remove("active");
        if (item.dataset.tab === tabName) {
            item.classList.add("active");
        }
    });

    tabContents.forEach((content) => {
        content.classList.remove("active");
        if (content.id === tabName) {
            content.classList.add("active");
        }
    });

    const titles = {
        dashboard: "Dashboard",
        products: "Quản Lý Sản Phẩm",
        map: "Bản Đồ Siêu Thị",
        search: "Sao Lưu & Cập Nhật",
        analytics: "Thống Kê",
        findbots: "Quản Lý FindBot",
        settings: "Xu Hướng Tìm Kiếm",
    };
    if (pageTitle) pageTitle.textContent = titles[tabName] || "Dashboard";

    if (tabName === "map") {
        setTimeout(() => initializeMap(), 100);
    } else if (tabName === "analytics") {
        setTimeout(() => initializeCharts(), 100);
    } else if (tabName === "search") {
        setTimeout(() => initializeSearchTabButtons(), 100);
    } else if (tabName === "findbots") {
        setTimeout(() => {
            if (typeof findBotSystem !== "undefined") findBotSystem.refresh();
        }, 100);
    }
}

// Dashboard Update
function updateDashboard() {
    const totalProductsEl = document.getElementById("totalProducts");
    const totalCategoriesEl = document.getElementById("totalCategories");
    const totalShelvesEl = document.getElementById("totalShelves");
    const occupancyRateEl = document.getElementById("occupancyRate");

    if (totalProductsEl) totalProductsEl.textContent = window.products.length;
    if (totalCategoriesEl) totalCategoriesEl.textContent = Object.keys(window.PRODUCT_CATEGORIES).length;
    if (totalShelvesEl) totalShelvesEl.textContent = Object.keys(window.PRODUCT_CATEGORIES).length;

    const occupancyRate = 100; // Đặt mặc định 100% vì không có quantity
    if (occupancyRateEl) occupancyRateEl.textContent = occupancyRate + "%";

    updatePopularCategories();
    updateRecentActivity();
}

function updatePopularCategories() {
    const categoryCount = {};
    window.products.forEach((product) => {
        categoryCount[product.category] = (categoryCount[product.category] || 0) + 1;
    });

    const sortedCategories = Object.entries(categoryCount)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 5);

    const container = document.getElementById("popularCategories");
    if (container) {
        container.innerHTML = sortedCategories
            .map(([categoryKey, count]) => {
                const category = window.PRODUCT_CATEGORIES[categoryKey];
                return `
                    <div class="category-item" style="display: flex; justify-content: space-between; padding: 0.5rem 0; border-bottom: 1px solid #f3f4f6;">
                        <span>${category ? category.name : categoryKey}</span>
                        <span style="font-weight: 600; color: #667eea;">${count}</span>
                    </div>
                `;
            })
            .join("");
    }
}

function updateRecentActivity() {
    const activities = [
        { action: "Thêm sản phẩm", item: window.products[0]?.tensp || "Sản phẩm mới", time: "2 phút trước" },
        { action: "Cập nhật kho", item: window.products[1]?.tensp || "Sản phẩm", time: "15 phút trước" },
        { action: "Xóa sản phẩm", item: "Nước ngọt Coca Cola", time: "1 giờ trước" },
        { action: "Thêm danh mục", item: "Đồ uống năng lượng", time: "2 giờ trước" },
    ];

    const container = document.getElementById("recentActivity");
    if (container) {
        container.innerHTML = activities
            .map(
                (activity) => `
                    <div class="activity-item" style="display: flex; justify-content: space-between; padding: 0.5rem 0; border-bottom: 1px solid #f3f4f6;">
                        <div>
                            <div style="font-weight: 500;">${activity.action}</div>
                            <div style="font-size: 0.875rem; color: #64748b;">${activity.item}</div>
                        </div>
                        <div style="font-size: 0.75rem; color: #64748b;">${activity.time}</div>
                    </div>
                `,
            )
            .join("");
    }
}

// Products Table Rendering
function renderProductsTable() {
    const tbody = document.getElementById("productsTableBody");
    if (!tbody) return;

    tbody.innerHTML = window.products
        .map((product) => {
            const category = window.PRODUCT_CATEGORIES[product.category];

            return `
                <tr>
                    <td>${product.stt || 1}</td>
                    <td>${product.tensp || "N/A"}</td>
                    <td>${category ? category.name : product.category}</td>
                    <td>Kệ ${category ? category.shelf_id : "N/A"}</td>
                    <td>${product.vitri || "N/A"}</td>
                    <td>
                        <div class="action-buttons">
                            <button class="action-btn edit" onclick="editProduct(${product.stt})" title="Sửa">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button class="action-btn delete" onclick="deleteProduct(${product.stt})" title="Xóa">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        })
        .join("");

    if (typeof window.ChartsSystem !== "undefined") {
        window.ChartsSystem.updateCharts();
    }

    if (typeof window.enhancedMapSystem !== "undefined") {
        window.enhancedMapSystem.updateLegendProductCounts();
    }
}

// Filters Population
function populateFilters() {
    const categorySelects = [
        document.getElementById("categoryFilter"),
        document.getElementById("productCategory"),
        document.getElementById("advancedCategory"),
    ];

    const staticCategories = [
        'banhkeo', 'aoquan', 'dogiadung', 'botgiat', 'ca', 'caphe', 'raucu', 'chaxucxich', 'congcu', 'dau', 'giaydep',
        'dochoi', 'dohop', 'douong', 'gao', 'giavi', 'migoi', 'mypham', 'phukien', 'sach', 'sua', 'thit', 'traicay', 'trangsuc', 'trung', 'xabong'
    ];

    categorySelects.forEach((select) => {
        if (select) {
            const isMultiple = select.hasAttribute("multiple");
            if (!isMultiple) {
                select.innerHTML = '<option value="">Tất cả danh mục</option>';
            } else {
                select.innerHTML = "";
            }
            staticCategories.forEach(cat => {
                const option = document.createElement("option");
                option.value = cat;
                option.textContent = cat;
                select.appendChild(option);
            });
        }
    });

    const shelfFilter = document.getElementById("shelfFilter");
    if (shelfFilter) {
        shelfFilter.innerHTML = '<option value="">Tất cả kệ</option>';
        const uniqueShelves = [...new Set(window.products.map(p => parseInt(p.vitri.slice(0, 2))))];
        uniqueShelves.sort((a, b) => a - b);
        uniqueShelves.forEach(shelf => {
            const option = document.createElement("option");
            option.value = shelf;
            option.textContent = `Kệ ${shelf}`;
            shelfFilter.appendChild(option);
        });
    }
}

// Product Filtering
function filterProducts() {
    const categoryFilter = document.getElementById("categoryFilter");
    const shelfFilter = document.getElementById("shelfFilter");
    const productSearch = document.getElementById("productSearch");

    if (!categoryFilter || !shelfFilter || !productSearch) return;

    const categoryValue = categoryFilter.value;
    const shelfValue = shelfFilter.value;
    const searchTerm = productSearch.value.toLowerCase();

    const filteredProducts = window.products.filter((product) => {
        const category = window.PRODUCT_CATEGORIES[product.category];
        const matchesCategory = !categoryValue || product.category === categoryValue;
        const matchesShelf = !shelfValue || (parseInt(product.vitri.slice(0, 2)) === parseInt(shelfValue));
        const matchesSearch = !searchTerm || product.tensp.toLowerCase().includes(searchTerm);

        return matchesCategory && matchesShelf && matchesSearch;
    });

    const tbody = document.getElementById("productsTableBody");
    if (!tbody) return;

    tbody.innerHTML = filteredProducts
        .map((product) => {
            const category = window.PRODUCT_CATEGORIES[product.category];

            return `
                <tr>
                    <td>${product.stt || 1}</td>
                    <td>${product.tensp || "N/A"}</td>
                    <td>${category ? category.name : product.category}</td>
                    <td>Kệ ${category ? category.shelf_id : "N/A"}</td>
                    <td>${product.vitri || "N/A"}</td>
                    <td>
                        <div class="action-buttons">
                            <button class="action-btn edit" onclick="editProduct(${product.stt})" title="Sửa">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button class="action-btn delete" onclick="deleteProduct(${product.stt})" title="Xóa">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        })
        .join("");
}

// Product Modal Management
let currentEditingProduct = null;

function openProductModal(product = null) {
    currentEditingProduct = product;
    const modal = document.getElementById("productModal");
    const modalTitle = document.getElementById("modalTitle");
    const form = document.getElementById("productForm");

    if (!modal || !modalTitle || !form) return;

    const productCategory = document.getElementById("productCategory");
    const productPosition = document.getElementById("productPosition");

    const staticCategories = [
        'banhkeo', 'aoquan', 'dogiadung', 'botgiat', 'ca', 'caphe', 'raucu', 'chaxucxich', 'congcu', 'dau', 'giaydep',
        'dochoi', 'dohop', 'douong', 'gao', 'giavi', 'migoi', 'mypham', 'phukien', 'sach', 'sua', 'thit', 'traicay', 'trangsuc', 'trung', 'xabong'
    ];

    if (productCategory && productCategory.options.length === 0) {
        productCategory.innerHTML = ""; // Clear old options
        staticCategories.forEach(cat => {
            const opt = document.createElement("option");
            opt.value = cat;
            opt.textContent = cat;
            productCategory.appendChild(opt);
        });
    }

    if (productPosition && productPosition.options.length === 0) {
        const positions = [];
        for (let shelf = 1; shelf <= 20; shelf++) {
            const shelfStr = shelf.toString().padStart(2, '0'); // Add leading zero
            positions.push(`${shelfStr}A`, `${shelfStr}B`);
        }
        positions.forEach(pos => {
            const opt = document.createElement("option");
            opt.value = pos;
            opt.textContent = pos;
            productPosition.appendChild(opt);
        });
    }

    if (product) {
        modalTitle.textContent = "Sửa Sản Phẩm";
        form.reset();
        document.getElementById("productName").value = product.tensp || "";
        productCategory.value = product.category || "";
        productPosition.value = product.vitri || "";
    } else {
        modalTitle.textContent = "Thêm Sản Phẩm";
        form.reset();
        productPosition.value = "";
    }

    modal.classList.add("active");
}

function closeProductModal() {
    const modal = document.getElementById("productModal");
    if (modal) {
        modal.classList.remove("active");
    }
    currentEditingProduct = null;
}

// Product CRUD Operations
async function saveProduct(currentEditingProduct) {
    const name = document.getElementById("productName").value.trim();
    const category = document.getElementById("productCategory").value.toLowerCase();
    const position = document.getElementById("productPosition").value;

    if (!name || !category || !position) {
        Swal.fire({ icon: "error", title: "Thiếu thông tin", text: "Vui lòng điền đầy đủ!" });
        return;
    }

    const productData = {
        stt: currentEditingProduct.stt,
        tensp: name,
        category: category,
        vitri: position,
    };

    try {
        const url = currentEditingProduct
            ? `/update_product/${currentEditingProduct.stt}`
            : "/add_product";
        const method = currentEditingProduct ? "PUT" : "POST";

        const response = await fetch(url, {
            method: method,
            headers: { "Content-Type": "application/json", 'X-API-Key': '3f8a2b1c9e4d5f6g7h8i9j0k1l2m3n4o' },
            body: JSON.stringify(productData),
        });

        if (!response.ok) throw new Error("Failed to save product");

        await loadDataFromLocal(); // Reload data after save
        renderProductsTable();
        updateDashboard();
        if (window.ChartsSystem) {
            window.ChartsSystem.prepareData();
            window.ChartsSystem.refreshCharts();
        }
        closeProductModal();

        Swal.fire({
            icon: "success",
            title: currentEditingProduct ? "Đã cập nhật sản phẩm" : "Đã thêm sản phẩm",
        });
    } catch (error) {
        console.error("Error saving product:", error);
        Swal.fire({ icon: "error", title: "Lỗi", text: "Không thể lưu sản phẩm!" });
    }
}

function editProduct(stt) {

    const product = window.products.find((p) => p.stt === stt);
    if (product) {
        openProductModal(product);
    }
}

async function deleteProduct(stt) {
    Swal.fire({
        icon: "warning",
        title: "Xóa sản phẩm?",
        text: "Thao tác này không thể hoàn tác!",
        showCancelButton: true,
        confirmButtonText: "Xóa",
        cancelButtonText: "Hủy",
        confirmButtonColor: "#ef4444",
    }).then(async (res) => {
        if (res.isConfirmed) {
            try {
                const response = await fetch(`/delete_product/${stt}`, {
                    method: "DELETE",
                    headers: { 'X-API-Key': '3f8a2b1c9e4d5f6g7h8i9j0k1l2m3n4o' }
                });
                if (!response.ok) throw new Error("Failed to delete product");

                await loadDataFromLocal(); // Reload data after delete
                renderProductsTable();
                updateDashboard();
                if (window.ChartsSystem) {
                    window.ChartsSystem.prepareData();
                    window.ChartsSystem.refreshCharts();
                }
                Swal.fire({ icon: "success", title: "Đã xóa sản phẩm" });
            } catch (error) {
                console.error("Error deleting product:", error);
                Swal.fire({ icon: "error", title: "Lỗi", text: "Không thể xóa sản phẩm!" });
            }
        }
    });
}

// Search and Filtering
function handleGlobalSearch(event) {
    const searchTerm = event.target.value.toLowerCase();
    if (searchTerm.length < 2) return;

    const results = window.products.filter(
        (product) =>
            product.tensp.toLowerCase().includes(searchTerm) ||
            window.PRODUCT_CATEGORIES[product.category]?.name.toLowerCase().includes(searchTerm),
    );

    console.log("Search results:", results);
}

async function performAdvancedSearch() {
    const advancedProductName = document.getElementById("advancedProductName");
    const advancedCategory = document.getElementById("advancedCategory");

    if (!advancedProductName || !advancedCategory) return;

    const name = advancedProductName.value.toLowerCase();
    const categories = Array.from(advancedCategory.selectedOptions).map((o) => o.value);

    const results = window.products.filter((product) => {
        const matchesName = !name || product.tensp.toLowerCase().includes(name);
        const matchesCategory = categories.length === 0 || categories.includes(product.category);

        return matchesName && matchesCategory;
    });

    displaySearchResults(results);
}

function displaySearchResults(results) {
    const container = document.getElementById("searchResults");
    if (!container) return;

    if (results.length === 0) {
        container.innerHTML = "<p>Không tìm thấy sản phẩm nào phù hợp.</p>";
        return;
    }

    container.innerHTML = `
        <h3>Kết quả tìm kiếm (${results.length} sản phẩm)</h3>
        <div class="search-results-grid">
            ${results
                .map((product) => {
                    const category = window.PRODUCT_CATEGORIES[product.category];
                    return `
                        <div class="search-result-card" style="background: white; padding: 1rem; border-radius: 0.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
                            <h4>${product.tensp}</h4>
                            <p><strong>Danh mục:</strong> ${category ? category.name : product.category}</p>
                            <p><strong>Vị trí:</strong> ${product.vitri || "N/A"}</p>
                        </div>
                    `;
                })
                .join("")}
        </div>
    `;
}

// Map Rendering
function initializeMap() {
    if (typeof window.enhancedMapSystem !== "undefined") {
        window.enhancedMapSystem.render();
        window.enhancedMapSystem.createEnhancedLegend();
    } else {
        const canvas = document.getElementById("supermarketMap");
        if (!canvas) return;

        const ctx = canvas.getContext("2d");
        const cellSize = 20;
        const mapWidth = 99; // Tối đa 99 kệ (01 đến 99)
        const mapHeight = 2;  // Chỉ có A, B

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        ctx.strokeStyle = "#e2e8f0";
        ctx.lineWidth = 1;

        for (let x = 0; x <= mapWidth; x++) {
            ctx.beginPath();
            ctx.moveTo(x * cellSize, 0);
            ctx.lineTo(x * cellSize, mapHeight * cellSize);
            ctx.stroke();
        }

        for (let y = 0; y <= mapHeight; y++) {
            ctx.beginPath();
            ctx.moveTo(0, y * cellSize);
            ctx.lineTo(mapWidth * cellSize, y * cellSize);
            ctx.stroke();
        }

        Object.entries(window.PRODUCT_CATEGORIES).forEach(([key, category]) => {
            const [r, g, b] = category.color;
            ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;

            category.positions.forEach(([row, col]) => {
                ctx.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
            });
        });

        createMapLegend();
        canvas.addEventListener("click", handleMapClick);
    }
}

function createMapLegend() {
    const legendContainer = document.getElementById("mapLegend");
    if (!legendContainer) return;

    legendContainer.innerHTML = Object.entries(window.PRODUCT_CATEGORIES)
        .map(([key, category]) => {
            const [r, g, b] = category.color;
            return `
                <div class="legend-item">
                    <div class="legend-color" style="background-color: rgb(${r}, ${g}, ${b});"></div>
                    <div>
                        <div style="font-weight: 500;">${category.name}</div>
                        <div style="font-size: 0.75rem; color: #64748b;">Kệ ${category.shelf_id}</div>
                    </div>
                </div>
            `;
        })
        .join("");
}

function handleMapClick(event) {
    const canvas = event.target;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    const cellSize = 20;
    const col = Math.floor(x / cellSize);
    const row = Math.floor(y / cellSize);

    const category = Object.entries(window.PRODUCT_CATEGORIES).find(([key, cat]) =>
        cat.positions.some(([r, c]) => r === row && c === col),
    );

    if (category) {
        const [key, cat] = category;
        const shelfNum = (col + 1).toString().padStart(2, '0');
        alert(`Vị trí: Kệ ${shelfNum}${String.fromCharCode(row + 65)}\nDanh mục: ${cat.name}\nKệ: ${cat.shelf_id}\nMô tả: ${cat.description}`);
    }
}

function resetMap() {
    initializeMap();
}

function toggleGrid() {
    console.log("Toggle grid functionality");
}

// Charts and Utilities
function initializeCharts() {
    if (typeof window.ChartsSystem !== "undefined") {
        window.ChartsSystem.initializeAllCharts();
    }
}

function toggleDarkMode() {
    document.body.classList.toggle("dark-mode");
    localStorage.setItem("darkMode", document.body.classList.contains("dark-mode"));
}

function formatCurrency(amount) {
    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND",
    }).format(amount);
}

function setupSearch() {
    const searchInputs = document.querySelectorAll('input[type="text"]');
    searchInputs.forEach((input) => {
        if (input.placeholder && input.placeholder.includes("Tìm kiếm")) {
            input.addEventListener(
                "input",
                debounce(function () {
                    console.log("Searching for:", this.value);
                }, 300),
            );
        }
    });
}

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// Sorting
function sortResults(sortBy) {
    if (window.products.length === 0) return;

    const sortedProducts = [...window.products].sort((a, b) => {
        switch (sortBy) {
            case "name": return a.tensp.localeCompare(b.tensp);
            case "name-desc": return b.tensp.localeCompare(a.tensp);
            default: return 0;
        }
    });

    renderProductsTable(sortedProducts);
}

// Debug: Check if buttons exist when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    console.log('DOM loaded, checking buttons...');
    const saveDb = document.getElementById('saveDatabase');
    const updateDb = document.getElementById('updateDatabaseBtn');
    const updateMap = document.getElementById('updateMapDeviceBtn');
    const updateVer = document.getElementById('updateVersionBtn');
    
    console.log('saveDatabase button:', saveDb);
    console.log('updateDatabaseBtn button:', updateDb);
    console.log('updateMapDeviceBtn button:', updateMap);
    console.log('updateVersionBtn button:', updateVer);
});