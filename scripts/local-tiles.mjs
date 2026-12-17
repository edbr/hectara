// Attach large local-only datasets to the preview without copying their contents.
// No archives or credentials are uploaded. Cloud builds use explicit public URLs.
import { existsSync, linkSync, mkdirSync, renameSync, statSync, unlinkSync } from "node:fs";

const target = process.argv[2];
if (!["public", "out", "detach"].includes(target)) throw new Error("Invalid preview target");
for (const name of ["car", "saopaulo"]) {
  const file = `local-tiles/${name}.pmtiles`;
  const destination = `${target === "detach" ? "public" : target}/tiles/${name}.pmtiles`;
  if (target === "detach") {
    if (existsSync(destination) && existsSync(file) && statSync(file).ino === statSync(destination).ino) {
      unlinkSync(destination);
    }
    continue;
  }
  if (process.env.CI || !existsSync(file)) continue;
  mkdirSync(`${target}/tiles`, { recursive:true });
  if (existsSync(destination) && statSync(file).ino === statSync(destination).ino) continue;
  const temp = destination + "." + process.pid;
  linkSync(file,temp);
  renameSync(temp,destination);
}
