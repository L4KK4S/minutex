const CORS_PROXY = "https://corsproxy.io/?";
let currentDepartures = []; 
let activeFilter = null;

async function performSearch() {
    const query = document.getElementById('stationInput').value.trim();
    const resultsContainer = document.getElementById('results');
    if (!query) return;

    resultsContainer.innerHTML = '<p>Recherche en cours...</p>';
    const url = `${CORS_PROXY}${encodeURIComponent(`https://api-wagon.arno.cl/gantry/?compatibilityDate=2024-04-12&coordinates=48.86%2C2.34&apiKey=lope&action=searchStops&q=${query}`)}`;

    try {
        const response = await fetch(url);
        const json = await response.json();
        const stations = json.data?.stops || [];

        resultsContainer.innerHTML = stations.length ? '' : '<p>Aucun arrêt trouvé.</p>';
        stations.forEach(station => {
            const card = document.createElement('div');
            card.className = 'station-card';
            card.innerHTML = `
                <h3>${station.name}</h3>
                <p><small>ID: ${station.id}</small></p>
                <button class="btn-detail" onclick="openDepartures('${station.id}', '${station.name.replace(/'/g, "\\'")}')">Voir les horaires</button>
            `;
            resultsContainer.appendChild(card);
        });
    } catch (e) { resultsContainer.innerHTML = "Erreur de connexion."; }
}

async function openDepartures(stationId, stationName) {
    const modal = document.getElementById('departureModal');
    const optionsDiv = document.getElementById('transportOptions');
    const listDiv = document.getElementById('departureList');
    
    document.getElementById('modalTitle').innerText = stationName;
    optionsDiv.innerHTML = 'Chargement...';
    listDiv.innerHTML = '';
    modal.style.display = "block";
    activeFilter = null; // Reset du filtre à l'ouverture

    const url = `${CORS_PROXY}${encodeURIComponent(`https://ecrans-api.gwadz.fr/departures/${stationId}`)}`;

    try {
        const response = await fetch(url);
        const data = await response.json();
        currentDepartures = data.departures;

        // Création des badges de filtre
        optionsDiv.innerHTML = '';
        data.stopPoint.lines.forEach(line => {
            const badge = document.createElement('span');
            badge.className = 'badge';
            badge.style.backgroundColor = line.backgroundColor;
            badge.style.color = line.textColor;
            badge.innerText = `${line.mode.name} ${line.name}`;
            
            // On stocke l'ID simplifié (ex: C01140) dans l'élément
            badge.setAttribute('data-line-id', line.ref);
            
            badge.onclick = () => toggleFilter(line.ref, badge);
            optionsDiv.appendChild(badge);
        });

        renderDepartures();
    } catch (e) { optionsDiv.innerHTML = "Erreur de chargement."; }
}

function calculateMinutes(isoString) {
    const now = new Date();
    const depTime = new Date(isoString);
    const diffMs = depTime - now;
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return "À l'approche";
    if (diffMins > 60) {
        const h = Math.floor(diffMins / 60);
        const m = diffMins % 60;
        return `${h}h ${m}min`;
    }
    return `${diffMins} min`;
}

function renderDepartures() {
    const listDiv = document.getElementById('departureList');
    listDiv.innerHTML = '';

    currentDepartures.forEach(dep => {
        // CORRECTION DU FILTRE : On vérifie si l'ID de la ligne est contenu dans lineRef
        // dep.lineRef ressemble à "STIF:Line::C01140:"
        const isVisible = !activeFilter || dep.lineRef.includes(activeFilter);
        
        if (isVisible) {
            const depTime = new Date(dep.dateTime);
            const clock = depTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            const remaining = calculateMinutes(dep.dateTime);

            const item = document.createElement('div');
            item.className = 'departure-item';
            item.innerHTML = `
                <div class="dest-info">
                    <strong>${dep.shortDestinationLabel}</strong>
                    <small>Direction: ${dep.directionName}</small>
                </div>
                <div class="time-box">
                    <span class="clock">${clock}</span>
                    <span class="minutes">${remaining}</span>
                </div>
            `;
            listDiv.appendChild(item);
        }
    });

    if (listDiv.innerHTML === '') {
        listDiv.innerHTML = '<p style="text-align:center; padding:20px;">Aucun passage pour cette ligne.</p>';
    }
}

function toggleFilter(lineId, badgeElement) {
    // Si on reclique sur le même filtre, on l'enlève
    if (activeFilter === lineId) {
        activeFilter = null;
        badgeElement.classList.remove('active');
    } else {
        // On nettoie les autres badges
        document.querySelectorAll('.badge').forEach(b => b.classList.remove('active'));
        // On active le nouveau
        activeFilter = lineId;
        badgeElement.classList.add('active');
    }
    renderDepartures();
}

function closeModal() { document.getElementById('departureModal').style.display = "none"; }