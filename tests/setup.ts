// Tests run against a separate database (rasokh_test) that's wiped at the start of each test file that needs it
process.env.DATABASE_URL ??= "postgresql://rasokh:rasokh@localhost:5432/rasokh_test";
process.env.APP_URL ??= "http://localhost:3000";
process.env.BETTER_AUTH_SECRET ??= "test-secret-test-secret-test-secret-000";
