const prisma = require('../prisma');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const { v4: uuidv4 } = require('uuid');

exports.createAccount = catchAsync(async (req, res, next) => {
  const { userId, initialBalance } = req.body;

  if (!userId || initialBalance === undefined) {
    return next(new AppError('Please provide userId and initialBalance', 400));
  }

  if (initialBalance < 0) {
    return next(new AppError('Initial balance cannot be negative', 400));
  }

  const account = await prisma.account.create({
    data: {
      userId,
      accountNumber: uuidv4(), // Simulate a unique account number
      balance: initialBalance
    }
  });

  // If initial balance > 0, log a deposit transaction
  if (initialBalance > 0) {
    await prisma.transaction.create({
      data: {
        receiverAccountId: account.id,
        amount: initialBalance,
        type: 'DEPOSIT',
        status: 'SUCCESS'
      }
    });
  }

  res.status(201).json({
    status: 'success',
    data: { account }
  });
});

exports.getStatement = catchAsync(async (req, res, next) => {
  const accountId = parseInt(req.params.id);
  const { preset, startDate, endDate } = req.query;

  // Validate account
  const account = await prisma.account.findUnique({ where: { id: accountId } });
  if (!account) return next(new AppError('Account not found', 404));

  let dateFilter = {};
  const now = new Date();

  if (preset === 'current_month') {
    dateFilter.gte = new Date(now.getFullYear(), now.getMonth(), 1);
  } else if (preset === 'last_3_months') {
    dateFilter.gte = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  } else if (preset === 'current_financial_year') {
    // Assuming financial year starts April 1st
    const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    dateFilter.gte = new Date(startYear, 3, 1);
  } else if (startDate && endDate) {
    dateFilter.gte = new Date(startDate);
    dateFilter.lte = new Date(endDate);
  }

  const whereClause = {
    OR: [
      { senderAccountId: accountId },
      { receiverAccountId: accountId }
    ],
    status: 'SUCCESS'
  };

  if (Object.keys(dateFilter).length > 0) {
    whereClause.createdAt = dateFilter;
  }

  const transactions = await prisma.transaction.findMany({
    where: whereClause,
    orderBy: { createdAt: 'asc' }
  });

  // 1. First, we need to know the absolute net change of ALL transactions in history to find the true opening balance.
  // This is required because our seed script injected balances without creating initial deposit transactions.
  const allTimeTransactions = await prisma.transaction.findMany({
    where: {
      OR: [{ senderAccountId: accountId }, { receiverAccountId: accountId }],
      status: 'SUCCESS'
    },
    select: { amount: true, senderAccountId: true, receiverAccountId: true }
  });

  const totalNetChange = allTimeTransactions.reduce((acc, tx) => {
    if (tx.receiverAccountId === accountId) return acc + Number(tx.amount);
    if (tx.senderAccountId === accountId) return acc - Number(tx.amount);
    return acc;
  }, 0);

  // 2. Deduce the absolute opening balance (before any transactions occurred)
  const trueOpeningBalance = Number(account.balance) - totalNetChange;

  // 3. If there is a date filter, add the net change of transactions BEFORE the filter date
  let runningBalance = trueOpeningBalance;
  if (Object.keys(dateFilter).length > 0) {
    const priorTransactions = await prisma.transaction.findMany({
      where: {
        OR: [{ senderAccountId: accountId }, { receiverAccountId: accountId }],
        status: 'SUCCESS',
        createdAt: { lt: dateFilter.gte || new Date(0) }
      }
    });

    const priorNetChange = priorTransactions.reduce((acc, tx) => {
      if (tx.receiverAccountId === accountId) return acc + Number(tx.amount);
      if (tx.senderAccountId === accountId) return acc - Number(tx.amount);
      return acc;
    }, 0);

    runningBalance += priorNetChange;
  }
  
  const initialBalanceForPeriod = runningBalance;

  const statement = transactions.map(tx => {
    const isDeposit = tx.receiverAccountId === accountId;
    const amountNum = Number(tx.amount);
    
    if (isDeposit) {
      runningBalance += amountNum;
    } else {
      runningBalance -= amountNum;
    }

    return {
      transactionId: tx.id,
      date: tx.createdAt,
      type: tx.type,
      amount: amountNum,
      balanceAfterTx: runningBalance,
      description: isDeposit 
        ? (tx.type === 'DEPOSIT' ? 'Initial Deposit' : `Transfer from Account ${tx.senderAccountId}`)
        : (tx.type === 'WITHDRAW' ? 'Withdrawal' : `Transfer to Account ${tx.receiverAccountId}`)
    };
  });

  res.status(200).json({
    status: 'success',
    data: {
      accountId,
      periodStartBalance: initialBalanceForPeriod,
      currentBalance: Number(account.balance),
      statement
    }
  });
});
