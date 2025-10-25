/**
 * Combined backend + frontend server for Neon Tetris
 * Run with: node server.js
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");
const crypto = require("crypto");

const uri = "mongodb+srv://sunwukong99733_db_user:j5AVYyxkTjvI8nU5@cluster0.xjjoqph.mongodb.net/?appName=Cluster0"; 
const client = new MongoClient(uri);
const dbName = "tetrisDB";
let db, users, leaderboard;

// --- Helpers ---
function hashPassword(pwd) {
  return crypto.createHash("sha256").update(pwd).digest("hex");
}

async function getJSON(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", chunk => (data += chunk));
    req.on("end", () => {
      try { resolve(JSON.parse(data || "{}")); }
      catch (e) { reject(e); }
    });
  });
}

// --- Server ---
const server = http.createServer(async (req, res) => {
  // CORS
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.end();

  // Serve frontend
  if (req.url === "/" || req.url === "/index.html") {
    const file = fs.readFileSync(path.join(__dirname, "index.html"));
    res.setHeader("Content-Type", "text/html");
    return res.end(file);
  }

  try {
    // --- REGISTER ---
    if (req.url === "/api/register" && req.method === "POST") {
      const { username, password } = await getJSON(req);
      if (!username || !password) throw new Error("Missing fields");
      const existing = await users.findOne({ username });
      if (existing) throw new Error("User already exists");
      const hashed = hashPassword(password);
      await users.insertOne({ username, password: hashed, highScore: 0 });
      return res.end(JSON.stringify({ ok: true }));
    }

    // --- LOGIN ---
    if (req.url === "/api/login" && req.method === "POST") {
      const { username, password } = await getJSON(req);
      const user = await users.findOne({ username });
      if (!user || user.password !== hashPassword(password))
        throw new Error("Invalid credentials");
      return res.end(JSON.stringify({ ok: true }));
    }

    // --- SAVE GAME ---
    if (req.url === "/api/save" && req.method === "POST") {
      const data = await getJSON(req);
      const { username, score } = data;
      await users.updateOne(
        { username },
        { $set: { saveData: data, highScore: Math.max(score || 0, 0) } }
      );
      await leaderboard.updateOne(
        { username },
        { $set: { username, highScore: score || 0 } },
        { upsert: true }
      );
      return res.end(JSON.stringify({ ok: true }));
    }

    // --- LOAD GAME ---
    if (req.url === "/api/load" && req.method === "GET") {
      const query = new URL(req.url, `http://${req.headers.host}`).searchParams;
      const username = query.get("username");
      const user = await users.findOne({ username });
      return res.end(JSON.stringify({ ok: true, save: user?.saveData || null }));
    }

    // --- LEADERBOARD ---
    if (req.url === "/api/leaderboard" && req.method === "GET") {
      const data = await leaderboard.find().sort({ highScore: -1 }).limit(10).toArray();
      return res.end(JSON.stringify({ ok: true, top: data }));
    }

    // --- DEFAULT ---
    res.statusCode = 404;
    res.end(JSON.stringify({ error: "Route not found" }));

  } catch (err) {
    res.statusCode = 400;
    res.end(JSON.stringify({ ok: false, error: err.message }));
  }
});

// --- Start server ---
client.connect().then(() => {
  db = client.db(dbName);
  users = db.collection("users");
  leaderboard = db.collection("leaderboard");
  server.listen(3000, () =>
    console.log("✅ Server running at http://localhost:3000")
  );
  console.log("✅ Connected to MongoDB");
}).catch(err => console.error("❌ MongoDB connection failed:", err));
