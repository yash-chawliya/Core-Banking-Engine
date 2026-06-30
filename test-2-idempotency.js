const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function runIdempotencyTest() {
  console.log('--- Test 2: Idempotency (The Double Click Problem) ---');
  
  const sender = await prisma.account.create({
    data: { userId: 9993, accountNumber: `IDM-${Date.now()}-1`, balance: 1000 }
  });
  const receiver = await prisma.account.create({
    data: { userId: 9994, accountNumber: `IDM-${Date.now()}-2`, balance: 0 }
  });

  console.log(`User clicks "Transfer $50" button 3 times rapidly due to lag...`);

  // Simulating a UI bug / network lag where the exact same transfer request is sent 3 times
  const payload = {
    senderAccountId: sender.id,
    receiverAccountId: receiver.id,
    amount: 50
    // Ideal fix: We should pass `idempotencyKey: 'some-uuid'` here!
  };

  const requests = Array(3).fill(0).map(() => 
    fetch('http://localhost:3000/api/transactions/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(res => res.json())
  );

  await Promise.all(requests);

  const finalSender = await prisma.account.findUnique({ where: { id: sender.id } });
  console.log(`\nFinal Sender Balance: $${finalSender.balance}`);

  if (Number(finalSender.balance) === 850) {
    console.log('❌ FAIL: The system processed the exact same click 3 times. $150 was transferred instead of $50.');
    console.log('💡 Fix: Implement an Idempotency-Key header to reject duplicate requests.');
  } else if (Number(finalSender.balance) === 950) {
    console.log('✅ PASS: The system is idempotent!');
  }

  await prisma.$disconnect();
}

runIdempotencyTest().catch(console.error);
