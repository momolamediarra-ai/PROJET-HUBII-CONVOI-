const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const { createClient } = require("@libsql/client");

require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

// Faire confiance aux proxys d'hébergement (Vercel, Railway, etc.)
app.set("trust proxy", 1);

// Autoriser les requêtes cross-origin
app.use(cors());

// Permettre de recevoir du JSON
app.use(express.json());

// =============================================================================
// BLOCAGE GLOBAL DU SITE (Clôturé depuis le 5 décembre 2026)
// Définir SITE_ACTIF=true dans .env pour réactiver le site si nécessaire.
// =============================================================================
const SITE_BLOQUE = process.env.SITE_ACTIF !== "true";

const HTML_SITE_BLOQUE = `<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Site clôturé | Convoi Petit Paradis — CORA EVENTS</title>
    <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            background: #100E10;
            color: #FBF8F3;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            padding: 24px;
        }
        .lock-card {
            max-width: 520px;
            width: 100%;
            background: #181517;
            border: 1.5px solid #C59A44;
            border-radius: 18px;
            padding: 40px 28px;
            text-align: center;
            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
        }
        .lock-badge {
            display: inline-block;
            background: rgba(220, 38, 38, 0.16);
            color: #FCA5A5;
            border: 1px solid rgba(248, 113, 113, 0.45);
            padding: 6px 14px;
            border-radius: 999px;
            font-size: 12px;
            font-weight: 700;
            letter-spacing: 0.8px;
            text-transform: uppercase;
            margin-bottom: 18px;
        }
        .lock-icon { font-size: 46px; margin-bottom: 14px; }
        h1 { font-size: 24px; font-weight: 800; color: #FBF8F3; margin-bottom: 12px; }
        p { font-size: 15px; line-height: 1.6; color: #D3CAD0; margin-bottom: 20px; }
        .lock-meta {
            background: rgba(197, 154, 68, 0.1);
            border: 1px dashed rgba(197, 154, 68, 0.45);
            border-radius: 10px;
            padding: 12px 16px;
            font-size: 13.5px;
            color: #DFBA73;
        }
    </style>
</head>
<body>
    <main class="lock-card">
        <div class="lock-icon">🔒</div>
        <span class="lock-badge">Site Désactivé</span>
        <h1>Site clôturé depuis le 5 décembre 2026</h1>
        <p>
            Cette plateforme n'est plus active depuis le <strong>5 décembre 2026</strong>.
            Les réservations et l'accès en ligne au Convoi Petit Paradis sont définitivement fermés.
        </p>
        <div class="lock-meta">
            CORA EVENTS — Pour toute question, contactez nos délégués au <strong>05 03 52 61 91</strong>.
        </div>
    </main>
</body>
</html>`;

app.use((req, res, next) => {
    if (!SITE_BLOQUE) return next();

    // Laisser passer uniquement les images/styles si déjà demandés, bloquer tout le reste
    if (req.path.startsWith("/api/")) {
        return res.status(503).json({
            success: false,
            blocked: true,
            message: "Site bloqué : la plateforme n'est plus active depuis le 5 décembre 2026."
        });
    }

    return res.status(503).type("html").send(HTML_SITE_BLOQUE);
});

// Afficher les fichiers du site
app.use(express.static(__dirname));

// Donner accès aux fichiers JavaScript
app.use("/js", express.static(__dirname + "/js"));

// Connexion à Turso. En local, TURSO_DATABASE_URL peut rester vide pour utiliser database.db.
const db = createClient({
    url: process.env.TURSO_DATABASE_URL || "file:database.db",
    authToken: process.env.TURSO_AUTH_TOKEN
});

let databaseReadyPromise;

