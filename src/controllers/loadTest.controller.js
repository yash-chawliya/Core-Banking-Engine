const prisma = require('../prisma');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const { withRetry } = require('../utils/retryHandler');

exports.simulateLoad = catchAsync(async (req, res, next) => {
  const { senderAccountId, receiverAccountId, amount, concurrentRequests = 100 } = req.body;

  if (!senderAccountId || !receiverAccountId || !amount) {
    return next(new AppError('Please provide senderAccountId, receiverAccountId, and amount', 400));
  }

  console.log(`Starting load test with ${concurrentRequests} concurrent transfers...`);

  // Define the core transfer logic (same as transaction.controller)
  const executeTransfer = async () => {
    return await prisma.$transaction(async (tx) => {
      const sender = await tx.account.findUnique({ where: { id: senderAccountId } });
      const receiver = await tx.account.findUnique({ where: { id: receiverAccountId } });

      if (!sender || !receiver) throw new Error('Account not found');
      
      const transferAmount = Number(amount);
      if (Number(sender.balance) < transferAmount) throw new Error('Insufficient funds');

      const senderUpdate = await tx.account.updateMany({
        where: { id: sender.id, version: sender.version },
        data: { balance: Number(sender.balance) - transferAmount, version: { increment: 1 } }
      });

      if (senderUpdate.count === 0) throw new Error('Concurrency Conflict');

      const receiverUpdate = await tx.account.updateMany({
        where: { id: receiver.id, version: receiver.version },
        data: { balance: Number(receiver.balance) + transferAmount, version: { increment: 1 } }
      });

      if (receiverUpdate.count === 0) throw new Error('Concurrency Conflict');

      return await tx.transaction.create({
        data: {
          senderAccountId,
          receiverAccountId,
          amount: transferAmount,
          type: 'TRANSFER',
          status: 'SUCCESS'
        }
      });
    });
  };

  // Create array of promises
  const promises = [];
  for (let i = 0; i < concurrentRequests; i++) {
    // We wrap each call in withRetry to simulate the real API endpoint behavior
    promises.push(
      withRetry(executeTransfer, 10, 50)
        .then(res => ({ status: 'fulfilled', value: res }))
        .catch(err => ({ status: 'rejected', reason: err.message }))
    );
  }

  // Fire them all concurrently
  const results = await Promise.all(promises);

  const successful = results.filter(r => r.status === 'fulfilled').length;
  const failed = results.filter(r => r.status === 'rejected').length;

  // Group error reasons
  const errorReasons = results
    .filter(r => r.status === 'rejected')
    .reduce((acc, r) => {
      acc[r.reason] = (acc[r.reason] || 0) + 1;
      return acc;
    }, {});

  res.status(200).json({
    status: 'success',
    data: {
      totalRequests: concurrentRequests,
      successful,
      failed,
      errorReasons
    }
  });
});
