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
    } catch (err) { res.status(500).json({ error: "Utilisateur déjà existant" }); }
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

// --- PROFIL & CONFIG ---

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
    } finally { if (conn) conn.release(); }
});

app.post('/api/update-config', async (req, res) => {
    let conn;
    try {
        const { username, s1, s2, s3 } = req.body;
        conn = await pool.getConnection();
        await conn.query("UPDATE mx_users SET u_station1_id = ?, u_station2_id = ?, u_station3_id = ? WHERE u_username = ?", [s1, s2, s3, username]);
        res.json({ message: "Configuration sauvegardée" });
    } finally { if (conn) conn.release(); }
});

// Route ESP32 (Inchangée)
app.get('/api/esp-display/:username', async (req, res) => {
    let conn;
    try {
        conn = await pool.getConnection();
        const rows = await conn.query("SELECT u_station1_id, u_station2_id, u_station3_id FROM mx_users WHERE u_username = ?", [req.params.username]);
        const ids = [rows[0].u_station1_id, rows[0].u_station2_id, rows[0].u_station3_id];
        const display = [];
        for (const id of ids) {
            if (!id) { display.push({ n: "Vide", t: "--" }); continue; }
            const api = await axios.get(`https://ecrans-api.gwadz.fr/departures/${id}`);
            const dep = api.data.departures[0];
            const diff = Math.floor((new Date(dep.dateTime) - new Date()) / 60000);
            display.push({ n: api.data.stopPoint.name.substring(0, 15), t: diff <= 0 ? "0" : `${diff}` });
        }
        res.json(display);
    } catch (e) { res.status(500).json({ error: "Erreur" }); }
    finally { if (conn) conn.release(); }
});

app.listen(process.env.PORT || 3002, '0.0.0.0', () => console.log("MinuteX Server Running..."));
