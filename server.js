const express = require('express');
const bcrypt = require('bcryptjs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const app = express();
const PORT = process.env.PORT || 3000;

// ---------- Database setup ----------
const db = new DatabaseSync(path.join(__dirname, 'traintrack.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    first_name TEXT,
    surname TEXT,
    email TEXT,
    phone TEXT,
    dob TEXT,
    gender TEXT,
    height TEXT,
    weight TEXT,
    goal TEXT,
    activity_level TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`);

// Seed a quick test account (username: 0000, password: 1111) if it doesn't exist yet.
// This bypasses the normal password rules on purpose - it's just for local testing.
(function seedTestAccount() {
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get('0000');
  if (existing) return;

  const passwordHash = bcrypt.hashSync('1111', 10);
  db.prepare(`
    INSERT INTO users (username, password_hash, first_name, surname, email, phone, dob, gender, height, weight, goal, activity_level)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    '0000', passwordHash, 'Test', 'Account', 'test@traintrack.local', '',
    '2000-01-01', 'Prefer not to say', '170', '70', 'General Fitness', 'Moderately Active'
  );
  console.log('Seeded test account -> username: 0000 / password: 1111');
})();

// ---------- Validation ----------
// Only letters, numbers, and the symbols @ # % ! are allowed.
// Must be at least 8 characters and include at least one uppercase letter,
// one lowercase letter, one number, and one of the allowed symbols.
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@#%!])[A-Za-z0-9@#%!]{8,}$/;

function validatePassword(pwd) {
  if (typeof pwd !== 'string') return 'Password is required.';
  if (pwd.length < 8) return 'Password must be at least 8 characters.';
  if (!/[a-z]/.test(pwd)) return 'Password needs at least one lowercase letter.';
  if (!/[A-Z]/.test(pwd)) return 'Password needs at least one uppercase letter.';
  if (!/\d/.test(pwd)) return 'Password needs at least one number.';
  if (!/[@#%!]/.test(pwd)) return 'Password needs at least one of these symbols: @ # % !';
  if (!PASSWORD_REGEX.test(pwd)) return 'Password can only contain letters, numbers, and @ # % !';
  return null;
}

function validateUsername(username) {
  if (typeof username !== 'string' || username.trim().length < 3) {
    return 'Username must be at least 3 characters.';
  }
  if (!/^[A-Za-z0-9_]+$/.test(username)) {
    return 'Username can only contain letters, numbers, and underscores.';
  }
  return null;
}

// ---------- Middleware ----------
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Routes ----------

// Live username availability check
app.get('/api/check-username', (req, res) => {
  const username = (req.query.username || '').trim();
  if (!username) return res.json({ available: false });

  const row = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  res.json({ available: !row });
});

// Register
app.post('/api/register', (req, res) => {
  const {
    username, password, firstName, surname, email, phone,
    dob, gender, height, weight, goal, activityLevel
  } = req.body || {};

  const usernameError = validateUsername(username);
  if (usernameError) return res.status(400).json({ error: usernameError });

  const passwordError = validatePassword(password);
  if (passwordError) return res.status(400).json({ error: passwordError });

  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) return res.status(409).json({ error: 'That username is already taken.' });

  const passwordHash = bcrypt.hashSync(password, 10);

  try {
    const stmt = db.prepare(`
      INSERT INTO users (username, password_hash, first_name, surname, email, phone, dob, gender, height, weight, goal, activity_level)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const info = stmt.run(
      username, passwordHash, firstName || '', surname || '', email || '', phone || '',
      dob || '', gender || '', String(height || ''), String(weight || ''), goal || '', activityLevel || ''
    );

    const user = db.prepare('SELECT id, username, first_name, surname, email, phone, dob, gender, height, weight, goal, activity_level FROM users WHERE id = ?').get(info.lastInsertRowid);
    res.json({ success: true, user: toCamelUser(user) });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'That username is already taken.' });
    }
    console.error(err);
    res.status(500).json({ error: 'Something went wrong creating your account.' });
  }
});

// Login
app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!row) return res.status(401).json({ error: 'Invalid username or password.' });

  const ok = bcrypt.compareSync(password, row.password_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid username or password.' });

  res.json({ success: true, user: toCamelUser(row) });
});

function toCamelUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    firstName: row.first_name,
    surname: row.surname,
    email: row.email,
    phone: row.phone,
    dob: row.dob,
    gender: row.gender,
    height: row.height,
    weight: row.weight,
    goal: row.goal,
    activityLevel: row.activity_level
  };
}

// Update profile (for the editable fields only)
app.post('/api/update-profile', (req, res) => {
  const { username, newUsername, newPassword, height, weight, goal, activityLevel } = req.body || {};
  if (!username) return res.status(400).json({ error: 'Missing username.' });

  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!row) return res.status(404).json({ error: 'User not found.' });

  let finalUsername = row.username;
  if (newUsername && newUsername !== row.username) {
    const usernameError = validateUsername(newUsername);
    if (usernameError) return res.status(400).json({ error: usernameError });
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(newUsername);
    if (existing) return res.status(409).json({ error: 'That username is already taken.' });
    finalUsername = newUsername;
  }

  let passwordHash = row.password_hash;
  if (newPassword) {
    const passwordError = validatePassword(newPassword);
    if (passwordError) return res.status(400).json({ error: passwordError });
    passwordHash = bcrypt.hashSync(newPassword, 10);
  }

  db.prepare(`
    UPDATE users SET username = ?, password_hash = ?, height = ?, weight = ?, goal = ?, activity_level = ?
    WHERE id = ?
  `).run(
    finalUsername, passwordHash,
    String(height || row.height || ''), String(weight || row.weight || ''),
    goal || row.goal || '', activityLevel || row.activity_level || '',
    row.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(row.id);
  res.json({ success: true, user: toCamelUser(updated) });
});

app.listen(PORT, () => {
  console.log(`Traintrack server running at http://localhost:${PORT}`);
});
