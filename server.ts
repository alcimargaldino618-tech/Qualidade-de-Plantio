import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import { google } from "googleapis";
import fs from "fs";
import { Readable } from "stream";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("reports.db");

// Initialize database
// NOTE: For MySQL integration, replace better-sqlite3 with 'mysql2/promise'
// and update the connection and query syntax accordingly.
db.exec(`
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    header TEXT NOT NULL,
    rows TEXT NOT NULL,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS amostragem (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id INTEGER,
    data TEXT,
    fazenda TEXT,
    talhao TEXT,
    turno TEXT,
    safra TEXT,
    numero INTEGER,
    entrelinha_m REAL,
    sulco_m REAL,
    sulco_cm REAL,
    espacamento_cm REAL,
    menor_rebolo_cm REAL,
    ponto_1 REAL,
    ponto_2 REAL,
    ponto_3 REAL,
    ponto_4 REAL,
    total_gemas_m_linear REAL,
    gemas_rebolo_unid REAL,
    enraizada REAL,
    brotada REAL,
    brocada REAL,
    danificada REAL,
    esmagada REAL,
    outras REAL,
    gemas_viaveis_m_linear REAL,
    FOREIGN KEY(report_id) REFERENCES reports(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    google_tokens TEXT
  );

  CREATE TABLE IF NOT EXISTS friendships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id1 INTEGER NOT NULL,
    user_id2 INTEGER NOT NULL,
    status TEXT NOT NULL, -- 'pending', 'accepted'
    action_user_id INTEGER NOT NULL,
    FOREIGN KEY(user_id1) REFERENCES users(id),
    FOREIGN KEY(user_id2) REFERENCES users(id),
    UNIQUE(user_id1, user_id2)
  );
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // Middleware to simulate authentication (in a real app, this would be a real session/JWT)
  // For this demo, we'll expect a 'x-user-email' header
  const getCurrentUser = (req: express.Request) => {
    const email = req.headers['x-user-email'] as string;
    if (!email) return null;
    return db.prepare("SELECT * FROM users WHERE email = ?").get(email) as any;
  };

  // API Routes
  app.get("/api/version", (req, res) => {
    res.json({ version: "1.0.1" }); // Current server version
  });

  app.post("/api/auth/init", (req, res) => {
    const { email, name } = req.body;
    try {
      db.prepare("INSERT OR IGNORE INTO users (email, name) VALUES (?, ?)").run(email, name);
      const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
      res.json(user);
    } catch (error) {
      res.status(500).json({ error: "Failed to init user" });
    }
  });

  app.get("/api/users/search", (req, res) => {
    const currentUser = getCurrentUser(req);
    if (!currentUser) return res.status(401).json({ error: "Unauthorized" });

    const query = req.query.q as string;
    const users = db.prepare("SELECT id, email, name FROM users WHERE (name LIKE ? OR email LIKE ?) AND id != ? LIMIT 10")
      .all(`%${query}%`, `%${query}%`, currentUser.id);
    res.json(users);
  });

  app.get("/api/friends", (req, res) => {
    const currentUser = getCurrentUser(req);
    if (!currentUser) return res.status(401).json({ error: "Unauthorized" });

    const friends = db.prepare(`
      SELECT u.id, u.email, u.name, f.status, f.action_user_id
      FROM friendships f
      JOIN users u ON (f.user_id1 = u.id OR f.user_id2 = u.id)
      WHERE (f.user_id1 = ? OR f.user_id2 = ?) AND u.id != ?
    `).all(currentUser.id, currentUser.id, currentUser.id);
    
    res.json(friends);
  });

  app.post("/api/friends/request", (req, res) => {
    const currentUser = getCurrentUser(req);
    if (!currentUser) return res.status(401).json({ error: "Unauthorized" });

    const { targetUserId } = req.body;
    const [u1, u2] = [currentUser.id, targetUserId].sort((a, b) => a - b);

    try {
      db.prepare("INSERT INTO friendships (user_id1, user_id2, status, action_user_id) VALUES (?, ?, ?, ?)")
        .run(u1, u2, 'pending', currentUser.id);
      res.json({ success: true });
    } catch (error) {
      res.status(400).json({ error: "Request already exists or invalid user" });
    }
  });

  app.post("/api/friends/respond", (req, res) => {
    const currentUser = getCurrentUser(req);
    if (!currentUser) return res.status(401).json({ error: "Unauthorized" });

    const { targetUserId, action } = req.body; // action: 'accept' or 'decline'
    const [u1, u2] = [currentUser.id, targetUserId].sort((a, b) => a - b);

    if (action === 'accept') {
      db.prepare("UPDATE friendships SET status = 'accepted', action_user_id = ? WHERE user_id1 = ? AND user_id2 = ?")
        .run(currentUser.id, u1, u2);
    } else {
      db.prepare("DELETE FROM friendships WHERE user_id1 = ? AND user_id2 = ?")
        .run(u1, u2);
    }
    res.json({ success: true });
  });

  app.get("/api/filters", (req, res) => {
    try {
      const fazendas = db.prepare("SELECT DISTINCT fazenda FROM amostragem").all().map((f: any) => f.fazenda);
      const talhoes = db.prepare("SELECT DISTINCT talhao FROM amostragem").all().map((t: any) => t.talhao);
      res.json({ fazendas, talhoes });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch filters" });
    }
  });

  app.get("/api/stats", (req, res) => {
    const { fazenda, talhao, data_inicio, data_fim } = req.query;
    
    let query = `
      SELECT 
        COUNT(*) as total_amostras,
        AVG(entrelinha_m) as avg_entrelinha,
        AVG(sulco_m) as avg_sulco_m,
        AVG(sulco_cm) as avg_sulco_cm,
        AVG(espacamento_cm) as avg_espacamento,
        AVG(total_gemas_m_linear) as avg_total_gemas,
        AVG(gemas_viaveis_m_linear) as avg_gemas_viaveis,
        SUM(enraizada) as sum_enraizada,
        SUM(brotada) as sum_brotada,
        SUM(brocada) as sum_brocada,
        SUM(danificada) as sum_danificada,
        SUM(esmagada) as sum_esmagada,
        SUM(outras) as sum_outras
      FROM amostragem
      WHERE 1=1
    `;
    const params: any[] = [];

    if (fazenda) {
      query += " AND fazenda = ?";
      params.push(fazenda);
    }
    if (talhao) {
      query += " AND talhao = ?";
      params.push(talhao);
    }
    if (data_inicio) {
      query += " AND data >= ?";
      params.push(data_inicio);
    }
    if (data_fim) {
      query += " AND data <= ?";
      params.push(data_fim);
    }

    try {
      const stats = db.prepare(query).get(...params);
      res.json(stats);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch stats" });
    }
  });

  app.get("/api/reports", (req, res) => {
    const reports = db.prepare("SELECT * FROM reports ORDER BY createdAt DESC").all();
    res.json(reports.map((r: any) => ({
      ...r,
      header: JSON.parse(r.header),
      rows: JSON.parse(r.rows)
    })));
  });

  app.post("/api/reports", (req, res) => {
    const { header, rows } = req.body;
    
    const insertReport = db.prepare("INSERT INTO reports (header, rows) VALUES (?, ?)");
    const insertAmostragem = db.prepare(`
      INSERT INTO amostragem (
        report_id, data, fazenda, talhao, turno, safra, numero,
        entrelinha_m, sulco_m, sulco_cm, espacamento_cm, menor_rebolo_cm,
        ponto_1, ponto_2, ponto_3, ponto_4,
        total_gemas_m_linear, gemas_rebolo_unid,
        enraizada, brotada, brocada, danificada, esmagada, outras,
        gemas_viaveis_m_linear
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const transaction = db.transaction((header, rows) => {
      const info = insertReport.run(JSON.stringify(header), JSON.stringify(rows));
      const reportId = info.lastInsertRowid;

      for (const row of rows) {
        // Only insert rows that have at least some data
        if (row.entrelinha !== null || row.sulco_m !== null || row.total_gemas !== null) {
          insertAmostragem.run(
            reportId,
            header.data,
            header.fazenda,
            header.talhao,
            header.turno,
            header.safra,
            row.id,
            row.entrelinha,
            row.sulco_m,
            row.sulco_cm,
            row.espacamento_rebolo,
            row.menor_rebolo,
            row.tamanho_rebolo[0],
            row.tamanho_rebolo[1],
            row.tamanho_rebolo[2],
            row.tamanho_rebolo[3],
            row.total_gemas,
            row.gemas_rebolo,
            row.inviaveis.enraizada,
            row.inviaveis.brotada,
            row.inviaveis.brocada,
            row.inviaveis.danificada,
            row.inviaveis.esmagada,
            row.inviaveis.outras,
            row.gemas_viaveis
          );
        }
      }
      return reportId;
    });

    try {
      const reportId = transaction(header, rows);
      res.json({ id: reportId });
    } catch (error) {
      console.error('Failed to save report transaction:', error);
      res.status(500).json({ error: "Failed to save report" });
    }
  });

  app.delete("/api/reports/:id", (req, res) => {
    db.prepare("DELETE FROM reports WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  // Google Drive API setup
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI || `${process.env.APP_URL}/api/auth/google/callback`
  );

  app.get("/api/auth/google/url", (req, res) => {
    const url = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: ['https://www.googleapis.com/auth/drive.file'],
      prompt: 'consent'
    });
    res.json({ url });
  });

  app.get("/api/auth/google/callback", async (req, res) => {
    const { code } = req.query;
    const currentUser = getCurrentUser(req); // This might not work if the user is not logged in yet
    // In a real app, we'd use a session or a state parameter to link the user
    // For this prototype, we'll expect the user to be logged in via the 'x-user-email' header
    // which might be tricky in a redirect callback.
    // Let's use a simple approach: the client will handle the redirect and send the code back.
    res.send(`
      <html>
        <body>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'GOOGLE_AUTH_SUCCESS', code: '${code}' }, '*');
              window.close();
            } else {
              window.location.href = '/';
            }
          </script>
          <p>Autenticação concluída. Esta janela fechará automaticamente.</p>
        </body>
      </html>
    `);
  });

  app.post("/api/auth/google/token", async (req, res) => {
    const { code } = req.body;
    const currentUser = getCurrentUser(req);
    if (!currentUser) return res.status(401).json({ error: "Unauthorized" });

    try {
      const { tokens } = await oauth2Client.getToken(code as string);
      db.prepare("UPDATE users SET google_tokens = ? WHERE id = ?")
        .run(JSON.stringify(tokens), currentUser.id);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to exchange token" });
    }
  });

  app.post("/api/auth/google/disconnect", (req, res) => {
    const currentUser = getCurrentUser(req);
    if (!currentUser) return res.status(401).json({ error: "Unauthorized" });
    
    db.prepare("UPDATE users SET google_tokens = NULL WHERE id = ?").run(currentUser.id);
    res.json({ success: true });
  });

  app.get("/api/auth/google/status", (req, res) => {
    const currentUser = getCurrentUser(req);
    if (!currentUser) return res.status(401).json({ error: "Unauthorized" });
    
    const isConfigured = !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET;
    
    res.json({ 
      connected: !!currentUser.google_tokens,
      configured: isConfigured
    });
  });

  app.post("/api/backup/drive", async (req, res) => {
    const currentUser = getCurrentUser(req);
    if (!currentUser || !currentUser.google_tokens) {
      return res.status(401).json({ error: "Unauthorized or Google not connected" });
    }

    const { data, filename } = req.body;

    try {
      const tokens = JSON.parse(currentUser.google_tokens);
      oauth2Client.setCredentials(tokens);

      const drive = google.drive({ version: 'v3', auth: oauth2Client });
      
      const fileMetadata = {
        name: filename || `backup_estivas_${new Date().toISOString().split('T')[0]}.json`,
        mimeType: 'application/json'
      };
      
      const media = {
        mimeType: 'application/json',
        body: Readable.from(JSON.stringify(data, null, 2))
      };

      const response = await drive.files.create({
        requestBody: fileMetadata,
        media: media,
        fields: 'id'
      });

      res.json({ success: true, fileId: response.data.id });
    } catch (error) {
      console.error('Drive backup error:', error);
      res.status(500).json({ error: "Failed to backup to Drive" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
