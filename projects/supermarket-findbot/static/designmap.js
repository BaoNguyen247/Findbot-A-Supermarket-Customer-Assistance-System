
// Initialize the canvas and context
let canvas, ctx;
let isDragging = false;
let startX, startY;
let offsetX = 0;
let offsetY = 0;

// Map dimensions (44 columns x 37 rows)
const CELL_SIZE = 20; // Size of each cell in pixels
const GRID_COLS = 44;
const GRID_ROWS = 37;
const mapWidth = GRID_COLS * CELL_SIZE;
const mapHeight = GRID_ROWS * CELL_SIZE;

// Store shelves data, selected shelf and placed shelves
let shelvesData = {};
let selectedShelf = null;
let selectedBlock = null; // Store selected block (both A and B shelves)
let placedShelves = [];

// Global counter for Flocation numbers
let flocationCounter = 1;
let dragPreview = null; // Store drag preview position
let previewRotation = 0; // Store preview rotation state
let isDraggingEntrance = false; // Track if we're dragging an entrance
let isDraggingFlocation = false; // Track if we're dragging a flocation

// Initialize shelves grid
function loadShelvesData() {
    const shelfList = document.getElementById('shelfList');
    if (!shelfList) return;
    
    // Clear any existing data
    shelvesData = {};
    
    // Create the grid
    renderShelfTemplates();
}

// Render shelf templates in the sidebar with 4x4 grid model
function renderShelfTemplates() {
    const shelfList = document.getElementById('shelfList');
    if (!shelfList) return;

    shelfList.innerHTML = '';
    
    // Create model shelf template
    const shelfTemplate = document.createElement('div');
    shelfTemplate.className = 'shelf-template';
    shelfTemplate.draggable = true;
    shelfTemplate.dataset.shelfId = 'model-shelf';
    
    shelfTemplate.innerHTML = `
        <div class="shelf-header">
            <i class="fas fa-grip-vertical"></i>
            <span class="shelf-id">Kệ Hàng Trong Siêu Thị</span>
        </div>
        <div class="shelf-grid">
            ${Array.from({length: 16}, (_, i) => {
                const row = Math.floor(i / 4) + 1;
                const col = (i % 4) + 1;
                return `<div class="grid-cell">${row}-${col}</div>`;
            }).join('')}
        </div>
        <div class="shelf-positions">16 vị trí (4x4)</div>
    `;
    
    shelfTemplate.addEventListener('dragstart', handleTemplateDragStart);
    shelfTemplate.addEventListener('dragend', handleTemplateDragEnd);
    
    shelfList.appendChild(shelfTemplate);
    
    // Create entrance template
    const entranceTemplate = document.createElement('div');
    entranceTemplate.className = 'entrance-template';
    entranceTemplate.draggable = true;
    entranceTemplate.dataset.entranceId = 'entrance';
    
    entranceTemplate.innerHTML = `
        <div class="shelf-header">
            <i class="fas fa-door-open"></i>
            <span class="shelf-id">Lối Vào Siêu Thị</span>
        </div>
        <div class="entrance-grid" style="display: flex; justify-content: center; align-items: center; gap: 12px; margin: 12px 0;">
            ${Array.from({length: 3}, (_, i) => {
                return `<div class="grid-cell entrance-cell" style="width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; background: #e6f4ea; border-radius: 8px; font-weight: bold; font-size: 1.2rem;">${i + 1}</div>`;
            }).join('')}
        </div>
        <div class="shelf-positions">3 vị trí (1x3)</div>
    `;
    
    entranceTemplate.addEventListener('dragstart', handleEntranceDragStart);
    entranceTemplate.addEventListener('dragend', handleTemplateDragEnd);
    
    shelfList.appendChild(entranceTemplate);
    
    // Create Flocation template
    const flocationTemplate = document.createElement('div');
    flocationTemplate.className = 'flocation-template';
    flocationTemplate.draggable = true;
    flocationTemplate.dataset.flocationId = 'flocation';
    
    flocationTemplate.innerHTML = `
        <div class="shelf-header">
            <i class="fas fa-map-marker-alt"></i>
            <span class="shelf-id">Vị Trí Đặc Biệt</span>
        </div>
        <div class="flocation-grid">
            <div class="grid-cell flocation-cell">${flocationCounter}</div>
        </div>
        <div class="shelf-positions">1 vị trí (1x1)</div>
    `;
    
    flocationTemplate.addEventListener('dragstart', handleFlocationDragStart);
    flocationTemplate.addEventListener('dragend', handleTemplateDragEnd);
    
    shelfList.appendChild(flocationTemplate);
}

// Initialize the map design functionality
function initializeDesignMap() {
    canvas = document.getElementById('designMap');
    if (!canvas) {
        console.error('Canvas element not found');
        return;
    }

    ctx = canvas.getContext('2d');
    
    // Set canvas size
    canvas.width = mapWidth;
    canvas.height = mapHeight;

    // Add event listeners for pan functionality
    canvas.addEventListener('mousedown', startDragging);
    canvas.addEventListener('mousemove', drag);
    canvas.addEventListener('mouseup', stopDragging);

    // Add drag and drop event listeners
    canvas.addEventListener('dragover', handleDragOver);
    canvas.addEventListener('drop', handleDrop);
    canvas.addEventListener('dragleave', handleDragLeave);
    canvas.addEventListener('click', handleCanvasClick);

    // Initial draw
    drawMap();
}

function handleDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    
    // Calculate preview position with proper scaling
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;   // Canvas actual width / displayed width
    const scaleY = canvas.height / rect.height; // Canvas actual height / displayed height
    
    const x = (e.clientX - rect.left) * scaleX - offsetX;
    const y = (e.clientY - rect.top) * scaleY - offsetY;

    // Snap to grid
    const col = Math.floor(x / CELL_SIZE);
    const row = Math.floor(y / CELL_SIZE);
    
    // Use flags to determine what we're dragging
    const isEntrance = isDraggingEntrance;
    const isFlocation = isDraggingFlocation;
    
    // Determine dimensions based on item type and rotation
    let width, height, colCheck, rowCheck;
    if (isFlocation) {
        // Flocation is always 1x1
        width = CELL_SIZE * 1;  // 1 column
        height = CELL_SIZE * 1; // 1 row
        colCheck = GRID_COLS - 1;
        rowCheck = GRID_ROWS - 1;
    } else if (isEntrance) {
        // Entrance is 1x3 (1 row, 3 columns) when horizontal
        if (previewRotation % 180 === 0) {
            width = CELL_SIZE * 3;  // 3 columns
            height = CELL_SIZE * 1; // 1 row
            colCheck = GRID_COLS - 3;
            rowCheck = GRID_ROWS - 1;
        } else {
            // When rotated: 3x1 (3 rows, 1 column)
            width = CELL_SIZE * 1;  // 1 column  
            height = CELL_SIZE * 3; // 3 rows
            colCheck = GRID_COLS - 1;
            rowCheck = GRID_ROWS - 3;
        }
    } else {
        // Regular shelf is 4x4
        if (previewRotation % 180 === 0) {
            width = CELL_SIZE * 4;
            height = CELL_SIZE * 4;
            colCheck = GRID_COLS - 4;
            rowCheck = GRID_ROWS - 4;
        } else {
            width = CELL_SIZE * 4;
            height = CELL_SIZE * 4;
            colCheck = GRID_COLS - 4;
            rowCheck = GRID_ROWS - 4;
        }
    }
    
    // Make sure we're within grid bounds
    if (col >= 0 && col <= colCheck && row >= 0 && row <= rowCheck) {
        dragPreview = {
            x: col * CELL_SIZE,
            y: row * CELL_SIZE,
            width: width,
            height: height,
            rotation: previewRotation,
            isEntrance: isEntrance,
            isFlocation: isFlocation
        };
    } else {
        dragPreview = null;
    }
    
    drawMap();
}

function handleDrop(e) {
    e.preventDefault();
    const draggedItem = e.dataTransfer.getData('text/plain');
    if (!draggedItem) return;

    // Use the preview position if available
    if (dragPreview) {
        if (draggedItem === 'entrance') {
            // Create entrance directly
            createEntrance(dragPreview);
        } else if (draggedItem === 'flocation') {
            // Create flocation directly
            createFlocation(dragPreview);
        } else {
            // Show block configuration modal for shelves
            openBlockConfigModal(dragPreview);
        }
    }
    
    // Clear preview and reset rotation
    dragPreview = null;
    previewRotation = 0;
    drawMap();
}

function openBlockConfigModal(position) {
    // Create modal if it doesn't exist
    let modal = document.getElementById('blockConfigModal');
    if (!modal) {
        createBlockConfigModal();
        modal = document.getElementById('blockConfigModal');
    }
    
    // Store position and rotation for later use
    modal.dataset.positionX = position.x;
    modal.dataset.positionY = position.y;
    modal.dataset.width = position.width;
    modal.dataset.height = position.height;
    modal.dataset.rotation = position.rotation || 0;
    
    // Show modal
    modal.style.display = 'block';
}

