const mongoose = require("mongoose");

const { spawn } = require("node:child_process");
const { existsSync } = require("node:fs");
const { createConnection } = require("node:net");
const path = require("node:path");

async function startLocalDatabase(uri) {
  const dbPath = path.resolve(__dirname, "../../.footscape-db.local");
  if (process.env.NODE_ENV === "production" ||
      uri !== "mongodb://127.0.0.1:27018/footscape_local" ||
      !existsSync(path.join(dbPath, "WiredTiger"))) return;

  // The VS Code task may already own this database.
  const running = await new Promise((resolve, reject) => {
    const socket = createConnection(27018, "127.0.0.1", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", error => error.code === "ECONNREFUSED" ? resolve(false) : reject(error));
  });
  if (running) return;

  console.log("Starting Footscape MongoDB on port 27018...");
  const mongo = spawn("mongod", [
    "--bind_ip", "127.0.0.1", "--port", "27018", "--dbpath", dbPath,
    "--logpath", path.join(dbPath, "mongodb.log"), "--logappend",
  ], { detached: true, stdio: "ignore" });
  await new Promise((resolve, reject) => {
    mongo.once("error", reject);
    mongo.once("spawn", resolve);
  });

  let shuttingDown = false;
  const stop = () => {
    shuttingDown = true;
    mongo.kill();
  };
  process.once("exit", stop);
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  mongo.once("exit", () => {
    process.off("exit", stop);
    if (shuttingDown) process.exit(0);
    console.error("Local MongoDB stopped. Check .footscape-db.local/mongodb.log");
    process.exit(1);
  });
}

async function connectDatabase() {
  const connectionString = process.env.MONGODB_URI;

  if (!connectionString) {
    throw new Error("MONGODB_URI is missing. Add it to backend/.env before starting the server.");
  }

  await startLocalDatabase(connectionString);
  await mongoose.connect(connectionString);
  console.log(`Connected to MongoDB: ${mongoose.connection.name}`);
}

module.exports = connectDatabase;
