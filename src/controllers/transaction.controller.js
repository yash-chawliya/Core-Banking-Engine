const prisma = require('../prisma');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const { withRetry } = require('../utils/retryHandler');
const { lockAccounts } = require('../utils/lockAccounts');

exports.transferFunds = catchAsync(async (req, res, next) => {
  const { senderAccountId, receiverAccountId, amount } = req.body;
  const senderId = Number(senderAccountId);
  const receiverId = Number(receiverAccountId);

  if (!Number.isInteger(senderId) || !Number.isInteger(receiverId) || Number(amount) <= 0) {
    return next(new AppError('Invalid transfer details', 400));
  }

  if (senderId === receiverId) {
    return next(new AppError('Cannot transfer to the same account', 400));
  }

  // Define the core transfer logic that will be retried on conflict
  const executeTransfer = async () => {
    return await prisma.$transaction(async (tx) => {
      // Lock both rows before reading balances or making any updates.
      const lockedAccounts = await lockAccounts(tx, [senderId, receiverId]);
      const sender = lockedAccounts.find(account => account.id === senderId);
      const receiver = lockedAccounts.find(account => account.id === receiverId);

      if (!sender || !receiver) {
        throw new AppError('Sender or Receiver account not found', 404);
      }

      const transferAmount = Number(amount);
      if (Number(sender.balance) < transferAmount) {
        throw new AppError('Insufficient funds', 400);
      }

      await tx.account.update({
        where: { id: sender.id },
        data: {
          balance: Number(sender.balance) - transferAmount,
          version: { increment: 1 }
        }
      });

      await tx.account.update({
        where: { id: receiver.id },
        data: {
          balance: Number(receiver.balance) + transferAmount,
          version: { increment: 1 }
        }
      });

      // 3. Create the transaction record
      const transactionRecord = await tx.transaction.create({
        data: {
          senderAccountId: senderId,
          receiverAccountId: receiverId,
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