async function initDatabase() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS reservations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nom TEXT NOT NULL,
            email TEXT,
            telephone TEXT NOT NULL,
            commune TEXT,
            point_rassemblement TEXT,
            ticket TEXT NOT NULL,
            quantite INTEGER NOT NULL,
            prix_unitaire INTEGER NOT NULL,
            total INTEGER NOT NULL,
            statut TEXT DEFAULT 'EN_ATTENTE',
            date_creation DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    try {
        await db.execute(`ALTER TABLE reservations ADD COLUMN email TEXT`);
    } catch (e) {
        // Colonne déjà présente
    }

    try {
        await db.execute(`ALTER TABLE reservations ADD COLUMN commune TEXT`);
    } catch (e) {
        // Colonne déjà présente
    }

    try {
        await db.execute(`ALTER TABLE reservations ADD COLUMN point_rassemblement TEXT`);
    } catch (e) {
        // Colonne déjà présente
    }
}

function ensureDatabase() {
    if (!databaseReadyPromise) {
        databaseReadyPromise = initDatabase();
    }

    return databaseReadyPromise;
}

async function runQuery(sql, args = []) {
    await ensureDatabase();
    return db.execute({ sql, args });
}

async function getOne(sql, args = []) {
    const result = await runQuery(sql, args);
    return result.rows[0] || null;
}

function getAll(sql, args = []) {
    return runQuery(sql, args).then((result) => result.rows);
}

function getAdminEmail() {
    return process.env.ADMIN_EMAIL || "admin@coraevents.ci";
}

function getAdminPassword() {
    return process.env.ADMIN_PASSWORD || "CoraEvents2026";
}

function getSessionSecret() {
    return process.env.SESSION_SECRET || "petit-paradis-secret-local";
}

function getPrixUnitaire() {
    // Prix officiel par passager (FCFA). Le serveur reste la seule source de vérité (SEC-04).
    return Number(process.env.PRIX_UNITAIRE) || 3030;
}

function getCapaciteTotale() {
    // Plafond de places du convoi (SEC-05). 0 ou absent = aucune limite.
    return Number(process.env.CAPACITE_TOTALE) || 0;
}

async function getPlacesUtilisees() {
    const row = await getOne(`
        SELECT COALESCE(SUM(quantite), 0) AS total
        FROM reservations
        WHERE statut IS NULL OR statut != 'ANNULÉ'
    `);
    return Number(row ? row.total : 0) || 0;
}

function safeCompare(value, expected) {
    const left = Buffer.from(String(value || ""));
    const right = Buffer.from(String(expected || ""));

    if (left.length !== right.length) {
        return false;
    }

    return crypto.timingSafeEqual(left, right);
}

function createAdminToken() {
    return crypto
        .createHmac("sha256", getSessionSecret())
        .update(getAdminEmail())
        .digest("hex");
}

function parseCookies(req) {
    const header = req.headers.cookie || "";

    return header.split(";").reduce((cookies, item) => {
        const index = item.indexOf("=");
        if (index === -1) return cookies;

        const key = item.slice(0, index).trim();
        const value = item.slice(index + 1).trim();
        cookies[key] = decodeURIComponent(value);
        return cookies;
    }, {});
}

function isAdminAuthenticated(req) {
    const cookies = parseCookies(req);
    return safeCompare(cookies.cora_admin_token, createAdminToken());
}

function adminCookie(value, maxAge) {
    const secure = process.env.NODE_ENV === "production" ? " Secure;" : "";
    return `cora_admin_token=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge};${secure}`;
}

function requireAdmin(req, res, next) {
    if (!isAdminAuthenticated(req)) {
        return res.status(401).json({
            success: false,
            message: "Accès administrateur requis."
        });
    }

    next();
}

// Route de test
app.get("/api/test", async (req, res) => {
    try {
        await ensureDatabase();
        res.json({
            success: true,
            message: "Serveur Petit Paradis opérationnel avec Turso 🚀"
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: "Erreur de connexion à la base de données : " + err.message
        });
    }
});

// --- SÉCURITÉ & RATE LIMITING ADMIN ---
const loginAttempts = new Map();
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_PERIOD_MS = 15 * 60 * 1000; // 15 minutes

