require('dotenv').config();
const express = require('express');
const cors = require('cors');

const AppError = require('./utils/AppError');
const errorHandler = require('./middlewares/errorHandler');

const accountRoutes = require('./routes/account.routes');
const transactionRoutes = require('./routes/transaction.routes');
const loadTestController = require('./controllers/loadTest.controller');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/accounts', accountRoutes);
app.use('/api/transactions', transactionRoutes);
app.post('/api/simulate-load', loadTestController.simulateLoad);

// Handle unhandled routes
app.use((req, res, next) => {
  next(new AppError(`Can't find ${req.originalUrl} on this server!`, 404));
});

// Global error handler
app.use(errorHandler);

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Core Banking Backend running on port ${PORT}...`);
});
