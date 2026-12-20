const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
app.use(express.json({ limit: '2mb' })); // pet photos as data URLs (demo scale)
const PI_SANDBOX = process.env.PI_SANDBOX !== 'false'; // Production (Mainnet) service sets PI_SANDBOX=false
app.get('/api/health', (req, res) => res.json({ ok: true, service: 'pawcircle', piConfigured: !!PI_API_KEY, sandbox: PI_SANDBOX }));
app.get('/api/config', (req, res) => res.json({ sandbox: PI_SANDBOX }));
app.get('/config.js', (req, res) => res.type('js').send(`window.PAW_SANDBOX=${process.env.PI_SANDBOX !== 'false'};`));
app.get('/validation-key.txt', (req, res) => res.type('text').send(process.env.PI_VALIDATION_KEY || ''));
app.use(express.static('public'));

const PI_API_BASE = 'https://api.minepi.com/v2';
const PI_API_KEY = process.env.PI_API_KEY;

// --- Tiny JSON store (swap for Postgres + object storage in production) ---
const DB_FILE = path.join(__dirname, 'data', 'db.json');
function seed() {
  return {
    users: {}, // uid -> {username, score, streak, lastPost, pet, premiumUntil}
    posts: [
      { id: 'seed-somi', username: 'somi', petName: 'Somi', breed: 'Pomeranian', country: '🇰🇷 Korea', img: 'somi.png', votes: 128, date: today(), reports: 0 },
      { id: 'seed-miu', username: 'miu', petName: 'Miu', breed: 'British Shorthair', country: '🇻🇳 Vietnam', img: '', emoji: '🐱', votes: 121, date: today(), reports: 0 },
      { id: 'seed-koko', username: 'koko', petName: 'Koko', breed: 'Golden Retriever', country: '🇮🇩 Indonesia', img: '', emoji: '🐕', votes: 98, date: today(), reports: 0 },
    ],
    votes: {}, // `${uid}:${date}` -> postId (one vote per day)
    lost: [
      { id: 'seed-lost', text: 'Bori, white Jindo · near Hangang Park · yesterday 18:20', username: 'somi', createdAt: new Date().toISOString() },
    ],
    payments: {}, // paymentId -> {uid, completedAt} (idempotency)
  };
}
function today() { return new Date().toISOString().slice(0, 10); }
let db;
try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
catch { db = seed(); save(); }
function save() {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}
function getUser(uid, username) {
  if (!db.users[uid]) db.users[uid] = { username: username || uid, score: 0, streak: 0, lastPost: '', pet: null, premiumUntil: null };
  return db.users[uid];
}

