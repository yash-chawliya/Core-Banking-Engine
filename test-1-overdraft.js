const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function runOverdraftTest() {
  console.log('--- Test 1: Concurrent Overdraft (The Double Spend) ---');
  
  // 1. Create a dummy sender with exactly $100 and a dummy receiver
  const sender = await prisma.account.create({
    data: { userId: 9991, accountNumber: `SND-${Date.now()}`, balance: 100 }
  });
  const receiver = await prisma.account.create({
    data: { userId: 9992, accountNumber: `RCV-${Date.now()}`, balance: 0 }
  });

  console.log(`Created Sender (${sender.id}) with $100 balance.`);
  console.log(`Firing 5 simultaneous requests to transfer $100 out of Sender...`);

  // 2. Fire 5 concurrent API requests to transfer $100
  const payload = {
    senderAccountId: sender.id,
    receiverAccountId: receiver.id,
    amount: 100
  };

  const requests = Array(5).fill(0).map(() => 
    fetch('http://localhost:3000/api/transactions/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(res => res.json())
  );

  const results = await Promise.all(requests);
  
  const successes = results.filter(r => r.status === 'success').length;
  const failures = results.filter(r => r.status === 'error').map(r => r.message);

  console.log(`\nSuccessful Transfers: ${successes}`);
  console.log(`Failed Transfers: ${failures.length} (Reasons: ${[...new Set(failures)].join(', ')})`);

  // 3. Verify final balance
  const finalSender = await prisma.account.findUnique({ where: { id: sender.id } });
  console.log(`\nFinal Sender Balance: $${finalSender.balance}`);
  
  if (Number(finalSender.balance) < 0) {
    console.error('❌ FAIL: The system allowed an overdraft! Balance is negative.');
  } else if (Number(finalSender.balance) === 0 && successes === 1) {
    console.log('✅ PASS: The system successfully blocked the concurrent overdraft attempts!');
  } else {
    console.log('⚠️ UNEXPECTED RESULT');
  }

  await prisma.$disconnect();
}

runOverdraftTest().catch(console.error);
