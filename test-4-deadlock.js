const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function runDeadlockTest() {
  console.log('--- Test 4: Circular Deadlock Testing ---');
  
  const accA = await prisma.account.create({
    data: { userId: 9995, accountNumber: `DLK-${Date.now()}-A`, balance: 500 }
  });
  const accB = await prisma.account.create({
    data: { userId: 9996, accountNumber: `DLK-${Date.now()}-B`, balance: 500 }
  });

  console.log(`Account A ($500) and Account B ($500) created.`);
  console.log(`Firing 20 requests: A transferring to B, and B transferring to A simultaneously...`);

  const requests = [];
  
  for (let i = 0; i < 10; i++) {
    // A -> B
    requests.push(fetch('http://localhost:3000/api/transactions/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senderAccountId: accA.id, receiverAccountId: accB.id, amount: 10 })
    }));

    // B -> A
    requests.push(fetch('http://localhost:3000/api/transactions/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senderAccountId: accB.id, receiverAccountId: accA.id, amount: 10 })
    }));
  }

  const results = await Promise.all(requests.map(req => req.then(res => res.json())));
  
  // Track how much money ACTUALLY successfully moved
  let aToB_successful_amount = 0;
  let bToA_successful_amount = 0;

  results.forEach((res, index) => {
    if (res.status === 'success') {
      if (index % 2 === 0) aToB_successful_amount += 10; // even index was A->B
      else bToA_successful_amount += 10; // odd index was B->A
    }
  });

  const successes = results.filter(r => r.status === 'success').length;
  const failures = results.filter(r => r.status !== 'success').length;

  console.log(`\nResults: ${successes} successful, ${failures} failed.`);

  const finalA = await prisma.account.findUnique({ where: { id: accA.id } });
  const finalB = await prisma.account.findUnique({ where: { id: accB.id } });

  const expectedA = 500 - aToB_successful_amount + bToA_successful_amount;
  const expectedB = 500 - bToA_successful_amount + aToB_successful_amount;

  console.log(`\nFinal Account A Balance: $${finalA.balance} (Expected: ${expectedA})`);
  console.log(`Final Account B Balance: $${finalB.balance} (Expected: ${expectedB})`);

  if (successes === 20 && failures === 0 && Number(finalA.balance) === expectedA && Number(finalB.balance) === expectedB) {
    console.log('✅ PASS: Deterministic row locking completed all circular transfers without a deadlock.');
  } else {
    console.log('❌ FAIL: Circular transfer handling did not complete all requests or balances are incorrect.');
  }

  await prisma.$disconnect();
}

runDeadlockTest().catch(console.error);
