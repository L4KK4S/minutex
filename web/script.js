const API_BASE = `http://${window.location.hostname}:3002/api`;
const CORS_PROXY = "https://corsproxy.io/?";

// Récupération de l'utilisateur depuis la "session" locale
let user = JSON.parse(localStorage.getItem('minutex_user'));
let selectedStations = [];

// Initialisation de la page
window.onload = () => {
    if (user) {
        document.getElementById('btn-login').classList.add('hidden');
        document.getElementById('user-menu').classList.remove('hidden');
        document.getElementById('esp-config-panel').classList.remove('hidden');
        
        // Charger les stations depuis l'objet utilisateur stocké
        if (user.s1) selectedStations.push({id: user.s1, name: "Station 1 (chargée)"});
        if (user.s2) selectedStations.push({id: user.s2, name: "Station 2 (chargée)"});
        if (user.s3) selectedStations.push({id: user.s3, name: "Station 3 (chargée)"});
        updateSelectionUI();
    }
};

function handleLogout() {
    localStorage.removeItem('minutex_user'); // On vide la session
    window.location.href = 'index.html'; // On recharge
}

async function performSearch() {
    const q = document.getElementById('stationInput').value;
    if (!q) return;
    const url = `${CORS_PROXY}${encodeURIComponent(`https://api-wagon.arno.cl/gantry/?apiKey=lope&action=searchStops&q=${q}`)}`;
    
    try {
        const res = await fetch(url);
        const json = await res.json();
        const container = document.getElementById('results');
        container.innerHTML = '';
        json.data.stops.forEach(s => {
            container.innerHTML += `
                <div class="station-card">
                    <h3>${s.name}</h3>
                    <p><small>${s.id}</small></p>
                    <button onclick="addStationToESP('${s.id}', '${s.name.replace(/'/g, "\\'")}')">⭐ Ajouter à l'ESP32</button>
                </div>`;
        });
    } catch (e) { console.error("Erreur recherche"); }
}

function addStationToESP(id, name) {
    if (!user) return alert("Veuillez vous connecter pour configurer votre ESP32");
    if (selectedStations.some(s => s.id === id)) return;
    if (selectedStations.length >= 3) return alert("Maximum 3 stations autorisées");
    
    selectedStations.push({id, name});
    updateSelectionUI();
}

function updateSelectionUI() {
    const list = document.getElementById('selection-list');
    list.innerHTML = selectedStations.map((s, i) => `
        <div class="sel-card">
            ${s.name} <b onclick="removeStation(${i})">×</b>
        </div>`).join('');
}

function removeStation(i) {
    selectedStations.splice(i, 1);
    updateSelectionUI();
}

async function saveConfigToESP() {
    try {
        const res = await fetch(`${API_BASE}/update-config`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                username: user.username,
                s1: selectedStations[0]?.id || null,
                s2: selectedStations[1]?.id || null,
                s3: selectedStations[2]?.id || null
            })
        });
        if (res.ok) {
            // Mettre à jour l'objet local pour que le prochain rafraîchissement soit correct
            user.s1 = selectedStations[0]?.id || null;
            user.s2 = selectedStations[1]?.id || null;
            user.s3 = selectedStations[2]?.id || null;
            localStorage.setItem('minutex_user', JSON.stringify(user));
            alert("✅ Configuration sauvegardée ! Votre ESP32 va se mettre à jour.");
        }
    } catch (e) { alert("Erreur lors de la sauvegarde."); }
}
