const API_BASE = `http://192.168.1.23:3002/api`;
const CORS_PROXY = "https://corsproxy.io/?";
let currentUsername = null;
let selectedStations = [];

// --- GESTION AUTHENTIFICATION ---

async function handleLogin() {
    const user = document.getElementById('username').value;
    const pass = document.getElementById('password').value;

    try {
        const res = await fetch(`${API_BASE}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: user, password: pass })
        });
        const data = await res.json();

        if (data.success) {
            currentUsername = data.username;
            // Charger les stations déjà sauvées
            selectedStations = [data.s1, data.s2, data.s3].filter(s => s !== null);
            toggleAuthUI(true);
            updateSelectionUI();
        } else {
            alert(data.error);
        }
    } catch (e) { alert("Erreur connexion serveur"); }
}

function toggleAuthUI(isLoggedIn) {
    document.getElementById('login-form').className = isLoggedIn ? 'hidden' : 'auth-box';
    document.getElementById('user-info').className = isLoggedIn ? 'auth-box' : 'hidden';
    document.getElementById('esp-config-panel').className = isLoggedIn ? 'config-panel' : 'hidden';
    document.getElementById('current-user').innerText = currentUsername;
}

function handleLogout() {
    currentUsername = null;
    selectedStations = [];
    toggleAuthUI(false);
}

// --- GESTION RECHERCHE ---

async function performSearch() {
    const q = document.getElementById('stationInput').value.trim();
    const resDiv = document.getElementById('results');
    if (!q) return;

    resDiv.innerHTML = '<p>Recherche...</p>';
    const url = `${CORS_PROXY}${encodeURIComponent(`https://api-wagon.arno.cl/gantry/?apiKey=lope&action=searchStops&q=${q}`)}`;

    try {
        const res = await fetch(url);
        const json = await res.json();
        const stations = json.data?.stops || [];
        resDiv.innerHTML = '';

        stations.forEach(s => {
            const card = document.createElement('div');
            card.className = 'station-card';
            card.innerHTML = `
                <h3>${s.name}</h3>
                <p><small>${s.id}</small></p>
                <div class="actions">
                    <button onclick="viewTimes('${s.id}', '${s.name.replace(/'/g, "\\'")}')">Horaires</button>
                    <button class="btn-add" onclick="addStationToESP('${s.id}', '${s.name.replace(/'/g, "\\'")}')">⭐ ESP32</button>
                </div>
            `;
            resDiv.appendChild(card);
        });
    } catch (e) { resDiv.innerHTML = "Erreur recherche."; }
}

// --- GESTION ESP32 SELECTION ---

function addStationToESP(id, name) {
    if (!currentUsername) return alert("Connectez-vous d'abord !");
    if (selectedStations.some(s => s.id === id)) return;
    if (selectedStations.length >= 3) return alert("Maximum 3 stations.");

    selectedStations.push({ id, name });
    updateSelectionUI();
}

function updateSelectionUI() {
    const list = document.getElementById('selection-list');
    if (selectedStations.length === 0) {
        list.innerHTML = '<p>Aucune station sélectionnée.</p>';
        return;
    }
    list.innerHTML = selectedStations.map((s, idx) => `
        <div class="sel-card">
            ${s.name} <span class="remove-btn" onclick="removeStation(${idx})">&times;</span>
        </div>
    `).join('');
}

function removeStation(index) {
    selectedStations.splice(index, 1);
    updateSelectionUI();
}

async function saveConfigToESP() {
    const payload = {
        username: currentUsername,
        s1: selectedStations[0]?.id || null,
        s2: selectedStations[1]?.id || null,
        s3: selectedStations[2]?.id || null
    };

    try {
        const res = await fetch(`${API_BASE}/update-config`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (res.ok) alert("✅ Configuration sauvegardée pour votre ESP32 !");
    } catch (e) { alert("Erreur sauvegarde."); }
}

// --- MODALE HORAIRES ---

async function viewTimes(id, name) {
    const modal = document.getElementById('departureModal');
    const list = document.getElementById('departureList');
    document.getElementById('modalTitle').innerText = name;
    modal.style.display = 'block';
    list.innerHTML = 'Chargement...';

    const url = `${CORS_PROXY}${encodeURIComponent(`https://ecrans-api.gwadz.fr/departures/${id}`)}`;
    try {
        const res = await fetch(url);
        const data = await res.json();
        list.innerHTML = '';
        data.departures.forEach(d => {
            const diff = Math.floor((new Date(d.dateTime) - new Date()) / 60000);
            list.innerHTML += `
                <div class="departure-item">
                    <span><b>${d.shortDestinationLabel}</b> (${d.directionName})</span>
                    <span class="minutes">${diff <= 0 ? 'Approche' : diff + ' min'}</span>
                </div>
            `;
        });
    } catch (e) { list.innerHTML = "Erreur API."; }
}

function closeModal() { document.getElementById('departureModal').style.display = 'none'; }
window.onclick = (e) => { if (e.target.id === 'departureModal') closeModal(); }