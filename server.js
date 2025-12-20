require('dotenv').config();
const express = require('express');
const mariadb = require('mariadb');
const axios = require('axios');
const bcrypt = require('bcrypt');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static(path.join(__dirname, 'web')));

const pool = mariadb.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    port: parseInt(process.env.DB_PORT) || 3306,
    connectionLimit: 5
});

// --- AUTHENTIFICATION ---
app.post('/api/register', async (req, res) => {
    let conn;
    try {
        const { username, password } = req.body;
        const hash = await bcrypt.hash(password, 10);
        conn = await pool.getConnection();
        await conn.query("INSERT INTO mx_users (u_username, u_password_hash) VALUES (?, ?)", [username, hash]);
        res.status(201).json({ message: "Utilisateur créé" });
    } catch (err) { res.status(500).json({ error: "Erreur" }); }
    finally { if (conn) conn.release(); }
});

app.post('/api/login', async (req, res) => {
    let conn;
    try {
        const { username, password } = req.body;
        conn = await pool.getConnection();
        const rows = await conn.query("SELECT * FROM mx_users WHERE u_username = ?", [username]);
        if (rows.length > 0 && await bcrypt.compare(password, rows[0].u_password_hash)) {
            res.json({ success: true, user: { username: rows[0].u_username, s1: rows[0].u_station1_id, s2: rows[0].u_station2_id, s3: rows[0].u_station3_id } });
        } else { res.status(401).json({ error: "Identifiants incorrects" }); }
    } finally { if (conn) conn.release(); }
});

// --- CONFIGURATION ---
app.post('/api/update-config', async (req, res) => {
    let conn;
    try {
        const { username, s1, s2, s3 } = req.body;
        conn = await pool.getConnection();
        await conn.query("UPDATE mx_users SET u_station1_id = ?, u_station2_id = ?, u_station3_id = ? WHERE u_username = ?", [s1, s2, s3, username]);
        res.json({ message: "Sauvegardé" });
    } finally { if (conn) conn.release(); }
});

// --- MISE À JOUR PROFIL ---
app.post('/api/update-profile', async (req, res) => {
    let conn;
    try {
        const { oldUsername, newUsername, newPassword } = req.body;
        conn = await pool.getConnection();
        if (newPassword) {
            const hash = await bcrypt.hash(newPassword, 10);
            await conn.query("UPDATE mx_users SET u_username = ?, u_password_hash = ? WHERE u_username = ?", [newUsername, hash, oldUsername]);
        } else {
            await conn.query("UPDATE mx_users SET u_username = ? WHERE u_username = ?", [newUsername, oldUsername]);
        }
        res.json({ message: "Profil mis à jour" });
    } catch (err) { res.status(500).json({ error: "Erreur serveur" }); }
    finally { if (conn) conn.release(); }
});

// --- PROXY RECHERCHE ---
app.get('/api/search-proxy', async (req, res) => {
    try {
        const apiRes = await axios.get(`https://api-wagon.arno.cl/gantry/`, {
            params: { compatibilityDate: '2025-04-12', coordinates: '48.86,2.34', apiKey: 'lope', action: 'searchStops', q: req.query.q }
        });
        res.json(apiRes.data);
    } catch (err) { res.status(500).json({ error: "Erreur" }); }
});

app.get('/api/departures-proxy/:id', async (req, res) => {
    try {
        const apiRes = await axios.get(`https://ecrans-api.gwadz.fr/departures/${req.params.id}`);
        res.json(apiRes.data);
    } catch (err) { res.status(500).json({ error: "Erreur" }); }
});

// --- API FAVORIS & ESP32 ---
app.get('/api/esp-display/:username', async (req, res) => {
    let conn;
    try {
        conn = await pool.getConnection();
        const rows = await conn.query("SELECT u_station1_id, u_station2_id, u_station3_id FROM mx_users WHERE u_username = ?", [req.params.username]);
        const configs = [rows[0].u_station1_id, rows[0].u_station2_id, rows[0].u_station3_id];
        const results = [];

        for (const conf of configs) {
            if (!conf) { results.push({ line: "--", station: "Libre", times: [], color: "#ccc", direction: "Libre", type: "Libre" }); continue; }

            const [stationId, lineRef, directionName] = conf.split('|');
            const apiRes = await axios.get(`https://ecrans-api.gwadz.fr/departures/${stationId}`);
            const data = apiRes.data;

            let lineInfo = null;
            data.stopPoint.children.forEach(c => {
                const found = c.lines.find(l => l.ref === lineRef);
                if (found) lineInfo = found;
            });

            const departures = data.departures.filter(d =>
                d.lineRef.includes(lineRef) && d.directionName === directionName
            );

            const nextPassages = departures.slice(0, 2).map(d => {
                const diff = Math.floor((new Date(d.dateTime) - new Date()) / 60000);
                return diff <= 0 ? "0" : `${diff}`;
            });

            results.push({
                line: lineInfo ? lineInfo.name : "??",
                station: data.stopPoint.name, // Nom entier ici
                times: nextPassages,
                color: lineInfo ? lineInfo.backgroundColor : "#0066cc",
                textColor: lineInfo ? lineInfo.textColor : "#ffffff",
                type: lineInfo ? lineInfo.mode.name : "bus",
                direction: directionName || "Inconnue"
            });
        }
        res.json(results);
    } catch (e) { res.status(500).json({ error: "Erreur" }); }
    finally { if (conn) conn.release(); }
});

const PORT = 3002;
app.listen(PORT, '0.0.0.0', () => console.log(`🚀 Serveur Minutex : port ${PORT}`));
