const fs = require("fs");
const path = require("path");

const BINARY = path.join(
  __dirname,
  "..",
  "node_modules",
  "app-builder-bin",
  "win",
  "x64",
  "app-builder.exe"
);

if (!fs.existsSync(BINARY)) {
  console.log("app-builder.exe not found, skipping patch.");
  process.exit(0);
}

const buf = fs.readFileSync(BINARY);
const target = Buffer.from("-snld");
const replacement = Buffer.from("-snl-");
let count = 0;

for (let i = 0; i <= buf.length - target.length; i++) {
  if (buf.slice(i, i + target.length).equals(target)) {
    replacement.copy(buf, i);
    count++;
  }
}

if (count > 0) {
  fs.writeFileSync(BINARY, buf);
  console.log(`Patched app-builder.exe: replaced -snld with -snl- (${count} occurrence${count !== 1 ? "s" : ""})`);
} else {
  console.log("app-builder.exe already patched or -snld not found.");
}
