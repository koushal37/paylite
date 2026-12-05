// Builds the Express app. Kept separate from server.js so tests can import the app
// without starting a real server on a fixed port.
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/authRoutes');
const walletRoutes = require('./routes/walletRoutes');
const { transferRouter, transactionRouter } = require('./routes/transactionRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

// CORS: let only our React frontend call this API from the browser.
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/transfers', transferRouter);
app.use('/api/transactions', transactionRouter);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