function checkLoginRateLimit(ip) {
    const record = loginAttempts.get(ip);
    if (!record) return { allowed: true };

    const now = Date.now();
    if (record.lockedUntil && record.lockedUntil > now) {
        const remainingMinutes = Math.ceil((record.lockedUntil - now) / 60000);
        return {
            allowed: false,
            message: `Trop de tentatives échouées. Accès temporairement verrouillé pour des raisons de sécurité. Réessayez dans ${remainingMinutes} minute(s).`
        };
    }

    if (record.lockedUntil && record.lockedUntil <= now) {
        loginAttempts.delete(ip);
        return { allowed: true };
    }

    return { allowed: true };
}

function recordLoginFailure(ip) {
    const now = Date.now();
    const record = loginAttempts.get(ip) || { count: 0, firstAttempt: now };
    record.count += 1;
    record.lastAttempt = now;

    if (record.count >= MAX_LOGIN_ATTEMPTS) {
        record.lockedUntil = now + LOCKOUT_PERIOD_MS;
    }

    loginAttempts.set(ip, record);
}

function resetLoginAttempts(ip) {
    loginAttempts.delete(ip);
}

// Connexion administrateur avec protection brute-force
app.post("/api/admin/login", (req, res) => {
    const clientIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "local";
    const rateCheck = checkLoginRateLimit(clientIp);
    if (!rateCheck.allowed) {
        return res.status(429).json({
            success: false,
            message: rateCheck.message
        });
    }

    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({
            success: false,
            message: "Remplissez tous les champs, s'il vous plaît."
        });
    }

    const emailCorrect = safeCompare(email.trim(), getAdminEmail());
    const passwordCorrect = safeCompare(password, getAdminPassword());

    if (!emailCorrect || !passwordCorrect) {
        recordLoginFailure(clientIp);
        const record = loginAttempts.get(clientIp);
        const remainingAttempts = MAX_LOGIN_ATTEMPTS - (record ? record.count : 1);

        return res.status(401).json({
            success: false,
            message: remainingAttempts > 0
                ? `Identifiants incorrects. (${remainingAttempts} tentative(s) restante(s))`
                : "Identifiants incorrects. Accès verrouillé pendant 15 minutes."
        });
    }

    resetLoginAttempts(clientIp);
    res.setHeader("Set-Cookie", adminCookie(createAdminToken(), 60 * 60 * 24 * 7));
    res.json({
        success: true,
        message: "Connexion réussie !"
    });
});

// Vérifier si l'administrateur est connecté
app.get("/api/admin/me", (req, res) => {
    if (!isAdminAuthenticated(req)) {
        return res.status(401).json({
            success: false,
            message: "Non connecté."
        });
    }

    res.json({
        success: true,
        admin: {
            id: 1,
            email: getAdminEmail()
        }
    });
});

// Déconnexion administrateur
app.post("/api/admin/logout", (req, res) => {
    res.setHeader("Set-Cookie", adminCookie("", 0));
    res.json({
        success: true,
        message: "Déconnexion réussie."
    });
});

