async function runStatementTest() {
  console.log('--- Test 3: Statement Integrity Check ---');
  
  // We'll test account ID 1, which has undergone hundreds of concurrent transactions
  const accountId = 1;
  console.log(`Fetching statement for Account ${accountId}...`);

  const res = await fetch(`http://localhost:3000/api/accounts/${accountId}/statement`);
  const json = await res.json();

  if (json.status !== 'success') {
    console.error('Failed to fetch statement:', json);
    return;
  }

  const { statement, currentBalance } = json.data;
  console.log(`Statement retrieved! Total transactions on record: ${statement.length}`);
  
  if (statement.length === 0) {
    console.log('No transactions found. Run the load test first.');
    return;
  }

  // The last transaction's running balance should exactly match the actual current balance
  const lastTx = statement[statement.length - 1];
  const finalRunningBalance = lastTx.balanceAfterTx;

  console.log(`\nCalculated running balance (from ledger): $${finalRunningBalance}`);
  console.log(`Actual current balance (from Account table): $${currentBalance}`);

  if (Math.abs(finalRunningBalance - currentBalance) < 0.0001) {
    console.log('✅ PASS: Financial ledger perfectly matches the actual balances!');
  } else {
    console.log('❌ FAIL: Ledger mismatch detected. Concurrency broke the statement ordering/calculations.');
  }
}

runStatementTest().catch(console.error);
