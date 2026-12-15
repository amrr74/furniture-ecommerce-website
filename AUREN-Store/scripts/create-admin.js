/**
 * =========================================================
 * scripts/create-admin.js
 * إنشاء أول حساب أدمن من الترمنال (أو تحويل حساب موجود لأدمن).
 *
 *   npm run create-admin
 *
 * The email is pre-filled with the store's admin address (admin@gmail.com):
 * press Enter to accept it. The password is typed HIDDEN and asked twice, so
 * it never appears on screen, in the shell history, or in any file.
 *
 * There is no default password and no account is created by the project
 * itself: the first admin exists only after someone runs this command.
 *
 * Automation (tests, CI) may feed the password through stdin instead of typing:
 *   printf '%s\n' "$PASSWORD" | npm run create-admin -- --password-stdin
 * or set ADMIN_PASSWORD in the environment. The old `--password "..."` flag is
 * gone on purpose: a password typed on the command line ends up in history.
 * =========================================================
 */
import readline from "node:readline";
import { nextNumberId, readJson, updateJson } from "../server/lib/jsonFile.js";
import { hashPassword } from "../server/lib/auth.js";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  isValidEmail,
  isValidName,
  isValidPassword,
  normalizeEmail,
  normalizeName
} from "../server/lib/validate.js";

// The address the shop owner asked for. It is only a pre-filled suggestion:
// nothing is created until this script runs and a password is chosen.
const DEFAULT_ADMIN_EMAIL = "admin@gmail.com";

// Passwords that are known from other leaks / too obvious to protect an admin.
const REJECTED_PASSWORDS = new Set([
  "password1",
  "password123",
  "passw0rd1",
  "admin123",
  "admin1234",
  "admin12345",
  "12345678",
  "123456789",
  "qwerty123",
  "iloveyou1",
  "welcome1",
  "letmein1"
]);

function argValue(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index !== -1 ? process.argv[index + 1] : undefined;
}

const hasFlag = (name) => process.argv.includes(`--${name}`);

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) =>
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    })
  );
}

/** Types the password without showing it. */
function askHidden(question) {
  if (!process.stdin.isTTY) return Promise.resolve(null);

  return new Promise((resolve) => {
    process.stdout.write(question);
    const input = process.stdin;
    let value = "";

    const finish = () => {
      input.setRawMode(false);
      input.pause();
      input.removeListener("data", onData);
      process.stdout.write("\n");
      resolve(value);
    };

    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") return finish();
        if (char === "\u0003") {
          process.stdout.write("\n");
          process.exit(1);
        }
        if (char === "\u007F" || char === "\b") value = value.slice(0, -1);
        else if (char >= " ") value += char;
      }
    };

    input.setRawMode(true);
    input.resume();
    input.setEncoding("utf8");
    input.on("data", onData);
  });
}

/** Reads the whole of stdin (used by --password-stdin for tests). */
async function readStdin() {
  if (process.stdin.isTTY) return "";
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8").split(/\r?\n/)[0] ?? "";
}

function fail(message) {
  console.error(`\n  ${message}\n`);
  process.exit(1);
}

function checkPassword(password) {
  if (!isValidPassword(password)) {
    return `The password needs ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters, with an uppercase letter, a lowercase letter and a number, English letters only.`;
  }
  if (REJECTED_PASSWORDS.has(password.toLowerCase())) {
    return "That password is too common to protect an admin account. Choose a different one.";
  }
  return "";
}

async function main() {
  const existing = await readJson("users.json", []);

  let email = normalizeEmail(argValue("email") ?? process.env.ADMIN_EMAIL ?? "");
  if (!email) {
    const typed = await ask(`Admin email [${DEFAULT_ADMIN_EMAIL}]: `);
    email = normalizeEmail(typed || DEFAULT_ADMIN_EMAIL);
  }
  if (!isValidEmail(email)) fail(`"${email}" is not a valid email address.`);

  const alreadyThere = existing.find((user) => user.email === email);
  let name = normalizeName(argValue("name") ?? process.env.ADMIN_NAME ?? alreadyThere?.name ?? "");
  if (!name) name = normalizeName(await ask("Admin name: "));
  if (!isValidName(name)) fail("The name must be 3-50 letters (Arabic or English).");

  // ---- password: hidden prompt (or stdin for automation) ----
  let password = process.env.ADMIN_PASSWORD || "";
  if (!password && hasFlag("password-stdin")) password = (await readStdin()).trim();

  if (!password) {
    if (!process.stdin.isTTY) {
      fail(
        "No password given and no terminal to type it in.\n" +
          "  Run `npm run create-admin` in a terminal, or pipe the password in:\n" +
          "  printf '%s\\n' \"$PASSWORD\" | npm run create-admin -- --password-stdin"
      );
    }
    password = (await askHidden("Admin password (typing is hidden): ")) ?? "";
    const problem = checkPassword(password);
    if (problem) fail(problem);

    const again = (await askHidden("Type the same password again: ")) ?? "";
    if (again !== password) fail("The two passwords do not match. Nothing was saved.");
  }

  const problem = checkPassword(password);
  if (problem) fail(problem);

  const saved = await updateJson("users.json", [], (users) => {
    const found = users.find((user) => user.email === email);
    if (found) {
      found.name = name;
      found.role = "admin";
      found.password = hashPassword(password);
      found.updatedAt = new Date().toISOString();
      return found;
    }
    const created = {
      id: nextNumberId(users, "usr"),
      name,
      email,
      password: hashPassword(password),
      role: "admin",
      avatar: null,
      createdAt: new Date().toISOString()
    };
    users.push(created);
    return created;
  });

  console.log("");
  console.log(
    alreadyThere
      ? `  Updated ${saved.email} (${saved.id}) to admin.`
      : `  Created admin ${saved.email} (${saved.id}).`
  );
  console.log(`  The password you typed was saved as a scrypt hash, never as text.`);
  console.log("");
  console.log("  Next:  npm run dev");
  console.log("         open http://localhost:5173/login and sign in with this email");
  console.log("         then open http://localhost:5173/admin");
  console.log("");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
