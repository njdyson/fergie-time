/** Test files run side by side, so each worker gets a database of its own. */
process.env.DATA_DIR = `${process.env.DATA_DIR}-${process.env.VITEST_POOL_ID ?? 0}`;
