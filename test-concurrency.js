const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function runTest() {
  // Fetch any 2 accounts
  const accounts = await prisma.account.findMany({ take: 2 });
  if (accounts.length < 2) {
    console.error('Not enough accounts in DB');
    process.exit(1);
  }

  const [sender, receiver] = accounts;

  console.log(`Initial Sender (${sender.id}) Balance:`, sender.balance);
  console.log(`Initial Receiver (${receiver.id}) Balance:`, receiver.balance);

  const payload = {
    senderAccountId: sender.id,
    receiverAccountId: receiver.id,
    amount: 1, // small amount
    concurrentRequests: 200 // 15 simultaneous transfer requests
  };

  console.log(`\nTriggering load test endpoint with ${payload.concurrentRequests} requests...`);
  const res = await fetch('http://localhost:3000/api/simulate-load', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await res.json();
  console.log('\nSimulation Results:');
  console.log(JSON.stringify(data, null, 2));

  // Fetch final balances
  const finalSender = await prisma.account.findUnique({ where: { id: sender.id } });
  const finalReceiver = await prisma.account.findUnique({ where: { id: receiver.id } });
  
  console.log('\nFinal Balances:');
  console.log(`Sender Balance changed by:`, Number(finalSender.balance) - Number(sender.balance));
  console.log(`Receiver Balance changed by:`, Number(finalReceiver.balance) - Number(receiver.balance));

  const successful = data.data?.successful ?? 0;
  const expectedSender = Number(sender.balance) - successful;
  const expectedReceiver = Number(receiver.balance) + successful;
  const balancesAreConsistent =
    Number(finalSender.balance) === expectedSender &&
    Number(finalReceiver.balance) === expectedReceiver;

  if (balancesAreConsistent) {
    console.log('✅ PASS: Final balances match the number of committed pessimistic transfers.');
  } else {
    console.error(`❌ FAIL: Expected sender ${expectedSender} and receiver ${expectedReceiver}.`);
  }

  await prisma.$disconnect();
}

runTest().catch(console.error);
