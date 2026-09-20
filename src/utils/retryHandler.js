const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Executes a function with exponential backoff retries.
 * Useful for handling transient database concurrency conflicts.
 * 
 * @param {Function} operation - The operation to retry (should return a Promise)
 * @param {number} maxRetries - Maximum number of retries
 * @param {number} baseDelayMs - Base delay in milliseconds
 */
const withRetry = async (operation, maxRetries = 3, baseDelayMs = 100) => {
  let attempt = 0;
  while (attempt <= maxRetries) {
    try {
      return await operation();
    } catch (error) {
      // Check if it's our custom Concurrency Conflict error or Prisma's P2025 (Record not found)
      // which can happen if updateMany doesn't find the record with the expected version
      const isRetryableConflict =
        error.message === 'Concurrency Conflict' ||
        error.code === 'P2025' ||
        error.code === 'P2034' ||
        error.code === '40P01' ||
        error.code === '40001' ||
        error.message?.includes('Concurrency Conflict');

      if (isRetryableConflict) {
        if (attempt === maxRetries) {
          throw new Error(`Transaction failed after ${maxRetries} retries due to high concurrency.`);
        }
        
        // Exponential backoff with some jitter to avoid thundering herd
        const delay = baseDelayMs * Math.pow(2, attempt) + Math.random() * 50;
        console.warn(`[Retry ${attempt + 1}/${maxRetries}] Concurrency conflict detected. Retrying in ${Math.round(delay)}ms...`);
        
        await wait(delay);
        attempt++;
      } else {
        // If it's a different error (e.g., Insufficient funds), throw immediately
        throw error;
      }
    }
  }
};

module.exports = { withRetry };
