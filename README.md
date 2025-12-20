
# Minutex

Ce projet consiste en l'affichage des prochains passages de transports en commun du réseau IDFM, l'affichage se fait une carte ESP-32

## Auteurs

- [@L4KK4S](https://www.github.com/L4KK4S)


## Installation

Pour installer ce projet, commencer par cloner ce repo et entrer dedans: 

```bash
git clone https://github.com/L4KK4S/minutex.git
cd minutex
```

Ensuite vous avez besoin d'une base de données, j'ai utilisé MariaDB, vous pouvez l'installer ainsi : 

```bash
sudo apt update
sudo apt install mariadb-server mariadb-client
sudo mysql_secure_installation
```

Voici le schéma de la bdd et son MLD:

![schemla de la bdd](readme_ressources/schema_bdd.png)

```sql
mx_users = (u_id INT, u_username VARCHAR(50), u_password_hash VARCHAR(50), u_station1_id VARCHAR(50), u_station2_id VARCHAR(50), u_station3_id VARCHAR(50));
```

J'ai ensuite créé ma table et mon user ainsi :

```sql
-- Création de la base de données
CREATE DATABASE IF NOT EXISTS minutex_db;
USE minutex_db;

-- Création de la table selon ton MLD
CREATE TABLE mx_users (
    u_id INT AUTO_INCREMENT PRIMARY KEY,
    u_username VARCHAR(50) NOT NULL UNIQUE,
    u_password_hash VARCHAR(255) NOT NULL,
    u_station1_id VARCHAR(255),
    u_station2_id VARCHAR(255),
    u_station3_id VARCHAR(255)
);

-- Création d'un utilisateur SQL pour l'application
CREATE USER 'mx_admin'@'%' IDENTIFIED BY 'ton_mot_de_passe_robuste';
GRANT ALL PRIVILEGES ON minutex_db.* TO 'mx_admin'@'%';
FLUSH PRIVILEGES;

EXIT;
```

Ensuite on set up le ``.env`` :

```text
# Configuration Réseau
PORT=3002
HOST=0.0.0.0

# Configuration Base de Données (MariaDB)
DB_HOST=localhost
DB_USER=mx_admin
DB_PASS=mot_de_passe_de_fou
DB_NAME=minutex_db
DB_PORT=3306

# Sécurité
BCRYPT_SALT=10
```

> [!CAUTION]
> Ajouter le .env au .gitignore

On installe ensuite les modules et on lance le serveur :

```bash
npm install
node server.js
```