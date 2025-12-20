const API_BASE = `http://${window.location.hostname}:3002/api`;
let user = JSON.parse(localStorage.getItem('minutex_user'));
let selectedSlots = [];

window.onload = () => {
    if (user) {
        document.getElementById('btn-login')?.classList.add('hidden');
        document.getElementById('user-menu')?.classList.remove('hidden');
        document.getElementById('esp-config-panel')?.classList.remove('hidden');
        
        [user.s1, user.s2, user.s3].forEach(s => {
            if (s) {
                const parts = s.split('|');
                selectedSlots.push({ idFull: s, label: `Ligne ${parts[1]} → ${parts[2]}` });
            }
        });
        updateSelectionUI();
    }
};

async function performSearch() {
    const q = document.getElementById('stationInput').value;
    const container = document.getElementById('results');
    if (!q) return;
    container.innerHTML = '<p>Recherche...</p>';
    try {
        const res = await fetch(`${API_BASE}/search-proxy?q=${encodeURIComponent(q)}`);
        const json = await res.json();
        container.innerHTML = '';
        json.data.stops.forEach(s => {
            container.innerHTML += `<div class="station-card"><h3>${s.name}</h3><button onclick="viewTimes('${s.id}', '${s.name.replace(/'/g, "\\'")}')">Choisir une ligne</button></div>`;
        });
    } catch (e) { container.innerHTML = "Erreur recherche."; }
}

async function viewTimes(stationId, stationName) {
    const modal = document.getElementById('departureModal');
    const list = document.getElementById('departureList');
    document.getElementById('modalTitle').innerText = stationName;
    modal.style.display = 'block';
    list.innerHTML = 'Chargement des directions...';

    try {
        const res = await fetch(`${API_BASE}/departures-proxy/${stationId}`);
        const data = await res.json();
        list.innerHTML = '';

        // On utilise un Set pour grouper par couple (Ligne + Direction)
        const entriesSeen = new Set();
        
        data.departures.forEach(d => {
            const lineRef = d.lineRef.split('::')[1].replace(':', '');
            const direction = d.directionName;
            const uniqueKey = `${lineRef}|${direction}`;
            
            if (entriesSeen.has(uniqueKey)) return;
            entriesSeen.add(uniqueKey);

            // Trouver les infos visuelles de la ligne
            let lineInfo = null;
            data.stopPoint.children.forEach(c => {
                const found = c.lines.find(l => l.ref === lineRef);
                if (found) lineInfo = found;
            });

            if (!lineInfo) return;

            const item = document.createElement('div');
            item.className = 'departure-item line-selector';
            item.innerHTML = `
                <div class="line-info-row">
                    <span class="line-badge" style="background-color: ${lineInfo.backgroundColor}; color: ${lineInfo.textColor}">
                        ${lineInfo.name}
                    </span>
                    <div class="line-meta">
                        <strong>Vers ${direction}</strong>
                        <span>${lineInfo.mode.name.toUpperCase()}</span>
                    </div>
                </div>
                <button class="mini-add" onclick="trackLine('${stationId}', '${lineRef}', '${lineInfo.name}', '${direction}')">⭐ Suivre</button>
            `;
            list.appendChild(item);
        });
    } catch (e) { list.innerHTML = "Erreur chargement."; }
}

function trackLine(sId, lRef, lName, direction) {
    if (!user) return alert("Connectez-vous !");
    if (selectedSlots.length >= 3) return alert("Max 3 lignes.");
    
    const idFull = `${sId}|${lRef}|${direction}`;
    if (selectedSlots.some(s => s.idFull === idFull)) return alert("Déjà suivi.");

    selectedSlots.push({ idFull, label: `${lName} → ${direction}` });
    updateSelectionUI();
    closeModal();
}

function updateSelectionUI() {
    const list = document.getElementById('selection-list');
    if (!list) return;
    list.innerHTML = selectedSlots.map((s, i) => `
        <div class="sel-card">${s.label} <b onclick="removeSlot(${i})">×</b></div>
    `).join('');
}

function removeSlot(i) {
    selectedSlots.splice(i, 1);
    updateSelectionUI();
}

async function saveConfigToESP() {
    const res = await fetch(`${API_BASE}/update-config`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
            username: user.username,
            s1: selectedSlots[0]?.idFull || null,
            s2: selectedSlots[1]?.idFull || null,
            s3: selectedSlots[2]?.idFull || null
        })
    });
    if (res.ok) alert("✅ Configuration sauvegardée !");
}

function handleLogout() { localStorage.removeItem('minutex_user'); window.location.href = 'index.html'; }
function closeModal() { document.getElementById('departureModal').style.display = 'none'; }
