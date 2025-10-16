document.addEventListener('DOMContentLoaded', () => {
    console.log('map initializing');
    // create map (change center/zoom to your area)
    const map = L.map('map').setView([0, 0], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    // example marker
    L.marker([0, 0]).addTo(map).bindPopup('Example marker');
});