// Enregistrer une réservation — montants calculés côté serveur (SEC-04) & plafond de places atomique (SEC-05)
app.post("/api/reservations", async (req, res) => {
    try {
        const {
            nom,
            email,
            telephone,
            commune,
            point_rassemblement,
            ticket,
            quantite
        } = req.body;

        if (!nom || !telephone) {
            return res.status(400).json({
                success: false,
                message: "Il nous faut votre nom et votre numéro de téléphone, s'il vous plaît."
            });
        }

        const safeNom = String(nom).trim().slice(0, 120);
        const safeTelephone = String(telephone).replace(/[^0-9+]/g, "").trim();
        const safeEmail = String(email || "").trim().slice(0, 160);
        const safeTicket = ticket ? String(ticket).slice(0, 80) : "Pass Convoi Petit Paradis";
        const safeCommune = String(commune || "Non précisée").slice(0, 60);
        const safePoint = String(point_rassemblement || "Point de sa commune").slice(0, 120);

        if (safeNom.length < 2) {
            return res.status(400).json({
                success: false,
                message: "Votre nom semble trop court — écrivez-le en entier, s'il vous plaît."
            });
        }

        if (safeTelephone.length < 8 || safeTelephone.length > 15) {
            return res.status(400).json({
                success: false,
                message: "Ce numéro de téléphone n'est pas valide (8 à 15 chiffres). Vérifiez, s'il vous plaît."
            });
        }

        if (safeEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeEmail)) {
            return res.status(400).json({
                success: false,
                message: "L'adresse email ne semble pas bonne — vérifiez-la, s'il vous plaît."
            });
        }

        const quantiteNum = Number(quantite);
        if (!Number.isInteger(quantiteNum) || quantiteNum < 1 || quantiteNum > 10) {
            return res.status(400).json({
                success: false,
                message: "Quantité invalide : de 1 à 10 passagers par réservation. Pour un groupe plus grand, appelez-nous directement."
            });
        }

        // SEC-04 : le prix et le total sont calculés ici — jamais depuis les valeurs envoyées par le client
        const prixUnitaire = getPrixUnitaire();
        const totalCalcule = quantiteNum * prixUnitaire;

        // Anti-doublon : réutiliser une réservation identique déjà en attente
        const recentPending = await getOne(`
            SELECT id, statut FROM reservations
            WHERE telephone = ? AND nom = ? AND statut = 'EN_ATTENTE'
            ORDER BY id DESC LIMIT 1
        `, [safeTelephone, safeNom]);

        if (recentPending) {
            return res.json({
                success: true,
                reservation_id: Number(recentPending.id),
                message: "Réservation en attente existante réutilisée.",
                is_duplicate: true
            });
        }

        const capacite = getCapaciteTotale();
        let result;

        if (capacite > 0) {
            // SEC-05 : insertion conditionnelle atomique — refusée si le plafond de places serait dépassé
            result = await runQuery(`
                INSERT INTO reservations
                (nom, email, telephone, commune, point_rassemblement, ticket, quantite, prix_unitaire, total)
                SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
                WHERE (SELECT COALESCE(SUM(quantite), 0) FROM reservations WHERE statut IS NULL OR statut != 'ANNULÉ') + ? <= ?
            `, [
                safeNom,
                safeEmail,
                safeTelephone,
                safeCommune,
                safePoint,
                safeTicket,
                quantiteNum,
                prixUnitaire,
                totalCalcule,
                quantiteNum,
                capacite
            ]);

            if (Number(result.rowsAffected) === 0) {
                const restantes = Math.max(capacite - await getPlacesUtilisees(), 0);
                return res.status(409).json({
                    success: false,
                    message: restantes > 0
                        ? `Il ne reste que ${restantes} place(s) pour ${quantiteNum} passager(s) demandé(s). Réduisez la quantité ou appelez-nous vite.`
                        : "Le convoi est complet : toutes les places sont déjà prises. Merci de votre compréhension !",
                    places_restantes: restantes
                });
            }
        } else {
            result = await runQuery(`
                INSERT INTO reservations
                (nom, email, telephone, commune, point_rassemblement, ticket, quantite, prix_unitaire, total)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                safeNom,
                safeEmail,
                safeTelephone,
                safeCommune,
                safePoint,
                safeTicket,
                quantiteNum,
                prixUnitaire,
                totalCalcule
            ]);
        }

        res.json({
            success: true,
            reservation_id: Number(result.lastInsertRowid),
            prix_unitaire: prixUnitaire,
            total: totalCalcule,
            message: "Réservation enregistrée avec succès."
        });
    } catch (err) {
        console.error("Erreur enregistrement réservation :", err);
        res.status(500).json({
            success: false,
            message: "Erreur lors de l'enregistrement : " + err.message
        });
    }
});

// Occupation des places (agrégats publics, aucune donnée personnelle) — SEC-05
app.get("/api/capacite", async (req, res) => {
    try {
        const capacite = getCapaciteTotale();
        const utilisees = await getPlacesUtilisees();

        const rows = await getAll(`
            SELECT commune, COALESCE(SUM(quantite), 0) AS passagers
            FROM reservations
            WHERE statut IS NULL OR statut != 'ANNULÉ'
            GROUP BY commune
        `);

        const parCommune = {};
        rows.forEach((row) => {
            parCommune[row.commune || "Non précisée"] = Number(row.passagers) || 0;
        });

        res.json({
            success: true,
            capacite_totale: capacite,
            places_utilisees: utilisees,
            places_restantes: capacite > 0 ? Math.max(capacite - utilisees, 0) : null,
            par_commune: parCommune
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: "Erreur lors du calcul de l'occupation des places : " + err.message
        });
    }
});

// Récupérer toutes les réservations
app.get("/api/reservations", requireAdmin, async (req, res) => {
    try {
        const reservations = await getAll(`
            SELECT *
            FROM reservations
            ORDER BY id DESC
        `);

        res.json(reservations);
    } catch (err) {
        res.status(500).json({
            success: false,
            message: "Erreur lors du chargement des réservations : " + err.message
        });
    }
});

// Récupérer une réservation par son ID
app.get("/api/reservations/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);
        const reservation = await getOne(`
            SELECT *
            FROM reservations
            WHERE id = ?
        `, [id]);

        if (!reservation) {
            return res.status(404).json({
                success: false,
                message: "Réservation introuvable."
            });
        }

        res.json({
            success: true,
            reservation: reservation
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: "Erreur lors du chargement de la réservation : " + err.message
        });
    }
});

// --- SERVICE D'ENVOI D'EMAILS DE CONFIRMATION DE TICKET ---
async function envoyerTicketEmail(reservation) {
    if (!reservation || !reservation.email) {
        return { success: false, message: "Aucune adresse e-mail fournie pour cette réservation." };
    }

    const emailDest = String(reservation.email).trim();
    if (!emailDest || !emailDest.includes("@")) {
        return { success: false, message: "Adresse e-mail invalide." };
    }

    const siteUrl = (process.env.SITE_URL || "https://convoi-petit-paris.store").replace(/\/$/, "");
    const ticketUrl = `${siteUrl}/recu.html?id=${reservation.id}`;
    const codeDossier = `#PP-${String(reservation.id).padStart(4, "0")}`;
    const qrCodeImg = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(ticketUrl)}`;
    const nomClient = reservation.nom || "Passager";
    const quantite = reservation.quantite || 1;
    const placesLabel = quantite > 1 ? `${quantite} places réservées` : "1 place réservée";
    const totalMontant = `${(Number(reservation.total) || (quantite * 3030)).toLocaleString("fr-FR")} FCFA`;
    const lieuRassemblement = reservation.point_rassemblement || "Point de rassemblement de votre commune";

    const sujet = `🎫 Votre Pass Officiel Validé — Convoi Petit Paradis (${codeDossier})`;

    const htmlContenu = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Votre Pass Officiel — Convoi Petit Paradis</title>
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #F8F5EE; margin: 0; padding: 20px 10px; color: #100E10; }
    .email-container { max-width: 580px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; overflow: hidden; border: 1px solid #E8DFD1; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
    .header { background: #100E10; padding: 26px 20px; text-align: center; border-bottom: 3px solid #C59A44; }
    .header h1 { color: #FBF8F3; font-size: 20px; margin: 0 0 6px 0; letter-spacing: 1px; font-weight: 800; }
    .header p { color: #C59A44; font-size: 12px; margin: 0; font-weight: bold; text-transform: uppercase; letter-spacing: 1.5px; }
    .content { padding: 28px 22px; }
    .badge-success { display: inline-block; background: #DCFCE7; color: #15803D; padding: 6px 14px; border-radius: 20px; font-weight: bold; font-size: 13px; margin-bottom: 16px; border: 1px solid #86EFAC; }
    .ticket-box { background: #FAF7F2; border: 2px dashed #C59A44; border-radius: 12px; padding: 20px; text-align: center; margin: 20px 0; }
    .ticket-ref { font-size: 22px; font-weight: 900; color: #100E10; letter-spacing: 1.5px; margin-bottom: 6px; }
    .qr-image { width: 170px; height: 170px; margin: 12px auto; display: block; border-radius: 8px; border: 2px solid #100E10; background: #FFFFFF; padding: 6px; }
    .details-table { width: 100%; border-collapse: collapse; margin: 18px 0; text-align: left; font-size: 14px; }
    .details-table td { padding: 9px 4px; border-bottom: 1px solid #EFE8DC; }
    .details-table td.label { color: #6E685F; width: 42%; }
    .details-table td.value { font-weight: bold; color: #100E10; }
    .btn-action { display: block; max-width: 320px; margin: 24px auto 10px auto; background: #C59A44; color: #100E10 !important; text-align: center; padding: 15px 20px; border-radius: 30px; font-weight: 800; font-size: 15px; text-decoration: none; box-shadow: 0 4px 14px rgba(197, 154, 68, 0.35); }
    .footer { background: #F8F5EE; padding: 18px 20px; text-align: center; font-size: 12px; color: #8C8479; line-height: 1.5; border-top: 1px solid #E8DFD1; }
  </style>
</head>
<body>
  <div class="email-container">
    <div class="header">
      <p>Cora Events présente</p>
      <h1>CONVOI PETIT PARADIS</h1>
    </div>
    <div class="content">
      <div style="text-align: center;">
        <div class="badge-success">🔒 BILLET SÉCURISÉ & CERTIFIÉ</div>
      </div>
      <h2 style="font-size: 18px; margin: 8px 0 12px 0;">Bonjour ${nomClient},</h2>
      <p style="font-size: 14px; line-height: 1.5; color: #3A3530; margin: 0 0 16px 0;">
        Votre réservation a été <strong>validée avec succès</strong> par l'administrateur ! Voici votre pass d'embarquement officiel ainsi que votre QR Code de contrôle d'accès.
      </p>

      <div class="ticket-box">
        <div class="ticket-ref">${codeDossier}</div>
        <p style="font-size: 12px; color: #6E685F; margin: 0 0 8px 0;">Présentez ce QR Code aux délégués le jour de l'embarquement :</p>
        <img src="${qrCodeImg}" alt="QR Code ${codeDossier}" class="qr-image" />
        <p style="font-size: 11.5px; color: #8C8479; margin: 6px 0 0 0;">Ce QR Code est unique et certifié conforme.</p>
      </div>

      <table class="details-table">
        <tr>
          <td class="label">Titulaire :</td>
          <td class="value">${nomClient}</td>
        </tr>
        <tr>
          <td class="label">Passagers :</td>
          <td class="value">${placesLabel}</td>
        </tr>
        <tr>
          <td class="label">Montant Payé :</td>
          <td class="value" style="color: #15803D;">${totalMontant} (Validé)</td>
        </tr>
        <tr>
          <td class="label">Rassemblement :</td>
          <td class="value" style="color: #9A7426;">${lieuRassemblement}</td>
        </tr>
        <tr>
          <td class="label">Date du convoi :</td>
          <td class="value">Dimanche 13 Décembre 2026 à 08h30</td>
        </tr>
      </table>

      <a href="${ticketUrl}" target="_blank" class="btn-action">
        AFFICHER MON TICKET OFFICIEL (PDF) →
      </a>
      <p style="text-align: center; font-size: 12px; color: #8C8479; margin-top: 6px;">Lien direct : <a href="${ticketUrl}" style="color: #9A7426;">${ticketUrl}</a></p>
    </div>
    <div class="footer">
      <p style="margin: 0 0 6px 0;"><strong>CORA EVENTS — Convoi Petit Paradis</strong></p>
      <p style="margin: 0;">📍 <em>Rappel :</em> Rendez-vous directement à votre point de rassemblement (${lieuRassemblement}) à 08h30 précises. Hommes à l'avant, femmes à l'arrière — bon voyage à tous !</p>
    </div>
  </div>
</body>
</html>`;

    // 1. Envoi via RESEND API (HTTP direct, recommandé)
    if (process.env.RESEND_API_KEY) {
        try {
            const fromEmail = process.env.EMAIL_FROM || "Convoi Petit Paradis <onboarding@resend.dev>";
            const resendRes = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${process.env.RESEND_API_KEY}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    from: fromEmail,
                    to: [emailDest],
                    subject: sujet,
                    html: htmlContenu
                })
            });
            const resendData = await resendRes.json();
            if (resendRes.ok) {
                console.log(`[EMAIL] Billet ${codeDossier} envoyé avec succès à ${emailDest} via Resend (${resendData.id})`);
                return { success: true, provider: "resend", id: resendData.id };
            } else {
                console.error("[EMAIL] Erreur Resend API:", resendData);
                return { success: false, message: resendData.message || "Erreur Resend" };
            }
        } catch (errResend) {
            console.error("[EMAIL] Erreur connexion Resend:", errResend);
            return { success: false, message: errResend.message };
        }
    }

    // 2. Envoi via BREVO API (HTTP direct)
    if (process.env.BREVO_API_KEY) {
        try {
            const brevoRes = await fetch("https://api.brevo.com/v3/smtp/email", {
                method: "POST",
                headers: {
                    "api-key": process.env.BREVO_API_KEY,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    sender: {
                        name: process.env.EMAIL_FROM_NAME || "Convoi Petit Paradis",
                        email: process.env.EMAIL_FROM || "contact@convoi-petit-paris.store"
                    },
                    to: [{ email: emailDest, name: nomClient }],
                    subject: sujet,
                    htmlContent: htmlContenu
                })
            });
            const brevoData = await brevoRes.json();
            if (brevoRes.ok) {
                console.log(`[EMAIL] Billet ${codeDossier} envoyé avec succès à ${emailDest} via Brevo`);
                return { success: true, provider: "brevo", id: brevoData.messageId };
            } else {
                console.error("[EMAIL] Erreur Brevo API:", brevoData);
                return { success: false, message: brevoData.message || "Erreur Brevo" };
            }
        } catch (errBrevo) {
            console.error("[EMAIL] Erreur connexion Brevo:", errBrevo);
            return { success: false, message: errBrevo.message };
        }
    }

    // 3. Envoi via SMTP classique (Nodemailer : Gmail, Hostinger, etc.)
    if (process.env.SMTP_USER && (process.env.SMTP_PASS || process.env.SMTP_PASSWORD)) {
        try {
            const nodemailer = require("nodemailer");
            const transporter = nodemailer.createTransport({
                host: process.env.SMTP_HOST || "smtp.gmail.com",
                port: Number(process.env.SMTP_PORT) || (process.env.SMTP_SECURE === "true" ? 465 : 587),
                secure: process.env.SMTP_SECURE === "true",
                auth: {
                    user: process.env.SMTP_USER,
                    pass: process.env.SMTP_PASS || process.env.SMTP_PASSWORD
                }
            });

            const info = await transporter.sendMail({
                from: process.env.EMAIL_FROM || `"Convoi Petit Paradis" <${process.env.SMTP_USER}>`,
                to: emailDest,
                subject: sujet,
                html: htmlContenu
            });

            console.log(`[EMAIL] Billet ${codeDossier} envoyé avec succès à ${emailDest} via SMTP (${info.messageId})`);
            return { success: true, provider: "smtp", id: info.messageId };
        } catch (smtpErr) {
            console.error("[EMAIL] Erreur Nodemailer SMTP:", smtpErr);
            return { success: false, message: smtpErr.message };
        }
    }

    // 4. Si aucune clé e-mail configurée dans .env
    console.log(`[EMAIL SIMULATION] Billet ${codeDossier} généré pour ${emailDest}. Lien du ticket : ${ticketUrl}`);
    return {
        success: false,
        simulation: true,
        message: "E-mail prêt, mais aucun compte d'envoi (.env) n'est configuré (RESEND_API_KEY ou SMTP)."
    };
}