// --- Auth: Pi token in production; Demo Pioneer Mode for judges/preview ---
async function verifyUser(req, res, next) {
  const accessToken = req.headers.authorization?.replace('Bearer ', '');
  if (accessToken && accessToken !== 'demo') {
    const piRes = await fetch(`${PI_API_BASE}/me`, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!piRes.ok) return res.status(401).json({ error: 'Unauthorized' });
    const me = await piRes.json();
    req.uid = me.uid; req.username = me.username;
  } else if (req.body?.demoUsername || req.query.demoUsername) {
    const name = String(req.body?.demoUsername || req.query.demoUsername).slice(0, 30);
    req.uid = 'demo:' + name; req.username = name;
  } else {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

app.post('/api/verify', verifyUser, (req, res) => {
  const u = getUser(req.uid, req.username); save();
  res.json({ uid: req.uid, username: req.username, score: u.score, streak: u.streak, pet: u.pet });
});

// --- Feed / posts / votes ---
app.get('/api/feed', (req, res) => {
  const posts = db.posts.filter(p => p.date === today() && p.reports < 3)
    .sort((a, b) => b.votes - a.votes).slice(0, 20);
  res.json({ date: today(), posts });
});

app.post('/api/posts', verifyUser, (req, res) => {
  const { img, petName, breed, country } = req.body || {};
  if (!img || typeof img !== 'string' || img.length > 1_800_000) return res.status(400).json({ error: 'Photo required (max ~1.3MB)' });
  const u = getUser(req.uid, req.username);
  if (u.lastPost === today()) return res.status(409).json({ error: 'Already posted today' });
  const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  u.streak = u.lastPost === yesterday ? u.streak + 1 : 1;
  u.lastPost = today(); u.score += 20;
  const post = { id: crypto.randomUUID(), username: req.username, petName: petName || u.pet?.name || 'My pet',
    breed: breed || u.pet?.breed || '', country: country || '', img, votes: 0, date: today(), reports: 0 };
  db.posts.push(post); save();
  res.json({ post, score: u.score, streak: u.streak });
});

app.post('/api/vote', verifyUser, (req, res) => {
  const { postId } = req.body || {};
  const post = db.posts.find(p => p.id === postId);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const key = `${req.uid}:${today()}`;
  if (db.votes[key]) return res.status(409).json({ error: 'Already voted today' });
  db.votes[key] = postId; post.votes += 1;
  const u = getUser(req.uid, req.username); u.score += 5; save();
  res.json({ postId, votes: post.votes, score: u.score });
});

app.post('/api/report', verifyUser, (req, res) => {
  const post = db.posts.find(p => p.id === req.body?.postId);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  post.reports += 1; save(); // hidden from feed at 3 reports, pending review
  res.json({ ok: true, reports: post.reports });
});

app.get('/api/leaderboard', (req, res) => {
  const rows = Object.values(db.users).map(u => ({ username: u.username, score: u.score, streak: u.streak }));
  const seeds = [{ username: 'somi', score: 1240, streak: 21 }, { username: 'miu', score: 1185, streak: 18 }, { username: 'koko', score: 1090, streak: 15 }];
  const merged = [...seeds.filter(s => !rows.some(r => r.username === s.username)), ...rows]
    .sort((a, b) => b.score - a.score).slice(0, 10);
  res.json({ leaderboard: merged });
});

// --- Pet profile & lost/found ---
app.post('/api/pets', verifyUser, (req, res) => {
  const { name, breed, weight } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Pet name required' });
  const u = getUser(req.uid, req.username);
  u.pet = { name: String(name).slice(0, 40), breed: String(breed || '').slice(0, 40), weight: String(weight || '').slice(0, 10) };
  save(); res.json({ pet: u.pet });
});

app.get('/api/lost', (req, res) => res.json({ alerts: db.lost.slice(-20).reverse() }));
app.post('/api/lost', verifyUser, (req, res) => {
  const text = String(req.body?.text || '').slice(0, 200);
  if (!text) return res.status(400).json({ error: 'Description required' });
  const alert = { id: crypto.randomUUID(), text, username: req.username, createdAt: new Date().toISOString() };
  db.lost.push(alert); save(); res.json({ alert });
});

// --- Pi payments (Premium 1 Pi / 30 days), server-side + idempotent ---
app.post('/api/payments/approve', verifyUser, async (req, res) => {
  const { paymentId } = req.body;
  if (!paymentId || !PI_API_KEY) return res.status(400).json({ error: 'Bad request' });
  const approval = await fetch(`${PI_API_BASE}/payments/${paymentId}/approve`, {
    method: 'POST', headers: { Authorization: `Key ${PI_API_KEY}` },
  });
  res.status(approval.status).json(await approval.json());
});

app.post('/api/payments/complete', async (req, res) => {
  const { paymentId, txid } = req.body;
  if (!paymentId || !PI_API_KEY) return res.status(400).json({ error: 'Bad request' });
  if (db.payments[paymentId]) return res.json({ ok: true, alreadyCompleted: true });
  // Authorize on the payment itself (incomplete-payment callback has no user token).
  const lookup = await fetch(`${PI_API_BASE}/payments/${paymentId}`, { headers: { Authorization: `Key ${PI_API_KEY}` } });
  if (!lookup.ok) return res.status(lookup.status).json(await lookup.json());
  const payment = await lookup.json();
  const completion = await fetch(`${PI_API_BASE}/payments/${paymentId}/complete`, {
    method: 'POST', headers: { Authorization: `Key ${PI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ txid }),
  });
  const data = await completion.json();
  if (completion.ok) {
    db.payments[paymentId] = { uid: payment.user_uid, completedAt: new Date().toISOString() };
    const u = getUser(payment.user_uid);
    u.premiumUntil = new Date(Date.now() + 30 * 864e5).toISOString();
    save();
  }
  res.status(completion.status).json(data);
});

const port = process.env.PORT || 3000;
if (require.main === module) app.listen(port, () => console.log(`PawCircle listening on http://localhost:${port}`));
module.exports = app;