function createBlockConfigModal() {
    const modalHTML = `
        <div id="blockConfigModal" class="modal" style="display: none;">
            <div class="modal-content">
                <div class="modal-header">
                    <h3>Cấu hình Block</h3>
                    <span class="modal-close">&times;</span>
                </div>
                <div class="modal-body">
                    <form id="blockConfigForm">
                        <div class="form-group">
                            <label for="blockSelect">Chọn Block:</label>
                            <select id="blockSelect" required>
                                <option value="">-- Chọn Block --</option>
                                <option value="A1">A1</option>
                                <option value="A2">A2</option>
                                <option value="A3">A3</option>
                                <option value="A4">A4</option>
                                <option value="B1">B1</option>
                                <option value="B2">B2</option>
                                <option value="B3">B3</option>
                                <option value="B4">B4</option>
                                <option value="C1">C1</option>
                                <option value="C2">C2</option>
                                <option value="C3">C3</option>
                                <option value="C4">C4</option>
                                <option value="D1">D1</option>
                                <option value="D2">D2</option>
                                <option value="D3">D3</option>
                                <option value="D4">D4</option>
                                <option value="E1">E1</option>
                                <option value="E2">E2</option>
                                <option value="E3">E3</option>
                                <option value="E4">E4</option>
                            </select>
                        </div>
                    </form>
                </div>
                <div class="modal-footer">
                    <button type="button" id="createBlockBtn" class="btn btn-primary">Tạo Block</button>
                    <button type="button" id="cancelBlockBtn" class="btn btn-secondary">Hủy</button>
                </div>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    
    // Add event listeners
    document.getElementById('createBlockBtn').addEventListener('click', createBlock);
    document.getElementById('cancelBlockBtn').addEventListener('click', closeBlockConfigModal);
    document.querySelector('#blockConfigModal .modal-close').addEventListener('click', closeBlockConfigModal);
    
    // Close modal when clicking outside
    window.addEventListener('click', (event) => {
        const modal = document.getElementById('blockConfigModal');
        if (event.target === modal) {
            closeBlockConfigModal();
        }
    });
}

function createBlock() {
    const modal = document.getElementById('blockConfigModal');
    const blockSelect = document.getElementById('blockSelect');
    const selectedBlock = blockSelect.value;
    
    if (!selectedBlock) {
        alert('Vui lòng chọn block!');
        return;
    }
    
    // Get position and rotation from modal data
    const x = parseInt(modal.dataset.positionX);
    const y = parseInt(modal.dataset.positionY);
    const width = parseInt(modal.dataset.width);
    const height = parseInt(modal.dataset.height);
    const rotation = parseInt(modal.dataset.rotation) || 0;
    
    // Generate next available ID
    const nextId = getNextShelfId();
    
    // Calculate block number based on ID sequence (Math.ceil(ID / 2))
    const blockNumber = Math.ceil(nextId / 2);
    const blockNumberStr = String(blockNumber).padStart(2, '0');
    
    // Generate color based on block
    const color = getBlockColor(selectedBlock);
    
    // Create positions for shelf A and B based on rotation
    const positionsA = [];
    const positionsB = [];
    const rowStart = Math.floor(y / CELL_SIZE);
    const colStart = Math.floor(x / CELL_SIZE);
    
    if (rotation % 180 === 0) {
        // Normal orientation (0° or 180°)
        for (let col = colStart; col < colStart + 4; col++) {
            positionsA.push([rowStart, col]);
            positionsA.push([rowStart + 1, col]);
            positionsB.push([rowStart + 2, col]);
            positionsB.push([rowStart + 3, col]);
        }
    } else {
        // Rotated orientation (90° or 270°)
        for (let row = rowStart; row < rowStart + 4; row++) {
            positionsA.push([row, colStart]);
            positionsA.push([row, colStart + 1]);
            positionsB.push([row, colStart + 2]);
            positionsB.push([row, colStart + 3]);
        }
    }
    
    // Create shelf A
    const shelfA = {
        id: String(nextId).padStart(3, '0'),
        x: x,
        y: y,
        width: rotation % 180 === 0 ? width : height,
        height: rotation % 180 === 0 ? height / 2 : width / 2,
        rotation: rotation * Math.PI / 180,
        description: blockNumberStr + 'A',
        block: selectedBlock,
        positions: positionsA,
        color: color
    };
    
    // Create shelf B
    const shelfB = {
        id: String(nextId + 1).padStart(3, '0'),
        x: rotation % 180 === 0 ? x : x + width / 2,
        y: rotation % 180 === 0 ? y + height / 2 : y,
        width: rotation % 180 === 0 ? width : height,
        height: rotation % 180 === 0 ? height / 2 : width / 2,
        rotation: rotation * Math.PI / 180,
        description: blockNumberStr + 'B',
        block: selectedBlock,
        positions: positionsB,
        color: color
    };
    
    // Add both shelves
    placedShelves.push(shelfA);
    placedShelves.push(shelfB);
    
    // Remove the used block option from the dropdown
    removeBlockOption(selectedBlock);
    
    // Close modal and redraw
    closeBlockConfigModal();
    drawMap();
}

function getNextShelfId() {
    if (placedShelves.length === 0) return 1;
    
    const maxId = Math.max(...placedShelves.map(shelf => parseInt(shelf.id) || 0));
    return maxId + 1;
}

function removeBlockOption(blockValue) {
    const blockSelect = document.getElementById('blockSelect');
    const options = blockSelect.querySelectorAll('option');
    
    options.forEach(option => {
        if (option.value === blockValue) {
            option.remove();
        }
    });
}

function restoreBlockOption(blockValue) {
    const blockSelect = document.getElementById('blockSelect');
    
    // Check if option already exists
    const existingOption = blockSelect.querySelector(`option[value="${blockValue}"]`);
    if (existingOption) return;
    
    // Create new option
    const option = document.createElement('option');
    option.value = blockValue;
    option.textContent = blockValue;
    
    // Insert in correct position (alphabetically)
    const options = Array.from(blockSelect.querySelectorAll('option'));
    let inserted = false;
    
    for (let i = 1; i < options.length; i++) { // Start from 1 to skip the default option
        if (blockValue < options[i].value) {
            blockSelect.insertBefore(option, options[i]);
            inserted = true;
            break;
        }
    }
    
    if (!inserted) {
        blockSelect.appendChild(option);
    }
}

function createEntrance(position) {
    // Generate unique entrance ID: entrance1, entrance2, entrance3... entrance99
    const existingEntrances = placedShelves.filter(item => item._id && item._id.startsWith('entrance'));
    const entranceNumber = existingEntrances.length + 1;
    const entranceId = `entrance${entranceNumber}`;
    
    // Create positions array for 1x4 entrance
    const positions = [];
    const startRow = Math.floor(position.y / CELL_SIZE);
    const startCol = Math.floor(position.x / CELL_SIZE);
    
    if (position.rotation % 180 === 0) {
        // Horizontal: 1 row x 3 columns, but only add the middle point
        const midCol = startCol + 1;
        positions.push([startRow, midCol]);
    } else {
        // Vertical: 3 rows x 1 column, but only add the middle point
        const midRow = startRow + 1;
        positions.push([midRow, startCol]);
    }
    
    // Create entrance object
    const entrance = {
        _id: entranceId,
        x: position.x,
        y: position.y,
        width: position.width,
        height: position.height,
        rotation: position.rotation * Math.PI / 180,
        description: `Lối Vào ${entranceNumber}`,
        positions: positions,
        color: [34, 197, 94] // Green color for entrance
    };
    
    // Add entrance to placed shelves
    placedShelves.push(entrance);
    
    // Redraw map
    drawMap();
}

function createFlocation(position) {
    // Generate proper flocation ID: L01, L02, L03... L99
    const flocationId = `L${flocationCounter.toString().padStart(2, '0')}`;
    
    // Create positions array for 1x1 flocation
    const startRow = Math.floor(position.y / CELL_SIZE);
    const startCol = Math.floor(position.x / CELL_SIZE);
    const positions = [[startRow, startCol]];
    
    // Create flocation object
    const flocation = {
        _id: flocationId,
        x: position.x,
        y: position.y,
        width: position.width,
        height: position.height,
        rotation: 0, // Flocation doesn't rotate
        description: flocationCounter.toString().padStart(2, '0'), // Display as 01, 02, 03...
        positions: positions,
        color: [255, 193, 7] // Yellow/amber color for flocation
    };
    
    // Add flocation to placed shelves
    placedShelves.push(flocation);
    
    // Increment counter for next flocation
    flocationCounter++;
    
    // Update the template to show next number
    updateFlocationTemplate();
    
    // Redraw map
    drawMap();
}

function updateFlocationTemplate() {
    const flocationTemplate = document.querySelector('.flocation-template');
    if (flocationTemplate) {
        const gridCell = flocationTemplate.querySelector('.flocation-cell');
        if (gridCell) {
            gridCell.textContent = flocationCounter.toString().padStart(2, '0');
        }
    }
}

function getBlockNumber(block) {
    // Extract number from block name (A1 -> 01, B2 -> 07, etc.)
    const letter = block[0];
    const number = parseInt(block[1]);
    
    const letterOffset = {
        'A': 0,
        'B': 5,
        'C': 10,
        'D': 15,
        'E': 20
    };
    
    const blockNumber = letterOffset[letter] + number;
    return String(blockNumber).padStart(2, '0');
}

function getBlockColor(block) {
    // Return different colors based on block
    const colors = {
        'A1': [100, 180, 100],
        'A2': [150, 50, 200],
        'A3': [50, 200, 50],
        'A4': [0, 150, 255],
        'B1': [80, 80, 80],
        'B2': [200, 50, 100],
        'B3': [220, 50, 50],
        'B4': [255, 200, 0],
        'C1': [150, 100, 60],
        'C2': [220, 220, 220],
        'C3': [50, 100, 200],
        'C4': [255, 100, 150],
        'D1': [255, 215, 0],
        'D2': [255, 150, 180],
        'D3': [100, 200, 200],
        'D4': [255, 120, 0],
        'E1': [80, 50, 20],
        'E2': [200, 150, 0],
        'E3': [60, 180, 60],
        'E4': [255, 80, 80]
    };
    
    return colors[block] || [128, 128, 128];
}

function closeBlockConfigModal() {
    const modal = document.getElementById('blockConfigModal');
    if (modal) {
        modal.style.display = 'none';
        document.getElementById('blockSelect').value = '';
    }
}

function handleDragLeave(e) {
    // Clear preview when leaving canvas and reset rotation
    dragPreview = null;
    previewRotation = 0;
    drawMap();
}

function handleCanvasClick(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;   // Canvas actual width / displayed width
    const scaleY = canvas.height / rect.height; // Canvas actual height / displayed height
    
    const clickX = (e.clientX - rect.left) * scaleX - offsetX;
    const clickY = (e.clientY - rect.top) * scaleY - offsetY;

    console.log('Canvas clicked at:', clickX, clickY); // Debug log
    console.log('Scale factors:', scaleX, scaleY); // Debug log
    console.log('Canvas size:', canvas.width, canvas.height, 'Display size:', rect.width, rect.height); // Debug log

    // Check if any shelf was clicked
    const clickedShelf = placedShelves.find(shelf => {
        const hit = isPointInShelf(clickX, clickY, shelf);
        if (hit) console.log('Clicked shelf:', shelf.description); // Debug log
        return hit;
    });

    if (clickedShelf) {
        if (e.detail === 2) { // Double click
            selectedShelf = clickedShelf;
            openShelfPropertiesModal(clickedShelf);
        } else {
            // Select the entire block (both A and B shelves)
            selectedShelf = clickedShelf;
            selectBlock(clickedShelf);
        }
    } else {
        console.log('No shelf clicked, clearing selection'); // Debug log
        selectedShelf = null;
        selectedBlock = null;
    }

    drawMap();
}

function selectBlock(shelf) {
    // Find the partner shelf (A finds B, B finds A)
    console.log('Selecting block for shelf:', shelf.description); // Debug log
    const blockNumber = shelf.description.slice(0, 2); // Get "01", "02", etc.
    const currentSide = shelf.description.slice(2); // Get "A" or "B"
    const partnerSide = currentSide === 'A' ? 'B' : 'A';
    const partnerDescription = blockNumber + partnerSide;
    
    console.log('Looking for partner:', partnerDescription); // Debug log
    console.log('Available shelves:', placedShelves.map(s => s.description)); // Debug log
    
    const partnerShelf = placedShelves.find(s => s.description === partnerDescription);
    
    // Store both shelves as selected block
    if (partnerShelf) {
        selectedBlock = {
            shelfA: currentSide === 'A' ? shelf : partnerShelf,
            shelfB: currentSide === 'B' ? shelf : partnerShelf,
            blockNumber: blockNumber
        };
        console.log('Block selected:', selectedBlock); // Debug log
    } else {
        console.log('Partner shelf not found for:', shelf.description); // Debug log
        selectedBlock = null;
    }
}

function openShelfPropertiesModal(shelf) {
    const modal = document.getElementById('shelfPropertiesModal');
    const form = document.getElementById('shelfPropertiesForm');
    
    // Populate form fields
    document.getElementById('shelfId').value = shelf.id || '';
    document.getElementById('shelfDescription').value = shelf.description || '';
    document.getElementById('shelfBlock').value = shelf.block || '';
    
    // Show modal
    modal.style.display = 'block';
    
    // Handle save
    document.getElementById('saveShelfPropertiesBtn').onclick = () => {
        shelf.id = document.getElementById('shelfId').value;
        shelf.description = document.getElementById('shelfDescription').value;
        shelf.block = document.getElementById('shelfBlock').value;
        modal.style.display = 'none';
        drawMap();
    };
    
    // Handle cancel
    document.getElementById('cancelShelfPropertiesBtn').onclick = () => {
        modal.style.display = 'none';
    };
    
    // Handle close button
    modal.querySelector('.modal-close').onclick = () => {
        modal.style.display = 'none';
    };
    
    // Close modal when clicking outside
    window.onclick = (event) => {
        if (event.target == modal) {
            modal.style.display = 'none';
        }
    };
}

function isPointInShelf(x, y, shelf) {
    // Simple bounding box check - can be enhanced for rotated shelves
    return x >= shelf.x && x <= shelf.x + shelf.width &&
           y >= shelf.y && y <= shelf.y + shelf.height;
}

function startDragging(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;   // Canvas actual width / displayed width
    const scaleY = canvas.height / rect.height; // Canvas actual height / displayed height
    
    const clickX = (e.clientX - rect.left) * scaleX - offsetX;
    const clickY = (e.clientY - rect.top) * scaleY - offsetY;

    // Check if clicking on a shelf
    const clickedShelf = placedShelves.find(shelf => isPointInShelf(clickX, clickY, shelf));
    
    if (clickedShelf) {
        selectedShelf = clickedShelf;
        selectBlock(clickedShelf); // Also select the block
        isDragging = true;
        startX = e.clientX;
        startY = e.clientY;
    } else {
        // Pan the canvas if not clicking on a shelf
        isDragging = true;
        startX = e.clientX - offsetX;
        startY = e.clientY - offsetY;
        selectedShelf = null;
        selectedBlock = null;
    }
    
    drawMap();
}

function drag(e) {
    if (!isDragging) return;
    
    if (selectedShelf) {
        // Move the selected shelf
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        
        // Calculate new position
        let newX = selectedShelf.x + dx;
        let newY = selectedShelf.y + dy;
        
        // Snap to grid
        newX = Math.round(newX / CELL_SIZE) * CELL_SIZE;
        newY = Math.round(newY / CELL_SIZE) * CELL_SIZE;
        
        // Check bounds
        const maxX = (GRID_COLS - 4) * CELL_SIZE; // 4 cells width
        const maxY = (GRID_ROWS - 2) * CELL_SIZE; // 2 cells height
        
        newX = Math.max(0, Math.min(newX, maxX));
        newY = Math.max(0, Math.min(newY, maxY));
        
        selectedShelf.x = newX;
        selectedShelf.y = newY;
        
        startX = e.clientX;
        startY = e.clientY;
    } else {
        // Pan the canvas
        offsetX = e.clientX - startX;
        offsetY = e.clientY - startY;
    }
    
    drawMap();
}

function stopDragging() {
    isDragging = false;
}

function drawMap() {
    // Clear the canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Save the current context state
    ctx.save();
    
    // Apply transformations
    ctx.translate(offsetX, offsetY);
    
    // Draw map border
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, mapWidth, mapHeight);
    
    // Draw grid
    drawGrid();
    
    // Draw placed shelves
    placedShelves.forEach(shelf => {
        drawShelf(shelf);
    });
    
    // Draw drag preview if dragging
    if (dragPreview) {
        drawDragPreview(dragPreview);
        
        // Draw coordinate display near the preview
        drawCoordinateDisplay(dragPreview);
    }
    
    // Restore the context state
    ctx.restore();
}

function drawDragPreview(preview) {
    ctx.save();
    
    // Move to center of preview and apply rotation
    const centerX = preview.x + preview.width / 2;
    const centerY = preview.y + preview.height / 2;
    ctx.translate(centerX, centerY);
    ctx.rotate(preview.rotation * Math.PI / 180);
    
    // Draw semi-transparent preview with different colors
    if (preview.isFlocation) {
        ctx.fillStyle = 'rgba(255, 193, 7, 0.4)'; // Amber with 40% opacity for flocation
        ctx.strokeStyle = '#ffc107';
    } else if (preview.isEntrance) {
        ctx.fillStyle = 'rgba(34, 197, 94, 0.4)'; // Green with 40% opacity for entrance
        ctx.strokeStyle = '#22c55e';
    } else {
        ctx.fillStyle = 'rgba(59, 130, 246, 0.4)'; // Blue with 40% opacity for shelf
        ctx.strokeStyle = '#3b82f6';
    }
    
    ctx.fillRect(-preview.width / 2, -preview.height / 2, preview.width, preview.height);
    
    // Draw dashed border
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]); // Dashed line
    ctx.strokeRect(-preview.width / 2, -preview.height / 2, preview.width, preview.height);
    
    // Draw preview text
    if (preview.isFlocation) {
        ctx.fillStyle = '#f59e0b';
        ctx.font = '14px Inter';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.setLineDash([]); // Reset line dash
        const flocationNumber = flocationCounter.toString().padStart(2, '0');
        ctx.fillText(flocationNumber, 0, 0);
    } else if (preview.isEntrance) {
        ctx.fillStyle = '#15803d';
        ctx.font = '12px Inter';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.setLineDash([]); // Reset line dash
        ctx.fillText('Lối Vào', 0, 0); // Center the text, no degree symbol
    } else {
        ctx.fillStyle = '#1e40af';
        ctx.font = '12px Inter';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.setLineDash([]); // Reset line dash
        ctx.fillText('Preview', 0, -8);
        ctx.font = '10px Inter';
        ctx.fillText(`${preview.rotation}°`, 0, 8);
    }
    
    ctx.restore();
}

function drawCoordinateDisplay(preview) {
    ctx.save();
    
    // Calculate grid coordinates (1-based instead of 0-based)
    const col = Math.floor(preview.x / CELL_SIZE) + 1;
    const row = Math.floor(preview.y / CELL_SIZE) + 1;
    
    // Position the coordinate display near the preview (offset from center)
    const displayX = preview.x + preview.width / 2 + 60; // 60px to the right of center
    const displayY = preview.y + preview.height / 2 - 20; // 20px above center
    
    // Create background for the coordinate text
    const text = `Tạo độ: ${col}, ${row}`;
    ctx.font = '14px Inter';
    const textMetrics = ctx.measureText(text);
    const textWidth = textMetrics.width;
    const textHeight = 20;
    
    // Draw background rectangle
    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.fillRect(displayX - textWidth/2 - 8, displayY - textHeight/2 - 4, textWidth + 16, textHeight + 8);
    
    // Draw border
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.strokeRect(displayX - textWidth/2 - 8, displayY - textHeight/2 - 4, textWidth + 16, textHeight + 8);
    
    // Draw coordinate text
    ctx.fillStyle = '#fff';
    ctx.font = '14px Inter';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, displayX, displayY);
    
    ctx.restore();
}

function drawShelf(shelf) {
    ctx.save();
    
    // Translate to shelf position
    ctx.translate(shelf.x + shelf.width / 2, shelf.y + shelf.height / 2);
    ctx.rotate(shelf.rotation);
    
    // Draw shelf background with custom color
    if (shelf.color) {
        ctx.fillStyle = `rgb(${shelf.color[0]}, ${shelf.color[1]}, ${shelf.color[2]})`;
    } else {
        ctx.fillStyle = '#3b82f6'; // Default blue
    }
    ctx.fillRect(-shelf.width / 2, -shelf.height / 2, shelf.width, shelf.height);
    
    // Check what type of item this is first
    const isEntrance = shelf._id && shelf._id.startsWith('entrance');
    const isFlocation = shelf._id && shelf._id.startsWith('L');
    
    // Determine if this shelf is part of selected block (only applies to regular shelves)
    const isPartOfSelectedBlock = !isEntrance && !isFlocation && selectedBlock && 
        (shelf.id === selectedBlock.shelfA.id || shelf.id === selectedBlock.shelfB.id);
    
    // Draw border with appropriate styling for each type
    if (isPartOfSelectedBlock) {
        ctx.strokeStyle = '#ff6b35'; // Orange for selected block
        ctx.lineWidth = 4;
    } else if (selectedShelf && selectedShelf.id === shelf.id) {
        ctx.strokeStyle = '#2563eb'; // Blue for individual selection
        ctx.lineWidth = 3;
    } else {
        // Different border colors for each type
        if (isFlocation) {
            ctx.strokeStyle = '#f59e0b'; // Amber border for flocation
        } else if (isEntrance) {
            ctx.strokeStyle = '#15803d'; // Dark green border for entrance
        } else {
            ctx.strokeStyle = '#1e40af'; // Blue border for regular shelves
        }
        ctx.lineWidth = 1;
    }

    // Draw center point for entrance with 3 positions
    if (isEntrance && shelf.positions && shelf.positions.length === 3) {
        // Find center: for horizontal/vertical, always the middle point
        const center = shelf.positions[1];
        if (center) {
            const centerX = (center[1] * CELL_SIZE) + CELL_SIZE / 2 - shelf.x;
            const centerY = (center[0] * CELL_SIZE) + CELL_SIZE / 2 - shelf.y;
            ctx.save();
            ctx.beginPath();
            ctx.arc(centerX, centerY, 10, 0, 2 * Math.PI);
            ctx.fillStyle = '#22c55e';
            ctx.globalAlpha = 0.7;
            ctx.fill();
            ctx.globalAlpha = 1.0;
            ctx.restore();
        }
    }
    ctx.strokeRect(-shelf.width / 2, -shelf.height / 2, shelf.width, shelf.height);
    
    // Draw description with appropriate styling for each type
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    if (isFlocation) {
        // Flocation: 1x1 block with number only
        ctx.font = '14px Inter';
        ctx.fillText(shelf.description || shelf.id, 0, 0);
    } else if (isEntrance) {
        // Entrance: 1x4 block with entrance text
        ctx.font = '12px Inter';
        ctx.fillText(shelf.description || shelf.id, 0, 0);
    } else {
        // Regular shelf: 4x4 block with description and block info
        ctx.font = '14px Inter';
        ctx.fillText(shelf.description || shelf.id, 0, -5);
        
        // Draw block info only for regular shelves
        ctx.font = '10px Inter';
        ctx.fillText(shelf.block || '', 0, 8);
    }
    
    // Draw selection indicator for selected block
    if (isPartOfSelectedBlock) {
        ctx.strokeStyle = '#ff6b35';
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(-shelf.width / 2 - 3, -shelf.height / 2 - 3, shelf.width + 6, shelf.height + 6);
        ctx.setLineDash([]);
    }
    
    ctx.restore();
}

function drawGrid() {
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 0.5;
    
    // Draw vertical lines for each column
    for (let col = 0; col <= GRID_COLS; col++) {
        const x = col * CELL_SIZE;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, mapHeight);
        ctx.stroke();
    }
    
    // Draw horizontal lines for each row
    for (let row = 0; row <= GRID_ROWS; row++) {
        const y = row * CELL_SIZE;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(mapWidth, y);
        ctx.stroke();
    }
    
    // Draw row numbers
    ctx.fillStyle = '#666';
    ctx.font = '10px Arial';
    ctx.textAlign = 'right';
    for (let row = 0; row < GRID_ROWS; row++) {
        ctx.fillText(row + 1, CELL_SIZE/2, (row + 0.7) * CELL_SIZE);
    }
    
    // Draw column numbers
    ctx.textAlign = 'center';
    for (let col = 0; col < GRID_COLS; col++) {
        ctx.fillText(col + 1, (col + 0.5) * CELL_SIZE, CELL_SIZE/2);
    }
}

// Initialize shelf template drag and drop
function initializeShelfTemplates() {
    const templates = document.querySelectorAll('.shelf-template');
    templates.forEach(template => {
        template.addEventListener('dragstart', handleTemplateDragStart);
        template.addEventListener('dragend', handleTemplateDragEnd);
    });

    // Add keyboard event listeners for shelf manipulation
    document.addEventListener('keydown', handleKeyPress);
}

function handleKeyPress(e) {
    if (!selectedShelf && !selectedBlock) {
        // Handle rotation during drag preview
        if (e.key === 'r' || e.key === 'R') {
            if (dragPreview) {
                previewRotation = (previewRotation + 90) % 360;
                drawMap();
                e.preventDefault();
                return;
            }
        }
        return;
    }

    switch(e.key) {
        case 'Delete':
            if (selectedBlock) {
                // Get the block value before removing the shelves
                const blockToRestore = selectedBlock.shelfA.block;
                
                // Remove both shelves of the selected block
                placedShelves = placedShelves.filter(shelf => 
                    shelf.id !== selectedBlock.shelfA.id && shelf.id !== selectedBlock.shelfB.id
                );
                
                // Restore the block option to the dropdown
                restoreBlockOption(blockToRestore);
                
                selectedBlock = null;
                selectedShelf = null;
            } else if (selectedShelf) {
                // Get the block value before removing the shelf
                const blockToRestore = selectedShelf.block;
                
                // Remove selected shelf
                placedShelves = placedShelves.filter(shelf => shelf.id !== selectedShelf.id);
                
                // Check if this was the last shelf of this block, if so restore the option
                const remainingShelves = placedShelves.filter(shelf => shelf.block === blockToRestore);
                if (remainingShelves.length === 0) {
                    restoreBlockOption(blockToRestore);
                }
                
                selectedShelf = null;
            }
            break;
        case 'r':
        case 'R':
            if (selectedBlock) {
                // Rotate the entire block (both shelves)
                console.log('Rotating block:', selectedBlock.blockNumber); // Debug log
                rotateBlock(selectedBlock);
            } else if (selectedShelf) {
                // Rotate individual shelf by 90 degrees
                console.log('Rotating individual shelf:', selectedShelf.description); // Debug log
                selectedShelf.rotation += Math.PI / 2;
            } else {
                console.log('No shelf or block selected for rotation'); // Debug log
            }
            break;
        case '[':
            if (selectedShelf) {
                // Decrease size
                selectedShelf.width = Math.max(30, selectedShelf.width - 10);
                selectedShelf.height = Math.max(20, selectedShelf.height - 5);
            }
            break;
        case ']':
            if (selectedShelf) {
                // Increase size
                selectedShelf.width = Math.min(200, selectedShelf.width + 10);
                selectedShelf.height = Math.min(60, selectedShelf.height + 5);
            }
            break;
    }

    drawMap();
}

function rotateBlock(block) {
    console.log('rotateBlock called for block:', block.blockNumber); // Debug log
    
    const shelfA = block.shelfA;
    const shelfB = block.shelfB;
    
    if (!shelfA || !shelfB) {
        console.log('Missing shelf in block:', block); // Debug log
        return;
    }
    
    console.log('Before rotation - ShelfA:', shelfA.x, shelfA.y, 'ShelfB:', shelfB.x, shelfB.y); // Debug log
    
    // Calculate the center point between the two shelves (in pixel coordinates)
    const centerX = (shelfA.x + shelfA.width/2 + shelfB.x + shelfB.width/2) / 2;
    const centerY = (shelfA.y + shelfA.height/2 + shelfB.y + shelfB.height/2) / 2;
    
    console.log('Rotation center (pixels):', centerX, centerY); // Debug log
    
    // Determine current orientation
    const isHorizontal = Math.abs(shelfA.x - shelfB.x) > Math.abs(shelfA.y - shelfB.y);
    console.log('Current orientation is horizontal:', isHorizontal); // Debug log
    
    if (isHorizontal) {
        // Currently horizontal (side by side) → rotate to vertical (stacked)
        // Change from 4row x 2col to 2row x 4col for each shelf
        // A goes on top, B goes on bottom, maintain 4x4 total block size
        shelfA.width = CELL_SIZE * 4;  // 4 columns
        shelfA.height = CELL_SIZE * 2; // 2 rows
        shelfB.width = CELL_SIZE * 4;  // 4 columns
        shelfB.height = CELL_SIZE * 2; // 2 rows
        
        // Position so they're stacked without overlap
        shelfA.x = centerX - shelfA.width / 2;
        shelfA.y = centerY - CELL_SIZE * 2; // Top shelf: 2 rows above center
        shelfB.x = centerX - shelfB.width / 2;
        shelfB.y = centerY; // Bottom shelf: starts at center (no gap, no overlap)
    } else {
        // Currently vertical (stacked) → rotate to horizontal (side by side)
        // Change from 2row x 4col to 4row x 2col for each shelf
        // A goes on left, B goes on right, maintain 4x4 total block size
        shelfA.width = CELL_SIZE * 2;  // 2 columns
        shelfA.height = CELL_SIZE * 4; // 4 rows
        shelfB.width = CELL_SIZE * 2;  // 2 columns
        shelfB.height = CELL_SIZE * 4; // 4 rows
        
        // Position so they're side by side without overlap
        shelfA.x = centerX - CELL_SIZE * 2; // Left shelf: 2 columns left of center
        shelfA.y = centerY - shelfA.height / 2;
        shelfB.x = centerX; // Right shelf: starts at center (no gap, no overlap)
        shelfB.y = centerY - shelfB.height / 2;
    }
    
    // Ensure positions stay within canvas bounds
    const maxX = canvas.width - 80; // Account for shelf width
    const maxY = canvas.height - 80; // Account for shelf height
    
    shelfA.x = Math.max(0, Math.min(maxX, shelfA.x));
    shelfA.y = Math.max(0, Math.min(maxY, shelfA.y));
    shelfB.x = Math.max(0, Math.min(maxX, shelfB.x));
    shelfB.y = Math.max(0, Math.min(maxY, shelfB.y));
    
    // Update positions arrays for both shelves
    updateShelfPositions(shelfA);
    updateShelfPositions(shelfB);
    
    console.log('After rotation - ShelfA:', shelfA.x, shelfA.y, 'ShelfB:', shelfB.x, shelfB.y); // Debug log
    
    // Redraw the canvas
    drawMap();
}

function updateShelfPositions(shelf) {
    // Recalculate position array based on current shelf placement (shelf.x and shelf.y are in pixel coordinates)
    const positions = [];
    const startRow = Math.floor(shelf.y / CELL_SIZE);
    const startCol = Math.floor(shelf.x / CELL_SIZE);
    const cellsWide = Math.round(shelf.width / CELL_SIZE);
    const cellsHigh = Math.round(shelf.height / CELL_SIZE);
    
    // Ensure we stay within grid bounds
    const clampedStartRow = Math.max(0, Math.min(startRow, GRID_ROWS - cellsHigh));
    const clampedStartCol = Math.max(0, Math.min(startCol, GRID_COLS - cellsWide));
    
    for (let row = clampedStartRow; row < clampedStartRow + cellsHigh; row++) {
        for (let col = clampedStartCol; col < clampedStartCol + cellsWide; col++) {
            if (row >= 0 && row < GRID_ROWS && col >= 0 && col < GRID_COLS) {
                positions.push([row, col]);
            }
        }
    }
    
    shelf.positions = positions;
    
    // Update shelf position to match grid alignment (keep pixel coordinates)
    shelf.x = clampedStartCol * CELL_SIZE;
    shelf.y = clampedStartRow * CELL_SIZE;
}

function handleTemplateDragStart(e) {
    this.classList.add('dragging');
    
    // Clear the entrance flag since we're dragging a shelf
    isDraggingEntrance = false;
    
    // Generate unique shelf ID when dragging from model shelf
    let shelfId;
    if (this.dataset.shelfId === 'model-shelf') {
        // Generate unique ID based on current time or counter
        const timestamp = Date.now().toString().slice(-6);
        shelfId = `shelf-${timestamp}`;
    } else {
        shelfId = this.dataset.shelfId;
    }
    
    e.dataTransfer.setData('text/plain', shelfId);
    e.dataTransfer.effectAllowed = 'copy';

    // Set drag image (optional)
    const dragIcon = document.createElement('div');
    dragIcon.classList.add('shelf-drag-preview');
    dragIcon.textContent = `Kệ ${shelfId}`;
    document.body.appendChild(dragIcon);
    e.dataTransfer.setDragImage(dragIcon, 0, 0);
    setTimeout(() => document.body.removeChild(dragIcon), 0);
}

function handleEntranceDragStart(e) {
    this.classList.add('dragging');
    
    // Set flag to indicate we're dragging an entrance
    isDraggingEntrance = true;
    
    // Set entrance data
    e.dataTransfer.setData('text/plain', 'entrance');
    e.dataTransfer.effectAllowed = 'copy';

    // Set drag image
    const dragIcon = document.createElement('div');
    dragIcon.classList.add('entrance-drag-preview');
    dragIcon.textContent = 'entrance';
    document.body.appendChild(dragIcon);
    e.dataTransfer.setDragImage(dragIcon, 0, 0);
    setTimeout(() => document.body.removeChild(dragIcon), 0);
}

function handleFlocationDragStart(e) {
    this.classList.add('dragging');
    
    // Set flag to indicate we're dragging a flocation
    isDraggingFlocation = true;
    
    // Set flocation data
    e.dataTransfer.setData('text/plain', 'flocation');
    e.dataTransfer.effectAllowed = 'copy';

    // Set drag image
    const dragIcon = document.createElement('div');
    dragIcon.classList.add('flocation-drag-preview');
    dragIcon.textContent = 'flocation';
    document.body.appendChild(dragIcon);
    e.dataTransfer.setDragImage(dragIcon, 0, 0);
    setTimeout(() => document.body.removeChild(dragIcon), 0);
}

function handleTemplateDragEnd(e) {
    this.classList.remove('dragging');
    // Clear any remaining preview and reset rotation
    dragPreview = null;
    previewRotation = 0;
    isDraggingEntrance = false; // Reset the entrance flag
    isDraggingFlocation = false; // Reset the flocation flag
    drawMap();
}

// Convert map data to categories format (matching Python PRODUCT_CATEGORIES)
function convertMapDataToCategories() {
    const categories = {};
    
    placedShelves.forEach(shelf => {
        // Only include regular shelves (not entrances or floations)
        if (!shelf._id || (!shelf._id.startsWith('entrance') && !shelf._id.startsWith('L'))) {
            const key = shelf.id || shelf._id;
            categories[key] = {
                _id: key,
                positions: shelf.positions || [],
                color: shelf.color || [128, 128, 128],
                description: shelf.description || '',
                block: shelf.block || ''
            };
        }
    });
    
    return categories;
}

// Generate layout JSON (matching Python supermarket_layout format)
function generateLayoutJSON() {
    return generateSupermarketLayout();
}

// Save map platform data (2-JSON system)
async function saveMapPlatformData() {
    const saveBtn = document.getElementById('saveMapPlatformBtn');
    const originalText = saveBtn.innerHTML;
    
    try {
        // Show loading state
        saveBtn.disabled = true;
        saveBtn.innerHTML = `
            <i class="fas fa-spinner fa-spin"></i>
            Đang tải lên...
        `;
        
        // Send to backend API (no data needed, just upload existing files)
        const response = await fetch('/save_map_platform', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-API-Key': '3f8a2b1c9e4d5f6g7h8i9j0k1l2m3n4o'
            }
        });
        
        const result = await response.json();
        
        if (result.success) {
            // Show success state temporarily
            saveBtn.innerHTML = `
                <i class="fas fa-check"></i>
                Thành công!
            `;
            showSuccessMessage(result.message);
            
            // Reset button after 2 seconds
            setTimeout(() => {
                saveBtn.innerHTML = originalText;
                saveBtn.disabled = false;
            }, 2000);
        } else {
            throw new Error(result.message);
        }
        
    } catch (error) {
        // Reset button on error
        saveBtn.innerHTML = originalText;
        saveBtn.disabled = false;
        showErrorMessage('Lỗi khi lưu dữ liệu map: ' + error.message);
    }
}

// Save map configuration
async function saveMapConfiguration() {
    // Convert placed shelves into the same format as data.json
    const mapData = {};
    placedShelves.forEach(shelf => {
        // Use _id for entrances and floations, id for regular shelves
        const key = shelf._id || shelf.id;
        mapData[key] = {
            _id: key,
            positions: shelf.positions || [],
            color: shelf.color || [128, 128, 128],
            description: shelf.description || '',
            block: shelf.block || ''
        };
    });

    // Generate supermarket layout
    const supermarketLayout = generateSupermarketLayout();

    try {
        // Save map data
        const response = await fetch('/save-map', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(mapData)
        });

        // Save layout data
        const layoutResponse = await fetch('/save-layout', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(supermarketLayout)
        });

        if (response.ok && layoutResponse.ok) {
            showSuccessMessage('Bản đồ và layout đã được lưu thành công!');
        } else {
            throw new Error('Không thể lưu bản đồ hoặc layout');
        }
    } catch (error) {
        showErrorMessage('Lỗi khi lưu bản đồ: ' + error.message);
    }
}

function generateSupermarketLayout() {
    // Create 37x44 grid initialized with walkways [0]
    const layout = Array(GRID_ROWS).fill().map(() => Array(GRID_COLS).fill(0));
    
    // Set walls [3] on 4 edges of the map
    for (let row = 0; row < GRID_ROWS; row++) {
        for (let col = 0; col < GRID_COLS; col++) {
            if (row === 0 || row === GRID_ROWS - 1 || col === 0 || col === GRID_COLS - 1) {
                layout[row][col] = 3; // Wall
            }
        }
    }
    
    // Place items from placedShelves
    placedShelves.forEach(item => {
        item.positions.forEach(position => {
            const [row, col] = position;
            
            // Make sure position is within bounds
            if (row >= 0 && row < GRID_ROWS && col >= 0 && col < GRID_COLS) {
                if (item._id && item._id.startsWith('L')) {
                    // Flocation
                    layout[row][col] = 9;
                } else if (item._id && item._id.startsWith('entrance')) {
                    // Entrance
                    layout[row][col] = 2;
                } else {
                    // Regular shelf
                    layout[row][col] = 1;
                }
            }
        });
    });
    
    return layout;
}

// Show success message using SweetAlert2
function showSuccessMessage(message) {
    Swal.fire({
        icon: 'success',
        title: 'Thành công',
        text: message,
        timer: 2000,
        showConfirmButton: false
    });
}

// Show error message using SweetAlert2
function showErrorMessage(message) {
    Swal.fire({
        icon: 'error',
        title: 'Lỗi',
        text: message
    });
}

// Initialize when the page loads
document.addEventListener('DOMContentLoaded', () => {
    initializeDesignMap();
    loadShelvesData(); // Create shelf grid
    
    // Add save button event listener
    const saveMapBtn = document.getElementById('saveMapBtn');
    if (saveMapBtn) {
        saveMapBtn.addEventListener('click', saveMapConfiguration);
    }
    
    // Add save map platform button event listener
    const saveMapPlatformBtn = document.getElementById('saveMapPlatformBtn');
    if (saveMapPlatformBtn) {
        saveMapPlatformBtn.addEventListener('click', saveMapPlatformData);
    }

    // Add update map device button event listener
    const updateMapDeviceBtn = document.getElementById('updateMapDeviceBtn');
    if (updateMapDeviceBtn) {
        updateMapDeviceBtn.addEventListener('click', updateMapDevice);
    }

    // Add keyboard event listeners for shelf manipulation
    document.addEventListener('keydown', handleKeyPress);
});

// Update Map Device function
async function updateMapDevice() {
    console.log('updateMapDeviceBtn button clicked!'); // Debug log
    Swal.fire({
        title: 'Đang cập nhật dữ liệu map...',
        allowOutsideClick: false,
        didOpen: () => {
            Swal.showLoading();
        }
    });
    try {
        const response = await fetch('/update_map_device', {
            method: 'POST',
            headers: { 'X-API-Key': '3f8a2b1c9e4d5f6g7h8i9j0k1l2m3n4o' }
        });
        const result = await response.json();
        Swal.close();
        if (response.ok && result.status === 'completed') {
            const { success_count, error_count, details } = result;
            let message = `Cập nhật dữ liệu map hoàn tất:<br>`;
            message += `<strong>Thành công:</strong> ${success_count} thiết bị<br>`;
            message += `<strong>Thất bại:</strong> ${error_count} thiết bị<br>`;
            message += `<ul>`;
            details.forEach(detail => {
                message += `<li>${detail.code}: ${detail.status === 'success' ? 'Thành công' : `Lỗi - ${detail.message}`}</li>`;
            });
            message += `</ul>`;
            Swal.fire({
                icon: success_count > 0 ? 'success' : 'warning',
                title: 'Kết quả cập nhật map',
                html: message,
                confirmButtonText: 'Đóng'
            });
        } else if (response.status === 404 && result.error) {
            Swal.fire('Thông báo', result.error, 'warning');
        } else {
            Swal.fire('Lỗi', result.error || 'Không thể cập nhật dữ liệu map.', 'error');
        }
    } catch (error) {
        Swal.close();
        Swal.fire('Lỗi', 'Không thể kết nối đến server.', 'error');
    }
}