// Marquer une réservation comme validée (par l'administrateur / délégué - Idempotent + Envoi Email Automatique)
app.put("/api/reservations/:id/payer", requireAdmin, async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!id || isNaN(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Identifiant de réservation invalide."
            });
        }

        const reservation = await getOne(`
            SELECT * FROM reservations
            WHERE id = ?
        `, [id]);

        if (!reservation) {
            return res.status(404).json({
                success: false,
                message: "Réservation introuvable."
            });
        }

        const dejaValide = reservation.statut === "PAYÉ";

        if (!dejaValide) {
            await runQuery(`
                UPDATE reservations
                SET statut = 'PAYÉ'
                WHERE id = ? AND (statut != 'PAYÉ' OR statut IS NULL)
            `, [id]);
        }

        const updated = await getOne(`
            SELECT * FROM reservations
            WHERE id = ?
        `, [id]);

        // Envoi automatique du billet par e-mail (si un service d'envoi est configuré)
        let emailRes = { success: false };
        const hasEmailService = process.env.RESEND_API_KEY || process.env.BREVO_API_KEY || (process.env.SMTP_USER && (process.env.SMTP_PASS || process.env.SMTP_PASSWORD));
        if (!dejaValide && hasEmailService && updated && updated.email) {
            try {
                emailRes = await envoyerTicketEmail(updated);
            } catch (mailErr) {
                console.error("Erreur envoi email automatique:", mailErr);
                emailRes = { success: false, message: mailErr.message };
            }
        }

        res.json({
            success: true,
            dejaValide: dejaValide,
            message: emailRes.success
                ? `Réservation validée avec succès ! Billet envoyé par e-mail à ${updated.email}.`
                : "Réservation validée avec succès !",
            email_envoye: emailRes.success,
            email_destinataire: updated ? updated.email : null
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: "Erreur lors de la validation : " + err.message
        });
    }
});

