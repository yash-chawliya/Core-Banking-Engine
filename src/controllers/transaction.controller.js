const prisma = require('../prisma');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const { withRetry } = require('../utils/retryHandler');

exports.transferFunds = catchAsync(async (req, res, next) => {
  const { senderAccountId, receiverAccountId, amount } = req.body;

  if (!senderAccountId || !receiverAccountId || amount <= 0) {
    return next(new AppError('Invalid transfer details', 400));
  }

  if (senderAccountId === receiverAccountId) {
    return next(new AppError('Cannot transfer to the same account', 400));
  }

  // Define the core transfer logic that will be retried on conflict
  const executeTransfer = async () => {
    return await prisma.$transaction(async (tx) => {
      // 1. Fetch current states (and versions)
      const sender = await tx.account.findUnique({ where: { id: senderAccountId } });
      const receiver = await tx.account.findUnique({ where: { id: receiverAccountId } });

      if (!sender || !receiver) {
        throw new AppError('Sender or Receiver account not found', 404);
      }

      const transferAmount = Number(amount);
      if (Number(sender.balance) < transferAmount) {
        throw new AppError('Insufficient funds', 400);
      }

      // 2. Perform Optimistic Locking updates
      // Try to update sender
      const senderUpdateResult = await tx.account.updateMany({
        where: {
          id: sender.id,
          version: sender.version // Crucial: Only update if version hasn't changed
        },
        data: {
          balance: Number(sender.balance) - transferAmount,
          version: { increment: 1 }
        }
      });

      if (senderUpdateResult.count === 0) {
        throw new Error('Concurrency Conflict');
      }

      // Try to update receiver
      const receiverUpdateResult = await tx.account.updateMany({
        where: {
          id: receiver.id,
          version: receiver.version // Crucial: Only update if version hasn't changed
        },
        data: {
          balance: Number(receiver.balance) + transferAmount,
          version: { increment: 1 }
        }
      });

      if (receiverUpdateResult.count === 0) {
        throw new Error('Concurrency Conflict');
      }

      // 3. Create the transaction record
      const transactionRecord = await tx.transaction.create({
        data: {
          senderAccountId,
          receiverAccountId,
          amount: transferAmount,
          type: 'TRANSFER',
          status: 'SUCCESS'
        }
      });

      return transactionRecord;
    });
  };

  // Execute with retry wrapper
  const transaction = await withRetry(executeTransfer, 10, 50);

  res.status(200).json({
    status: 'success',
    data: { transaction }
  });
});
