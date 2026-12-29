require('dotenv').config();
// MONGO_URI is not logged: it contains the database password.

const express = require('express');
const mongoose = require('mongoose');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const cors = require('cors');
require('./config/firebaseAdmin'); // firebase init (mora biti pred potmi, ki uporabljajo firebase-admin)

const userRoutes = require('./routes/userRoutes');
const carRoutes = require('./routes/carRoutes');
const motorcycleRoutes = require('./routes/motorcycleRoutes');
const trucksRoutes = require('./routes/truckRoutes');
const aiRoutes = require('./routes/aiRoutes');

const app = express();

// CORS_ORIGIN (neobvezno) omeji dostop na frontend, npr. CORS_ORIGIN=https://frontend-14i1.onrender.com,http://localhost:5173
// Brez nastavitve je API dostopen z vseh domen (kot prej).
const corsOrigins = (process.env.CORS_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean);
app.use(cors(corsOrigins.length ? { origin: corsOrigins } : undefined));
app.use(morgan('dev'));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// routes
app.get('/', (req, res) => {
  res.send('🚀 API is running');
});
app.use('/api/users', userRoutes);
app.use('/api/cars', carRoutes);
app.use('/api/motorcycles', motorcycleRoutes);
app.use('/api/trucks', trucksRoutes);
app.use('/api/ai', aiRoutes);

// mongodb connection
if (!process.env.MONGO_URI) {
  console.error('❌ MONGO_URI is not set (.env locally, Environment on Render).');
} else {
  mongoose.connect(process.env.MONGO_URI)
      .then(() => console.log('✅ Connected to MongoDB'))
      // err.message only: the full error object can contain the connection string
      .catch(err => console.error('❌ MongoDB connection error:', err.message));
}

// 404 handler
app.use((req, res, next) => {
  res.status(404).json({ message: 'Endpoint not found' });
});

// err handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  const status = err.status || err.statusCode || 500;
  // Za napake strežnika (5xx) se notranje sporočilo ne pošlje odjemalcu.
  res.status(status).json({
    message: status < 500 ? err.message : 'Something went wrong',
  });
});

module.exports = app;