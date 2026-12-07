require('dotenv').config();
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

// Kredensial dibaca dari GOOGLE_APPLICATION_CREDENTIALS (application default credential).
initializeApp();
const db = getFirestore();

module.exports = { db };
