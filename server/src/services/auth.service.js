const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const env = require('../config/env');
const HttpError = require('../utils/http-error');
const firebaseConfig = require('../../../firebase-applet-config.json');

const roles = ['farmer', 'buyer', 'transporter', 'warehouse', 'financier', 'insurer', 'admin'];

function getFirebaseAdminAuth() {
  const { initializeApp, getApps } = require('firebase-admin/app');
  const { getAuth } = require('firebase-admin/auth');
  if (!getApps().length) {
    initializeApp({ projectId: firebaseConfig.projectId });
  }
  return getAuth();
}

function issueToken(user) {
  const payload = { sub: Number(user.user_id), role: user.role, email: user.email };
  return {
    token: jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn }),
    expiresIn: env.jwtExpiresIn,
    user: { id: Number(user.user_id), fullName: user.name, email: user.email, role: user.role },
  };
}

async function register({ fullName, email, password, role }) {
  if (!roles.includes(role) || role === 'admin') throw new HttpError(400, 'Choose a valid participant role.');
  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  try {
    const result = await db.query('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)', [
      fullName,
      email.toLowerCase(),
      passwordHash,
      role,
    ]);
    const { rows } = await db.query('SELECT user_id,name,email,role FROM users WHERE user_id=?', [result.insertId]);
    return issueToken(rows[0]);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY' || e.code === '23505') {
      throw new HttpError(409, 'An account with this email already exists.');
    }
    throw e;
  }
}

async function login({ email, password }) {
  const { rows } = await db.query(
    'SELECT user_id,name,email,password_hash,role FROM users WHERE LOWER(email)=LOWER(?) LIMIT 1',
    [email]
  );
  const user = rows[0];
  if (
    !user ||
    !user.password_hash ||
    user.password_hash === 'DEMO_HASH_REPLACE_BEFORE_LOGIN' ||
    !(await bcrypt.compare(password, user.password_hash))
  ) {
    throw new HttpError(401, 'Email or password is incorrect.');
  }
  return issueToken(user);
}

async function firebaseLogin({ idToken }) {
  let decoded;
  try {
    decoded = await getFirebaseAdminAuth().verifyIdToken(idToken);
  } catch {
    throw new HttpError(401, 'Invalid or expired Firebase ID token.');
  }
  const email = String(decoded.email || '').toLowerCase();
  const uid = String(decoded.uid || '');
  // Never trust an email the provider has not verified: otherwise anyone could register
  // a Firebase account with someone else's address and be logged in as that user.
  if (decoded.email_verified !== true) {
    throw new HttpError(403, 'Please verify your email address with your sign-in provider and try again.');
  }
  const displayName = String(decoded.name || email.split('@')[0] || 'AgriSettleX Member').slice(0, 100);
  if (!email || !uid) throw new HttpError(400, 'Firebase token does not include an email and uid.');

  const { rows } = await db.query(
    'SELECT user_id,name,email,role,uid FROM users WHERE LOWER(email)=LOWER(?) LIMIT 1',
    [email]
  );
  let user = rows[0];
  if (user) {
    // Privileged accounts must sign in with their password, never through federated login.
    if (user.role === 'admin') {
      throw new HttpError(403, 'Administrator accounts must sign in with email and password.');
    }
    // If this account is already linked to a different Firebase identity, refuse.
    if (user.uid && user.uid !== uid) {
      throw new HttpError(403, 'This account is linked to a different sign-in identity.');
    }
    if (db.isPostgresConfigured() && !user.uid) {
      await db.query('UPDATE users SET uid=? WHERE user_id=?', [uid, user.user_id]).catch(() => {});
    }
    return issueToken(user);
  }

  const ins = await db.query(
    db.isPostgresConfigured()
      ? 'INSERT INTO users (uid,name,email,password_hash,role) VALUES (?,?,?,?,?)'
      : 'INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)',
    db.isPostgresConfigured()
      ? [uid, displayName, email, 'FIREBASE_OAUTH_USER', 'farmer']
      : [displayName, email, 'FIREBASE_OAUTH_USER', 'farmer']
  );
  const created = await db.query('SELECT user_id,name,email,role FROM users WHERE user_id=?', [ins.insertId]);
  return issueToken(created.rows[0]);
}

module.exports = { register, login, firebaseLogin };
