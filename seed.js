const { PrismaClient } = require('@prisma/client');
const { v4: uuidv4 } = require('uuid');

const prisma = new PrismaClient();

async function main() {
  console.log('Starting to seed 100 accounts...');
  
  const accountsToCreate = [];
  
  for (let i = 0; i < 100; i++) {
    const userId = Math.floor(Math.random() * 1000) + 1; // Random user ID between 1 and 1000
    // Generate a somewhat realistic account number (12 digits)
    const accountNumber = Math.floor(100000000000 + Math.random() * 900000000000).toString();
    const balance = (Math.random() * 50000).toFixed(4); // Balance up to ~50,000.0000
    
    accountsToCreate.push({
      userId,
      accountNumber,
      balance,
    });
  }

  // Use createMany to insert them all at once (or skipDuplicates just in case of account number collision)
  const result = await prisma.account.createMany({
    data: accountsToCreate,
    skipDuplicates: true,
  });

  console.log(`Successfully created ${result.count} accounts.`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