// Renvoyer le billet par email à la demande de l'administrateur
app.post("/api/reservations/:id/renvoyer-email", requireAdmin, async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!id || isNaN(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Identifiant de réservation invalide."
            });
        }

        const reservation = await getOne(`
            SELECT * FROM reservations
            WHERE id = ?
        `, [id]);

        if (!reservation) {
            return res.status(404).json({
                success: false,
                message: "Réservation introuvable."
            });
        }

        if (!reservation.email) {
            return res.status(400).json({
                success: false,
                message: "Cette réservation n'a aucune adresse e-mail enregistrée."
            });
        }

        const emailRes = await envoyerTicketEmail(reservation);

        if (emailRes.success) {
            res.json({
                success: true,
                message: `Billet renvoyé avec succès par e-mail à ${reservation.email} !`
            });
        } else {
            res.status(emailRes.simulation ? 200 : 500).json({
                success: emailRes.simulation,
                message: emailRes.message || "Impossible d'envoyer l'e-mail."
            });
        }
    } catch (err) {
        res.status(500).json({
            success: false,
            message: "Erreur lors de l'envoi de l'e-mail : " + err.message
        });
    }
});

// Supprimer une réservation (gestion délégué/admin)
app.delete("/api/reservations/:id", requireAdmin, async (req, res) => {
    try {
        const id = Number(req.params.id);
        await runQuery(`DELETE FROM reservations WHERE id = ?`, [id]);

        res.json({
            success: true,
            message: "Réservation supprimée avec succès."
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: "Erreur lors de la suppression : " + err.message
        });
    }
});

module.exports = app;

// Lancer le serveur en local uniquement. Sur Vercel, l'app Express est exportée.
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Petit Paradis lancé sur http://localhost:${PORT}`);
    });
}
