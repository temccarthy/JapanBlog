// One-off local tool — not imported by the app. Run with:
//   npx tsx scripts/hash-password.ts <password>
import bcrypt from "bcryptjs";

const password = process.argv[2];
if (!password) {
  console.error("Usage: npx tsx scripts/hash-password.ts <password>");
  process.exit(1);
}

const hash = bcrypt.hashSync(password, 11);
console.log(hash);
