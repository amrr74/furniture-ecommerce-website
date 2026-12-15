import { createApp } from "../server/app.js";
import { ensureDataFiles } from "../server/lib/jsonFile.js";

const app = createApp({ serveDist: false });
const ready = ensureDataFiles();

export default async function handler(req, res) {
  await ready;
  return app(req, res);
}