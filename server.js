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

// Servir les fichiers statiques du dossier /web
app.use(express.static(path.join(__dirname, 'web')));

const pool = mariadb.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    port: parseInt(process.env.DB_PORT) || 3306,
    connectionLimit: 5
});

// --- API AUTHENTIFICATION ---

app.post('/api/register', async (req, res) => {
    let conn;
    try {
        const { username, password } = req.body;
        const saltRounds = parseInt(process.env.BCRYPT_SALT) || 10;
        const hash = await bcrypt.hash(password, saltRounds);
        conn = await pool.getConnection();
        await conn.query("INSERT INTO mx_users (u_username, u_password_hash) VALUES (?, ?)", [username, hash]);
        res.status(201).json({ message: "Utilisateur créé avec succès" });
    } catch (err) { 
        res.status(500).json({ error: "Nom d'utilisateur déjà pris ou erreur serveur" }); 
    } finally { 
        if (conn) conn.release(); 
    }
});

app.post('/api/login', async (req, res) => {
    let conn;
    try {
        const { username, password } = req.body;
        conn = await pool.getConnection();
        const rows = await conn.query("SELECT * FROM mx_users WHERE u_username = ?", [username]);
        
        if (rows.length > 0 && await bcrypt.compare(password, rows[0].u_password_hash)) {
            res.json({ 
                success: true, 
                username: rows[0].u_username, 
                s1: rows[0].u_station1_id, 
                s2: rows[0].u_station2_id, 
                s3: rows[0].u_station3_id 
            });
        } else { 
            res.status(401).json({ error: "Identifiants incorrects" }); 
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally { 
        if (conn) conn.release(); 
    }
});

// --- API CONFIGURATION STATIONS ---

app.post('/api/update-config', async (req, res) => {
    let conn;
    try {
        const { username, s1, s2, s3 } = req.body;
        conn = await pool.getConnection();
        await conn.query(
            "UPDATE mx_users SET u_station1_id = ?, u_station2_id = ?, u_station3_id = ? WHERE u_username = ?", 
            [s1, s2, s3, username]
        );
        res.json({ message: "Configuration mise à jour pour l'ESP32" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally { 
        if (conn) conn.release(); 
    }
});

// --- ROUTE DÉDIÉE ESP32 (Format ultra-léger) ---

app.get('/api/esp-display/:username', async (req, res) => {
    let conn;
    try {
        conn = await pool.getConnection();
        const rows = await conn.query(
            "SELECT u_station1_id, u_station2_id, u_station3_id FROM mx_users WHERE u_username = ?", 
            [req.params.username]
        );
        
        if (rows.length === 0) return res.status(404).json({ error: "User not found" });

        const ids = [rows[0].u_station1_id, rows[0].u_station2_id, rows[0].u_station3_id];
        const displayData = [];

        for (const id of ids) {
            if (!id) {
                displayData.push({ n: "Libre", t: "--" });
                continue;
            }
            try {
                const apiRes = await axios.get(`https://ecrans-api.gwadz.fr/departures/${id}`);
                const nextDep = apiRes.data.departures[0];
                const diff = Math.floor((new Date(nextDep.dateTime) - new Date()) / 60000);
                
                displayData.push({
                    n: apiRes.data.stopPoint.name.substring(0, 15), // Nom court
                    t: diff <= 0 ? "0" : `${diff}` // Temps en minutes uniquement
                });
            } catch (e) {
                displayData.push({ n: "Erreur API", t: "!!" });
            }
        }
        res.json(displayData);
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    } finally { 
        if (conn) conn.release(); 
    }
});

const PORT = process.env.PORT || 3002;
const HOST = process.env.HOST || '0.0.0.0';

app.listen(PORT, HOST, () => {
    console.log(`🚀 Serveur MinuteX : http://${HOST}:${PORT}`);
});