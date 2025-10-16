document.addEventListener('DOMContentLoaded', () => {
    const ROWS = 37;
    const COLS = 44;
    let SCALE = window.supmapDefaultScale || 1.0;
    const MIN_CELL_SIZE = 20;

    const tab = document.getElementById('supmap');
    if (!tab) return;
    const container = tab.querySelector('.supmap-container');
    if (!container) return;
    const canvas = container.querySelector('#supmapCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Grid stores an object with color and text for each cell
    let cellDataGrid = Array.from({ length: ROWS }, () => new Array(COLS).fill(null));

    /**
     * Processes map data, assigning colors and text based on item type.
     * @param {object} mapData The JSON object from map_data.json.
     */
    function processMapData(mapData) {
        cellDataGrid = Array.from({ length: ROWS }, () => new Array(COLS).fill(null));

        for (const id in mapData) {
            const item = mapData[id];
            if (!item || !item.positions || item.positions.length === 0) continue;

            let color, text;

            if (/^\d+$/.test(id)) { // Shelf (e.g., "001")
                const blockText = item.block || '';
                const descText = item.description || '';

                // Assign color based on description: 'B' gets silver, 'A' (and others) get blue.
                if (descText.toUpperCase().endsWith('B')) {
                    color = 'silver';
                } else {
                    color = 'blue';
                }

                // Color all cells for this shelf blue, without text initially
                item.positions.forEach(pos => {
                    const [r, c] = pos;
                    if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
                        cellDataGrid[r][c] = { color, text: null, id };
                    }
                });

                // Place "block" text in the 2nd box (index 1)
                if (item.positions.length > 1) {
                    const [block_r, block_c] = item.positions[1];
                    if (cellDataGrid[block_r] && cellDataGrid[block_r][block_c]) {
                        cellDataGrid[block_r][block_c].text = blockText;
                    }
                }

                // Place "description" text in the 4th box (index 3)
                if (item.positions.length > 3) {
                    const [desc_r, desc_c] = item.positions[3];
                    if (cellDataGrid[desc_r] && cellDataGrid[desc_r][desc_c]) {
                        cellDataGrid[desc_r][desc_c].text = descText;
                    }
                }

            } else { // For Devices and Entrances, label the first position
                if (/^L\d+/.test(id)) { // Device Location
                    color = 'green';
                    text = item.description || '';
                } else if (/^entrance/.test(id)) { // Entrance
                    color = 'red';
                    text = 'E';
                } else {
                    continue;
                }

                item.positions.forEach(pos => {
                    const [r, c] = pos;
                    if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
                        cellDataGrid[r][c] = { color, text, id };
                    }
                });
            }
        }
        resizeCanvas();
    }


    async function loadMapFromServer() {
        try {
            const response = await fetch('/datamap/map_data.json');
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            const data = await response.json();
            processMapData(data);
        } catch (error) {
            console.error("Could not load or process map data:", error);
            processMapData({});
        }
    }

    function computeCellSize() {
        const padding = 16;
        const containerWidth = container.clientWidth - padding;
        const containerHeight = container.clientHeight - padding;
        const effectiveWidth = containerWidth > 0 ? containerWidth : window.innerWidth * 0.8;
        const effectiveHeight = containerHeight > 0 ? containerHeight : window.innerHeight * 0.7;
        const cellWidth = Math.floor(effectiveWidth / COLS);
        const cellHeight = Math.floor(effectiveHeight / ROWS);
        const baseSize = Math.max(MIN_CELL_SIZE, Math.min(cellWidth, cellHeight));
        return Math.round(baseSize * SCALE);
    }

    function resizeCanvas() {
        const dpr = window.devicePixelRatio || 1;
        const cellSize = computeCellSize();
        const newWidth = COLS * cellSize;
        const newHeight = ROWS * cellSize;

        canvas.style.width = `${newWidth}px`;
        canvas.style.height = `${newHeight}px`;
        canvas.width = Math.round(newWidth * dpr);
        canvas.height = Math.round(newHeight * dpr);

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawGrid(cellSize);
    }

    /**
     * Draws the grid, border, and text labels on the canvas.
     * @param {number} cellSize The size of each cell to draw.
     */
    function drawGrid(cellSize) {
        if (!ctx) return;

        const totalWidth = COLS * cellSize;
        const totalHeight = ROWS * cellSize;

        // Set background to white
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, totalWidth, totalHeight);

        // --- Draw the colored cells ---
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const cellData = cellDataGrid[r][c];
                if (cellData) {
                    ctx.fillStyle = cellData.color;
                    ctx.fillRect(c * cellSize, r * cellSize, cellSize, cellSize);
                }
            }
        }

        // --- Draw the text on top ---
        const fontSize = Math.max(8, cellSize * 0.5); // Adjusted font size
        ctx.font = `bold ${fontSize}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'white'; // Text color

        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const cellData = cellDataGrid[r][c];
                // If this specific cell has text, draw it.
                if (cellData && cellData.text) {
                    const x = c * cellSize + cellSize / 2;
                    const y = r * cellSize + cellSize / 2;
                    // Use black text for silver background for better contrast
                    ctx.fillStyle = cellData.color === 'silver' ? 'black' : 'white';
                    ctx.fillText(cellData.text, x, y);
                }
            }
        }

        // --- Draw the black border (4 lines) ---
        ctx.strokeStyle = 'black';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, totalWidth - 2, totalHeight - 2);
    }

    function initSupmap() {
        loadMapFromServer();
    }

    // --- Event Listeners and Observers ---
    const resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(container);
    window.addEventListener('resize', resizeCanvas);

    document.addEventListener('click', (e) => {
        const navItem = e.target.closest('.nav-item');
        if (navItem && navItem.dataset.tab === 'supmap') {
            setTimeout(initSupmap, 50);
        }
    });

    // --- Global Utilities ---
    window.supmapSetScale = (newScale) => {
        const n = Number(newScale);
        if (!isNaN(n)) {
            SCALE = Math.max(0.2, Math.min(n, 5));
            resizeCanvas();
        }
    };

    // Initial call to draw the map.
    setTimeout(initSupmap, 200);
});