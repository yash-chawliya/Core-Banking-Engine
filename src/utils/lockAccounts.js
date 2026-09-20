const lockAccounts = async (tx, accountIds) => {
  const [firstAccountId, secondAccountId] = [...accountIds].sort((left, right) => left - right);

  return tx.$queryRaw`
    SELECT id, balance, version
    FROM "Account"
    WHERE id IN (${firstAccountId}, ${secondAccountId})
    ORDER BY id
    FOR UPDATE
  `;
};

module.exports = { lockAccounts };