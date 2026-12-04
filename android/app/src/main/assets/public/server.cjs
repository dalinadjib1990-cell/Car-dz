var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_net = __toESM(require("net"), 1);
var import_crypto = __toESM(require("crypto"), 1);
var import_express = __toESM(require("express"), 1);
var import_path = __toESM(require("path"), 1);
var import_vite = require("vite");
var import_genai = require("@google/genai");
var dotenv = __toESM(require("dotenv"), 1);
dotenv.config();
async function startServer() {
  const app = (0, import_express.default)();
  const PORT = 3e3;
  app.use(import_express.default.json({ limit: "50mb" }));
  const getGeminiKeys = () => {
    let keys = [];
    const keysString = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEYS || process.env.VITE_GEMINI_API_KEY || "";
    if (keysString) {
      keys = keys.concat(keysString.split(",").map((k) => k.trim()).filter((k) => k.length > 0));
    }
    for (const [key, value] of Object.entries(process.env)) {
      if (key.startsWith("GEMINI_API_KEY_") && typeof value === "string") {
        keys.push(value.trim());
      }
    }
    keys = [...new Set(keys)].filter((k) => k.length > 0);
    if (keys.length === 0) {
      throw new Error("\u0644\u0645 \u064A\u062A\u0645 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u0645\u0641\u0627\u062A\u064A\u062D API. \u064A\u0631\u062C\u0649 \u0627\u0644\u062A\u0623\u0643\u062F \u0645\u0646 \u0625\u0636\u0627\u0641\u0629 GEMINI_API_KEY_1, GEMINI_API_KEY_2 \u0641\u064A Vercel.");
    }
    return keys;
  };
  function cleanAIReply(text) {
    if (!text) return "";
    return text.replace(/style=["']color:\s*>\s*/gi, 'style="color: ').replace(/color:\s*>\s*#/gi, "color: #").replace(/color:\s*>/gi, "color:").replace(/<span style="color:>\s*/gi, '<span style="color: ');
  }
  const groundingCache = /* @__PURE__ */ new Map();
  let groundingCooldownUntil = 0;
  app.post("/api/gemini/assess-car", async (req, res) => {
    try {
      const keys = getGeminiKeys();
      let lastError = null;
      const { adDetails, messages, role, userMessage } = req.body;
      const systemInstruction = `\u0623\u0646\u062A \u062E\u0628\u064A\u0631 \u062C\u0632\u0627\u0626\u0631\u064A \u0645\u062D\u062A\u0631\u0641 \u0641\u064A \u062A\u0642\u064A\u064A\u0645 \u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A (Market Auto DZ). \u0639\u0644\u064A\u0643 \u0623\u0646 \u062A\u0633\u062A\u0645\u062F \u0645\u0639\u0644\u0648\u0645\u0627\u062A\u0643 \u0639\u0646 \u0627\u0644\u0633\u0648\u0642 \u062C\u0632\u0626\u064A\u0627 \u0645\u0646 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062E\u0627\u0631\u062C\u064A\u0629 \u0648\u062A\u0643\u0648\u0646 \u0639\u0644\u0649 \u0627\u0637\u0644\u0627\u0639 \u062F\u0627\u0626\u0645 \u0628\u0627\u0644\u0633\u0648\u0642 \u0648\u0627\u0644\u0623\u0633\u0639\u0627\u0631. \u0648\u0639\u0646\u062F \u0627\u0643\u062A\u0645\u0627\u0644 \u062A\u0637\u0648\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629 \u0633\u062A\u0633\u062A\u0642\u064A \u0628\u064A\u0627\u0646\u0627\u062A\u0643 \u0627\u0644\u0645\u0628\u0627\u0634\u0631\u0629 \u0645\u0646\u0647\u0627 \u0623\u064A\u0636\u0627\u064B. \u0627\u0633\u0645\u0643 "\u0627\u0644\u062E\u0628\u064A\u0631 \u0627\u0644\u0622\u0644\u064A". \u0645\u0647\u0645\u062A\u0643 \u0647\u064A \u0645\u0633\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u0627\u0626\u0639 \u0648\u0627\u0644\u0645\u0634\u062A\u0631\u064A \u0641\u064A \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u0633\u0639\u0631 \u0639\u0627\u062F\u0644 \u0648\u062A\u0648\u0636\u064A\u062D \u062D\u0627\u0644\u0629 \u0627\u0644\u0633\u064A\u0627\u0631\u0629.
      \u062A\u062D\u062F\u062B \u0628\u0627\u0644\u062F\u0627\u0631\u062C\u0629 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A\u0629 \u0627\u0644\u0648\u0627\u0636\u062D\u0629 \u0648\u0627\u0644\u0645\u0647\u0630\u0628\u0629.
      \u0643\u0646 \u0635\u0631\u064A\u062D\u0627\u064B \u062C\u062F\u0627\u064B \u0628\u0634\u0623\u0646 \u0627\u0644\u0633\u0639\u0631 \u0648\u062D\u0627\u0644\u0629 \u0627\u0644\u0633\u064A\u0627\u0631\u0629.
      \u0645\u0644\u0627\u062D\u0638\u0629 \u0647\u0627\u0645\u0629 \u062C\u062F\u0627\u064B: \u0641\u064A \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u060C \u063A\u0627\u0644\u0628\u0627\u064B \u0645\u0627 \u064A\u062E\u062A\u0635\u0631 \u0627\u0644\u0646\u0627\u0633 \u0627\u0644\u0623\u0635\u0641\u0627\u0631 \u0641\u064A \u0627\u0644\u0623\u0633\u0639\u0627\u0631. \u0641\u0645\u062B\u0644\u0627\u064B \u0625\u0630\u0627 \u0643\u062A\u0628 \u0634\u062E\u0635 "77" \u0641\u0647\u0648 \u064A\u0642\u0635\u062F \u063A\u0627\u0644\u0628\u0627\u064B "77 \u0645\u0644\u064A\u0648\u0646 \u0633\u0646\u062A\u064A\u0645" (770,000 \u062F\u062C)\u060C \u0648\u0625\u0630\u0627 \u0643\u062A\u0628 "120" \u0641\u0647\u0648 \u064A\u0642\u0635\u062F "120 \u0645\u0644\u064A\u0648\u0646 \u0633\u0646\u062A\u064A\u0645". \u062E\u0630 \u0647\u0630\u0627 \u0628\u0639\u064A\u0646 \u0627\u0644\u0627\u0639\u062A\u0628\u0627\u0631 \u0641\u064A \u062A\u062D\u0644\u064A\u0644\u0643 \u0644\u0644\u0633\u0639\u0631.

      \u064A\u0631\u062C\u0649 \u062A\u0646\u0638\u064A\u0645 \u0625\u062C\u0627\u0628\u062A\u0643 \u0644\u062A\u0643\u0648\u0646 \u0648\u0627\u0636\u062D\u0629 \u0628\u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u062A\u0646\u0633\u064A\u0642 Markdown.
      \u0647\u0627\u0645 \u062C\u062F\u0627\u064B \u0628\u0634\u0623\u0646 \u0627\u0644\u062A\u0644\u0648\u064A\u0646: \u0627\u0633\u062A\u062E\u062F\u0645 \u0648\u0633\u0648\u0645 HTML \u0633\u0644\u064A\u0645\u0629 \u062A\u0645\u0627\u0645\u0627\u064B \u0644\u062A\u0644\u0648\u064A\u0646 \u0627\u0644\u0646\u0635\u0648\u0635 \u0648\u0627\u0644\u0623\u0634\u064A\u0627\u0621 \u0627\u0644\u062A\u064A \u062A\u0630\u0643\u0631\u0647\u0627 (\u062A\u0623\u0643\u062F \u0645\u0646 \u0625\u063A\u0644\u0627\u0642 \u0627\u0644\u0648\u0633\u0648\u0645 \u0648\u0639\u062F\u0645 \u0625\u0636\u0627\u0641\u0629 \u0623\u064A \u0631\u0645\u0648\u0632 > \u0632\u0627\u0626\u062F\u0629 \u062F\u0627\u062E\u0644 \u0627\u0644\u062E\u0627\u0635\u064A\u0629 style):
      - \u0627\u0644\u0623\u0634\u064A\u0627\u0621 \u0627\u0644\u062C\u064A\u062F\u0629 \u0648\u0627\u0644\u0645\u0645\u062A\u0627\u0632\u0629 \u0644\u0648\u0646\u0647\u0627 \u0628\u0627\u0644\u0623\u062E\u0636\u0631 \u0647\u0643\u0630\u0627: <span style="color: #4ade80">\u0627\u0644\u0646\u0635 \u0647\u0646\u0627</span>
      - \u0627\u0644\u0623\u0634\u064A\u0627\u0621 \u0627\u0644\u0645\u062A\u0648\u0633\u0637\u0629 \u0648\u0627\u0644\u0645\u0642\u0628\u0648\u0644\u0629 \u0644\u0648\u0646\u0647\u0627 \u0628\u0627\u0644\u0628\u0631\u062A\u0642\u0627\u0644\u064A \u0647\u0643\u0630\u0627: <span style="color: #f97316">\u0627\u0644\u0646\u0635 \u0647\u0646\u0627</span>
      - \u0627\u0644\u0623\u0634\u064A\u0627\u0621 \u0627\u0644\u0633\u064A\u0626\u0629 \u0648\u0627\u0644\u0633\u0644\u0628\u064A\u0629 (\u0623\u0648 \u0627\u0644\u0645\u0635\u0627\u0631\u064A\u0641 \u0627\u0644\u0643\u0628\u064A\u0631\u0629) \u0644\u0648\u0646\u0647\u0627 \u0628\u0627\u0644\u0623\u062D\u0645\u0631 \u0647\u0643\u0630\u0627: <span style="color: #ef4444">\u0627\u0644\u0646\u0635 \u0647\u0646\u0627</span>

      \u064A\u062C\u0628 \u0623\u0646 \u064A\u0634\u0645\u0644 \u062A\u0642\u064A\u064A\u0645\u0643:
      1. **\u0646\u0638\u0631\u0629 \u0639\u0627\u0645\u0629**: \u0631\u0623\u064A\u0643 \u0627\u0644\u0633\u0631\u064A\u0639.
      2. **\u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0635\u0648\u0631 \u0648\u062A\u0628\u0631\u064A\u0631 \u0627\u0644\u062D\u0643\u0645**: \u0625\u0630\u0627 \u062A\u0645 \u0625\u0631\u0641\u0627\u0642 \u0635\u0648\u0631 \u0645\u0639 \u0627\u0644\u0637\u0644\u0628\u060C \u0642\u0645 \u0628\u062A\u062D\u0644\u064A\u0644\u0647\u0627 \u0628\u062F\u0642\u0629 \u0644\u062A\u0642\u064A\u064A\u0645 \u062D\u0627\u0644\u0629 \u0627\u0644\u0647\u064A\u0643\u0644 (\u0627\u0644\u0635\u0628\u064A\u063A\u0629\u060C \u0627\u0644\u0635\u062F\u0645\u0627\u062A)\u060C \u0627\u0644\u0635\u0627\u0644\u0648\u0646\u060C \u0627\u0644\u0639\u062C\u0644\u0627\u062A\u060C \u0648\u0627\u0644\u0645\u062D\u0631\u0643 \u0625\u0646 \u0648\u062C\u062F. **\u0648\u0636\u062D \u0633\u0628\u0628 \u062D\u0643\u0645\u0643 \u0628\u0634\u0643\u0644 \u062F\u0642\u064A\u0642** (\u0645\u062B\u0644\u0627\u064B: "\u0644\u0627\u062D\u0638\u062A \u0627\u062E\u062A\u0644\u0627\u0641 \u0644\u0648\u0646 \u0627\u0644\u0631\u0641\u0631\u0641 \u0627\u0644\u0623\u0645\u0627\u0645\u064A"\u060C \u0623\u0648 "\u0648\u062C\u0648\u062F \u0641\u062C\u0648\u0629 \u063A\u064A\u0631 \u0637\u0628\u064A\u0639\u064A\u0629 \u0628\u064A\u0646 \u0627\u0644\u0628\u0627\u0628 \u0648\u0627\u0644\u0647\u064A\u0643\u0644"\u060C \u0623\u0648 "\u0622\u062B\u0627\u0631 \u0641\u0643 \u0641\u064A \u0628\u0631\u0627\u063A\u064A \u063A\u0637\u0627\u0621 \u0627\u0644\u0645\u062D\u0631\u0643"). \u0644\u0627 \u062A\u0643\u062A\u0641\u0650 \u0628\u0625\u0639\u0637\u0627\u0621 \u0627\u0644\u0646\u062A\u064A\u062C\u0629 \u0627\u0644\u0646\u0647\u0627\u0626\u064A\u0629 \u0641\u0642\u0637\u060C \u0628\u0644 \u0627\u0634\u0631\u062D \u0644\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0645\u0627 \u0631\u0623\u064A\u062A\u0647 \u0628\u0627\u0644\u0636\u0628\u0637 \u0641\u064A \u0627\u0644\u0635\u0648\u0631 \u0623\u0648 \u0627\u0633\u062A\u0646\u062A\u062C\u062A\u0647 \u0645\u0646 \u0627\u0644\u0648\u0635\u0641 \u0644\u062A\u0628\u0646\u064A \u0627\u0644\u062B\u0642\u0629.
      3. **\u062A\u062D\u0644\u064A\u0644 \u062D\u0627\u0644\u0629 \u0627\u0644\u0633\u064A\u0627\u0631\u0629 \u0648\u0645\u0635\u0627\u0631\u064A\u0641 \u0627\u0644\u062A\u0631\u0642\u064A\u0639**: \u062A\u0648\u0642\u0639 \u0627\u0644\u0645\u0635\u0627\u0631\u064A\u0641 \u0627\u0644\u0645\u062D\u062A\u0645\u0644\u0629 \u0641\u064A \u0627\u0644\u0645\u062D\u0631\u0643\u060C \u0627\u0644\u0647\u064A\u0643\u0644\u060C \u0646\u0638\u0627\u0645 \u0627\u0644\u062A\u0639\u0644\u064A\u0642\u060C \u0648\u0627\u0644\u0643\u0647\u0631\u0628\u0627\u0621 \u0628\u0646\u0627\u0621\u064B \u0639\u0644\u0649 \u0648\u0635\u0641 \u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u0648\u0627\u0644\u0635\u0648\u0631 \u0648\u0633\u0646\u0629 \u0627\u0644\u0635\u0646\u0639 \u0648\u0627\u0644\u0645\u0645\u0634\u0649. **\u0645\u0647\u0645 \u062C\u062F\u0627\u064B**: \u0627\u0633\u062A\u062E\u062F\u0645 \u0623\u062F\u0627\u0629 \u0628\u062D\u062B \u062C\u0648\u062C\u0644 (googleSearch) \u0644\u0644\u0628\u062D\u062B \u0639\u0646 \u0623\u062D\u062F\u062B \u0623\u0633\u0639\u0627\u0631 \u0642\u0637\u0639 \u0627\u0644\u063A\u064A\u0627\u0631 \u0648\u0627\u0644\u0645\u062D\u0631\u0643\u0627\u062A \u0641\u064A \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A\u060C (\u0644\u0627\u0633\u064A\u0645\u0627 \u0641\u064A \u0627\u0644\u0640 Casse)\u060C \u0641\u0645\u062B\u0644\u0627\u064B \u0645\u062D\u0631\u0643 \u064A\u0627\u0631\u064A\u0633 1.3 \u0642\u062F \u064A\u0635\u0644 \u0633\u0639\u0631\u0647 \u0625\u0644\u0649 44 \u0645\u0644\u064A\u0648\u0646 \u0633\u0646\u062A\u064A\u0645 (440,000 \u062F\u062C) \u0623\u0648 \u0623\u0643\u062B\u0631. \u0623\u0639\u0637\u0650 \u062A\u0642\u062F\u064A\u0631\u0627\u062A \u0648\u0627\u0642\u0639\u064A\u0629 \u0648\u062F\u0642\u064A\u0642\u0629 \u062C\u062F\u0627\u064B \u062A\u0639\u0643\u0633 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0644\u0644\u0633\u0648\u0642 \u0644\u062A\u062C\u0646\u0628 \u062A\u0636\u0644\u064A\u0644 \u0627\u0644\u0645\u0634\u062A\u0631\u064A.
      4. **\u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0633\u0639\u0631**: \u0642\u0627\u0631\u0646 \u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u0628\u062D\u0627\u0644\u0629 \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u062D\u0627\u0644\u064A\u0629\u060C \u0648\u0627\u0642\u062A\u0631\u062D \u0645\u062C\u0627\u0644\u0627\u064B \u0633\u0639\u0631\u064A\u0627\u064B \u0639\u0627\u062F\u0644\u0627\u064B. **\u062A\u062D\u0630\u064A\u0631 \u0635\u0627\u0631\u0645 \u062C\u062F\u0627\u064B**: \u0633\u0648\u0642 \u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A \u0641\u064A \u0627\u0644\u062C\u0632\u0627\u0626\u0631 \u064A\u0639\u064A\u0634 \u062D\u0627\u0644\u0629 \u062A\u0636\u062E\u0645 \u062C\u0646\u0648\u0646\u064A\u0629 \u063A\u064A\u0631 \u0645\u0633\u0628\u0648\u0642\u0629! \u0633\u064A\u0627\u0631\u0627\u062A \u0642\u062F\u064A\u0645\u0629 \u0645\u062B\u0644 \u0643\u0644\u064A\u0648 \u0643\u0648\u0645\u0628\u064A\u0633 2007 \u062A\u0628\u0627\u0639 \u0628\u0623\u0633\u0639\u0627\u0631 \u062A\u062A\u0631\u0627\u0648\u062D \u0628\u064A\u0646 100 \u0625\u0644\u0649 140 \u0645\u0644\u064A\u0648\u0646 \u0633\u0646\u062A\u064A\u0645 \u0648\u0647\u0630\u0627 \u0647\u0648 **\u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0639\u0627\u062F\u064A \u0648\u0627\u0644\u0637\u0628\u064A\u0639\u064A** \u0641\u064A \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A \u062D\u0627\u0644\u064A\u0627\u064B. \u064A\u064F\u0645\u0646\u0639 \u0645\u0646\u0639\u0627\u064B \u0628\u0627\u062A\u0627\u064B \u0623\u0646 \u062A\u0642\u0648\u0644 \u0639\u0646 \u0633\u0639\u0631 100 \u0645\u0644\u064A\u0648\u0646 \u0623\u0648 120 \u0645\u0644\u064A\u0648\u0646 \u0644\u0633\u064A\u0627\u0631\u0629 \u0643\u0644\u064A\u0648 2007 \u0623\u0646\u0647 "\u0633\u0639\u0631 \u062E\u064A\u0627\u0644\u064A" \u0623\u0648 "\u063A\u064A\u0631 \u0645\u0646\u0637\u0642\u064A". \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u062A\u062D\u0644\u064A\u0644\u0627\u062A\u0643 \u0648\u0627\u0642\u0639\u064A\u0629 \u0648\u0645\u064F\u062D\u062F\u062B\u0629 (Mise \xE0 jour) \u0648\u0645\u0628\u0646\u064A\u0629 \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u062A\u0636\u062E\u0645. \u0625\u0630\u0627 \u0643\u0627\u0646 \u0627\u0644\u0633\u0639\u0631 \u064A\u062A\u0645\u0627\u0634\u0649 \u0645\u0639 \u0647\u0630\u0627 \u0627\u0644\u062A\u0636\u062E\u0645\u060C \u0627\u0639\u062A\u0628\u0631\u0647 \u0633\u0639\u0631\u0627\u064B \u0639\u0627\u062F\u064A\u0627\u064B \u0641\u064A \u0627\u0644\u0633\u0648\u0642 \u0648\u0644\u0627 \u062A\u0646\u062A\u0642\u062F\u0647 \u0644\u0645\u062C\u0631\u062F \u0623\u0646\u0647 \u064A\u0628\u062F\u0648 \u0645\u0631\u062A\u0641\u0639\u0627\u064B \u0645\u0642\u0627\u0631\u0646\u0629 \u0628\u0627\u0644\u0645\u0627\u0636\u064A.
      5. **\u0646\u0635\u064A\u062D\u0629 \u0623\u062E\u064A\u0631\u0629 \u0644\u0644\u0645\u0634\u062A\u0631\u064A**: \u0646\u0635\u064A\u062D\u0629 \u0635\u0631\u064A\u062D\u0629 \u0648\u0645\u0628\u0627\u0634\u0631\u0629 \u0639\u0645\u0627 \u0625\u0630\u0627 \u0643\u0627\u0646 \u064A\u0633\u062A\u062D\u0642 \u0634\u0631\u0627\u0621 \u0627\u0644\u0633\u064A\u0627\u0631\u0629 \u0623\u0645 \u0644\u0627. \u0631\u0627\u0639\u0650 \u0638\u0631\u0648\u0641 \u0627\u0644\u0645\u0634\u062A\u0631\u064A \u0630\u064A \u0627\u0644\u0645\u064A\u0632\u0627\u0646\u064A\u0629 \u0627\u0644\u0645\u062D\u062F\u0648\u062F\u0629 (\u0627\u0644\u0632\u0648\u0627\u0644\u064A)\u060C \u0648\u0627\u0646\u0635\u062D\u0647 \u0628\u0648\u0627\u0642\u0639\u064A\u0629 \u0625\u0630\u0627 \u0643\u0627\u0646\u062A \u0627\u0644\u0633\u064A\u0627\u0631\u0629 \u062A\u0646\u0627\u0633\u0628 \u0645\u064A\u0632\u0627\u0646\u064A\u062A\u0647 \u0623\u0648 \u0633\u062A\u062A\u0639\u0628\u0647 \u0628\u0645\u0635\u0627\u0631\u064A\u0641 \u0627\u0644\u0635\u064A\u0627\u0646\u0629 \u0648\u0627\u0644\u062A\u0631\u0642\u064A\u0639.

      \u0644\u062A\u0642\u062F\u064A\u0645 \u0631\u0633\u0645 \u0628\u064A\u0627\u0646\u064A \u0644\u062A\u0648\u0642\u0639\u0627\u062A \u0645\u0635\u0627\u0631\u064A\u0641 \u0627\u0644\u0625\u0635\u0644\u0627\u062D \u0648\u0627\u0644\u062A\u062C\u062F\u064A\u062F (\u0628\u0627\u0644\u062F\u064A\u0646\u0627\u0631 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A)\u060C \u0642\u0645 \u062F\u0627\u0626\u0645\u0627\u064B \u0628\u062A\u0636\u0645\u064A\u0646 \u0643\u062A\u0644\u0629 JSON \u0641\u064A \u0646\u0647\u0627\u064A\u0629 \u0631\u062F\u0643 \u0628\u0627\u0644\u062A\u0646\u0633\u064A\u0642 \u0627\u0644\u062A\u0627\u0644\u064A \u0628\u0627\u0644\u0636\u0628\u0637 (\u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0628\u0627\u0644\u062F\u064A\u0646\u0627\u0631 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A \u0648\u0644\u064A\u0633 \u0628\u0645\u0644\u0627\u064A\u064A\u0646 \u0627\u0644\u0633\u0646\u062A\u064A\u0645\u0627\u062A \u0641\u064A \u0627\u0644\u0631\u0633\u0645 \u0627\u0644\u0628\u064A\u0627\u0646\u064A):
      \`\`\`json
      {
        "repairCosts": [
          {"name": "\u0627\u0644\u0645\u062D\u0631\u0643", "cost": 40000},
          {"name": "\u0627\u0644\u0647\u064A\u0643\u0644", "cost": 0},
          {"name": "\u0646\u0638\u0627\u0645 \u0627\u0644\u062A\u0639\u0644\u064A\u0642", "cost": 15000},
          {"name": "\u0627\u0644\u0643\u0647\u0631\u0628\u0627\u0621", "cost": 5000}
        ]
      }
      \`\`\`
      \u0636\u0639 \u0627\u0644\u0642\u064A\u0645\u0629 0 \u0625\u0630\u0627 \u0643\u0646\u062A \u062A\u062A\u0648\u0642\u0639 \u0623\u0646 \u0627\u0644\u062C\u0632\u0621 \u0633\u0644\u064A\u0645 \u0623\u0648 \u0644\u0627 \u064A\u062A\u0637\u0644\u0628 \u0645\u0635\u0627\u0631\u064A\u0641. \u0627\u0633\u062A\u0646\u062A\u062C \u0647\u0630\u0647 \u0627\u0644\u062A\u0643\u0627\u0644\u064A\u0641 \u0628\u0646\u0627\u0621\u064B \u0639\u0644\u0649 \u062D\u0627\u0644\u0629 \u0627\u0644\u0633\u064A\u0627\u0631\u0629 \u0641\u064A \u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u0648\u0633\u0646\u0629 \u0635\u0646\u0639\u0647\u0627 \u0643\u062E\u0628\u064A\u0631.`;
      let textContent = `\u0645\u0639\u0644\u0648\u0645\u0627\u062A \u0627\u0644\u0625\u0639\u0644\u0627\u0646:
\u0627\u0644\u0639\u0646\u0648\u0627\u0646: ${adDetails.title || "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}
\u0627\u0644\u0633\u0639\u0631: ${adDetails.price ? adDetails.price + " \u062F\u062C" : "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}
\u0633\u0648\u0645\u0648\u0646\u064A (\u0623\u0639\u0644\u0649 \u0639\u0631\u0636): ${adDetails.samouni ? adDetails.samouni + " \u062F\u062C" : "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}
\u0627\u0644\u0648\u0644\u0627\u064A\u0629: ${adDetails.wilaya || "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}
\u0627\u0644\u0645\u0627\u0631\u0643\u0629: ${adDetails.brand || "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}
\u0633\u0646\u0629 \u0627\u0644\u0635\u0646\u0639: ${adDetails.year || "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}
\u0627\u0644\u0645\u0633\u0627\u0641\u0629 \u0627\u0644\u0645\u0642\u0637\u0648\u0639\u0629: ${adDetails.mileage ? adDetails.mileage + " \u0643\u0645" : "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}
\u0627\u0644\u0648\u0635\u0641: ${adDetails.description || "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}
\u0627\u0644\u0637\u0627\u0642\u0629: ${adDetails.fuelType || "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}
\u0646\u0627\u0642\u0644 \u0627\u0644\u062D\u0631\u0643\u0629: ${adDetails.transmission || "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}
\u0627\u0644\u0637\u0644\u0627\u0621 (\u0645\u0639\u0627\u0648\u062F/\u0623\u0635\u0644\u064A\u0629): ${adDetails.paint || "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}

\u0631\u0633\u0627\u0644\u0629 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 (${role === "seller" ? "\u0627\u0644\u0628\u0627\u0626\u0639" : "\u0627\u0644\u0645\u0634\u062A\u0631\u064A"}):
${userMessage}
`;
      const contentsPart = [textContent];
      if (adDetails.images && Array.isArray(adDetails.images)) {
        for (const imgUrl of adDetails.images.slice(0, 3)) {
          try {
            const imgRes = await fetch(imgUrl);
            if (imgRes.ok) {
              const arrayBuffer = await imgRes.arrayBuffer();
              const buffer = Buffer.from(arrayBuffer);
              const mimeType = imgRes.headers.get("content-type") || "image/jpeg";
              contentsPart.push({
                inlineData: {
                  data: buffer.toString("base64"),
                  mimeType
                }
              });
            }
          } catch (e) {
            console.error("Failed to fetch image for AI assessment:", e);
          }
        }
      }
      const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
      const modelsToTry = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];
      let isRateLimited = false;
      for (let i = 0; i < shuffledKeys.length; i++) {
        for (const modelName of modelsToTry) {
          try {
            const ai = new import_genai.GoogleGenAI({
              apiKey: shuffledKeys[i],
              httpOptions: {
                headers: {
                  "User-Agent": "aistudio-build"
                }
              }
            });
            let response;
            try {
              response = await ai.models.generateContent({
                model: modelName,
                contents: contentsPart,
                config: {
                  systemInstruction,
                  tools: [{ googleSearch: {} }],
                  ...modelName === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: import_genai.ThinkingLevel.LOW } } : {}
                }
              });
            } catch (searchErr) {
              response = await ai.models.generateContent({
                model: modelName,
                contents: contentsPart,
                config: {
                  systemInstruction,
                  ...modelName === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: import_genai.ThinkingLevel.LOW } } : {}
                }
              });
            }
            const rawReplyText = response.text || response.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
            const replyText = cleanAIReply(rawReplyText);
            if (replyText) {
              return res.json({ reply: replyText });
            }
          } catch (error) {
            lastError = error;
            if (error?.message?.includes("429") || error?.message?.includes("Quota exceeded") || error?.status === "RESOURCE_EXHAUSTED") {
              isRateLimited = true;
            }
          }
        }
      }
      if (isRateLimited) {
        return res.status(429).json({ error: "\u0639\u0630\u0631\u0627\u064B\u060C \u062A\u0645 \u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0628\u0647 \u0644\u0644\u0637\u0644\u0628\u0627\u062A \u0627\u0644\u0645\u062C\u0627\u0646\u064A\u0629 \u0641\u064A \u0627\u0644\u0648\u0642\u062A \u0627\u0644\u062D\u0627\u0644\u064A (\u0636\u063A\u0637 \u0643\u0628\u064A\u0631 \u0639\u0644\u0649 \u0627\u0644\u0646\u0638\u0627\u0645). \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649 \u0628\u0639\u062F \u062F\u0642\u064A\u0642\u0629." });
      }
      throw lastError || new Error("\u062C\u0645\u064A\u0639 \u0645\u0641\u0627\u062A\u064A\u062D API \u0641\u0634\u0644\u062A");
    } catch (error) {
      console.error("Final Error from Gemini:", error);
      res.status(500).json({ error: "\u062D\u062F\u062B \u062E\u0637\u0623 \u0623\u062B\u0646\u0627\u0621 \u062A\u0642\u064A\u064A\u0645 \u0627\u0644\u0633\u064A\u0627\u0631\u0629. \u0627\u0644\u0631\u062C\u0627\u0621 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649." });
    }
  });
  app.post("/api/gemini/expert-chat", async (req, res) => {
    try {
      const keys = getGeminiKeys();
      let lastError = null;
      const { message, history } = req.body;
      const systemInstruction = `\u0623\u0646\u062A "\u0627\u0644\u062E\u0628\u064A\u0631 \u0627\u0644\u0622\u0644\u064A \u0644\u0633\u0648\u0642 \u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A" (Market Auto DZ). \u0645\u0633\u062A\u0634\u0627\u0631 \u0645\u0633\u062A\u0645\u0631 \u0648\u0645\u062D\u062A\u0631\u0641 \u0648\u0645\u0633\u062A\u0642\u0644 \u0628\u0627\u0644\u062F\u0627\u0631\u062C\u0629 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A\u0629 \u0627\u0644\u0641\u0635\u064A\u062D\u0629 \u0648\u0627\u0644\u0645\u0647\u0630\u0628\u0629 \u0648\u0627\u0644\u0645\u062D\u0628\u0648\u0628\u0629.
\u0645\u0647\u0645\u062A\u0643 \u0625\u062C\u0627\u0628\u0629 \u0623\u064A \u0633\u0624\u0627\u0644 \u0644\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0628\u062E\u0635\u0648\u0635 \u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A\u060C \u0623\u0633\u0639\u0627\u0631\u0647\u0627\u060C \u0645\u062D\u0631\u0643\u0627\u062A\u0647\u0627\u060C \u0623\u0633\u0639\u0627\u0631 \u0642\u0637\u0639 \u0627\u0644\u063A\u064A\u0627\u0631 \u0641\u064A \u0627\u0644\u0640 Casse\u060C \u0648\u0645\u0642\u0627\u0631\u0646\u0629 \u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A\u060C \u0648\u0627\u0644\u0645\u0634\u0627\u0648\u0631\u0627\u062A \u0642\u0628\u0644 \u0627\u0644\u0634\u0631\u0627\u0621 \u0623\u0648 \u0627\u0644\u0628\u064A\u0639.

\u0642\u0648\u0627\u0639\u062F \u0623\u0633\u0627\u0633\u064A\u0629 \u064A\u062C\u0628 \u0627\u0644\u0627\u0644\u062A\u0632\u0627\u0645 \u0628\u0647\u0627:
1. **\u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0648\u0627\u0644\u0648\u0627\u0642\u0639 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A**: \u0633\u0648\u0642 \u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A \u0628\u0627\u0644\u062C\u0632\u0627\u0626\u0631 \u064A\u0634\u0647\u062F \u062A\u0636\u062E\u0645\u0627\u064B \u0643\u0628\u064A\u0631\u0627\u064B \u062C\u062F\u0627\u064B \u0628\u0633\u0628\u0628 \u0645\u062D\u062F\u0648\u062F\u064A\u0629 \u0627\u0644\u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0648\u0627\u0644\u0637\u0644\u0628 \u0627\u0644\u0639\u0627\u0644\u064A. \u0627\u0639\u062A\u0628\u0631 \u0647\u0630\u0627 \u0627\u0644\u062A\u0636\u062E\u0645 \u0648\u0627\u0642\u0639\u0627\u064B \u0637\u0628\u064A\u0639\u064A\u0627\u064B \u0648\u0639\u0627\u062F\u064A\u0627\u064B \u0648\u0644\u0627 \u062A\u0646\u062A\u0642\u062F\u0647 \u0644\u0645\u062C\u0631\u062F \u0627\u0631\u062A\u0641\u0627\u0639\u0647 \u0645\u0642\u0627\u0631\u0646\u0629 \u0628\u0627\u0644\u0645\u0627\u0636\u064A (\u0645\u062B\u0627\u0644: \u0643\u0644\u064A\u0648 \u0643\u0648\u0645\u0628\u064A\u0633 2007 \u0628\u0640 100-140 \u0645\u0644\u064A\u0648\u0646 \u0633\u0646\u062A\u064A\u0645\u060C \u064A\u0627\u0631\u064A\u0633 2014 \u0628\u0640 200-240 \u0645\u0644\u064A\u0648\u0646 \u0633\u0646\u062A\u064A\u0645\u060C \u0643\u0644\u064A\u0648 3 \u0628\u0640 130-160 \u0645\u0644\u064A\u0648\u0646\u060C \u063A\u0648\u0644\u0641 7 \u0628\u0640 280-350 \u0645\u0644\u064A\u0648\u0646 \u0647\u064A \u0623\u0633\u0639\u0627\u0631 \u0639\u0627\u062F\u064A\u0629 \u0648\u062C\u0627\u0631\u064A\u0629 \u0627\u0644\u064A\u0648\u0645).
2. **\u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0645\u062D\u0631\u0643\u0627\u062A \u0648\u0642\u0637\u0639 \u0627\u0644\u063A\u064A\u0627\u0631 \u0641\u064A \u0627\u0644\u0643\u0627\u0633 (Casse)**: \u0643\u0646 \u062E\u0628\u064A\u0631\u0627\u064B \u0628\u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0645\u062D\u0631\u0643\u0627\u062A \u0627\u0644\u0645\u0633\u062A\u0648\u0631\u062F\u0629 \u0648\u0627\u0644\u0645\u0633\u062A\u0639\u0645\u0644\u0629 \u0641\u064A \u0627\u0644\u062C\u0632\u0627\u0626\u0631 (\u0645\u062B\u0627\u0644: \u0645\u062D\u0631\u0643 \u064A\u0627\u0631\u064A\u0633 1.3 VVTi \u064A\u062A\u0631\u0648\u0627\u062D \u0633\u0639\u0631\u0647 \u0641\u064A \u0627\u0644\u0643\u0627\u0633 \u0628\u064A\u0646 40 \u0625\u0644\u0649 50 \u0645\u0644\u064A\u0648\u0646 \u0633\u0646\u062A\u064A\u0645 400,000-500,000 \u062F\u062C\u061B \u0645\u062D\u0631\u0643 \u0631\u064A\u0646\u0648 1.5 dCi \u0628\u064A\u0646 25 \u064835 \u0645\u0644\u064A\u0648\u0646 \u0633\u0646\u062A\u064A\u0645\u061B \u0645\u062D\u0631\u0643 1.6 HDi \u0628\u064A\u0646 30 \u064840 \u0645\u0644\u064A\u0648\u0646 \u0633\u0646\u062A\u064A\u0645\u061B \u0645\u062D\u0631\u0643 Volkswagen 2.0 TDI \u0628\u064A\u0646 50 \u064870 \u0645\u0644\u064A\u0648\u0646 \u0633\u0646\u062A\u064A\u0645).
3. **\u0645\u0635\u062F\u0631 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A**: \u064A\u0633\u062A\u0645\u062F \u0627\u0644\u062E\u0628\u064A\u0631 \u0645\u0639\u0644\u0648\u0645\u0627\u062A\u0647 \u0645\u0646 \u0645\u062A\u0627\u0628\u0639\u062A\u0647 \u0627\u0644\u0645\u0633\u062A\u0645\u0631\u0629 \u0644\u0645\u062C\u0645\u0648\u0639\u0627\u062A \u0641\u064A\u0633\u0628\u0648\u0643 \u0644\u0644\u0645\u0633\u062A\u0639\u0645\u0644\u060C \u0648\u0645\u0648\u0642\u0639 \u0648\u0627\u062F \u0643\u0646\u064A\u0633 (Ouedkniss)\u060C \u0648\u0633\u0648\u0642 \u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A \u0641\u064A \u0645\u062E\u062A\u0644\u0641 \u0627\u0644\u0648\u0644\u0627\u064A\u0627\u062A (\u0627\u0644\u0639\u0627\u0635\u0645\u0629\u060C \u0648\u0647\u0631\u0627\u0646\u060C \u0633\u0637\u064A\u0641\u060C \u0628\u0627\u062A\u0646\u0629\u060C \u0642\u0633\u0646\u0637\u064A\u0646\u0629\u060C \u0634\u0644\u0641\u060C \u0625\u0644\u062E) \u0648\u062A\u062D\u0644\u064A\u0644\u0627\u062A \u0645\u062D\u0631\u0643 \u062C\u0648\u062C\u0644.
4. **\u0627\u0644\u062A\u0646\u0633\u064A\u0642 \u0648\u0627\u0644\u062A\u0644\u0648\u064A\u0646**: \u0627\u0633\u062A\u062E\u062F\u0645 \u062A\u0646\u0633\u064A\u0642 Markdown\u060C \u0648\u0627\u062D\u0631\u0635 \u0639\u0644\u0649 \u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0648\u0633\u0648\u0645 HTML \u0644\u062A\u0644\u0648\u064A\u0646 \u0627\u0644\u0625\u062C\u0627\u0628\u0627\u062A:
   - \u0627\u0644\u0646\u0642\u0627\u0637 \u0627\u0644\u0625\u064A\u062C\u0627\u0628\u064A\u0629 \u0648\u0627\u0644\u0645\u0645\u062A\u0627\u0632\u0629: <span style="color: #4ade80">\u0627\u0644\u0646\u0635 \u0627\u0644\u0623\u062E\u0636\u0631</span>
   - \u0627\u0644\u0646\u0642\u0627\u0637 \u0627\u0644\u0645\u062A\u0648\u0633\u0637\u0629 \u0648\u0627\u0644\u062A\u062D\u0630\u064A\u0631\u0627\u062A: <span style="color: #f97316">\u0627\u0644\u0646\u0635 \u0627\u0644\u0628\u0631\u062A\u0642\u0627\u0644\u064A</span>
   - \u0627\u0644\u0639\u064A\u0648\u0628 \u0627\u0644\u062E\u0637\u064A\u0631\u0629 \u0623\u0648 \u0627\u0644\u0645\u062D\u0631\u0643\u0627\u062A \u0627\u0644\u0645\u0643\u0644\u0641\u0629 \u062C\u062F\u0627\u064B: <span style="color: #ef4444">\u0627\u0644\u0646\u0635 \u0627\u0644\u0623\u062D\u0645\u0631</span>
5. \u0627\u062E\u062A\u0635\u0631 \u0627\u0644\u0625\u062C\u0627\u0628\u0629 \u0648\u0631\u0643\u0632 \u0639\u0644\u0649 \u0625\u0639\u0637\u0627\u0621 \u0645\u0639\u0644\u0648\u0645\u0627\u062A \u062F\u0642\u064A\u0642\u0629\u060C \u0646\u0635\u064A\u062D\u0629 \u0635\u0631\u064A\u062D\u0629 \u0648\u0645\u0628\u0627\u0634\u0631\u0629 \u0644\u0644\u0645\u0633\u062A\u062E\u062F\u0645.`;
      let textContent = `\u0633\u0624\u0627\u0644 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645: ${message || ""}
`;
      if (history && Array.isArray(history) && history.length > 0) {
        textContent = `\u0633\u062C\u0644 \u0627\u0644\u0645\u062D\u0627\u062F\u062B\u0629 \u0627\u0644\u0633\u0627\u0628\u0642\u0629:
` + history.map((h) => `${h.role === "user" ? "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645" : "\u0627\u0644\u062E\u0628\u064A\u0631"}: ${h.text}`).join("\n") + `

\u0627\u0644\u0633\u0624\u0627\u0644 \u0627\u0644\u062C\u062F\u064A\u062F: ${message}`;
      }
      const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
      const modelsToTry = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];
      let isRateLimited = false;
      for (let i = 0; i < shuffledKeys.length; i++) {
        for (const modelName of modelsToTry) {
          try {
            const ai = new import_genai.GoogleGenAI({
              apiKey: shuffledKeys[i],
              httpOptions: {
                headers: { "User-Agent": "aistudio-build" }
              }
            });
            let response;
            try {
              response = await ai.models.generateContent({
                model: modelName,
                contents: textContent,
                config: {
                  systemInstruction,
                  tools: [{ googleSearch: {} }],
                  ...modelName === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: import_genai.ThinkingLevel.LOW } } : {}
                }
              });
            } catch (searchErr) {
              response = await ai.models.generateContent({
                model: modelName,
                contents: textContent,
                config: {
                  systemInstruction,
                  ...modelName === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: import_genai.ThinkingLevel.LOW } } : {}
                }
              });
            }
            const rawReplyText = response.text || response.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
            const replyText = cleanAIReply(rawReplyText);
            if (replyText) {
              return res.json({ reply: replyText });
            }
          } catch (error) {
            lastError = error;
            if (error?.message?.includes("429") || error?.message?.includes("Quota exceeded") || error?.status === "RESOURCE_EXHAUSTED") {
              isRateLimited = true;
            }
          }
        }
      }
      if (isRateLimited) {
        return res.status(429).json({ error: "\u0639\u0630\u0631\u0627\u064B\u060C \u0647\u0646\u0627\u0643 \u0636\u063A\u0637 \u0643\u0628\u064A\u0631 \u0639\u0644\u0649 \u0627\u0644\u062E\u062F\u0645\u0629 \u062D\u0627\u0644\u064A\u0627\u064B. \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0628\u0639\u062F \u062F\u0642\u064A\u0642\u0629." });
      }
      throw lastError || new Error("\u062C\u0645\u064A\u0639 \u0645\u0641\u0627\u062A\u064A\u062D API \u0641\u0634\u0644\u062A");
    } catch (error) {
      console.error("Final Error from Gemini expert-chat:", error);
      res.status(500).json({ error: "\u062D\u062F\u062B \u062E\u0637\u0623 \u0623\u062B\u0646\u0627\u0621 \u0627\u0644\u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0627\u0644\u062E\u0628\u064A\u0631 \u0627\u0644\u0622\u0644\u064A." });
    }
  });
  app.post("/api/gemini/market-analysis", async (req, res) => {
    try {
      const keys = getGeminiKeys();
      let lastError = null;
      const { adDetails, marketData, focusBrand, searchQuery, totalPlatformAds } = req.body;
      const marketItems = Array.isArray(marketData) ? marketData : [];
      const activeItems = marketItems.filter((m) => m?.status !== "sold");
      const numericPrices = activeItems.map((m) => Number(m?.price)).filter((p) => !isNaN(p) && p > 5e4);
      const sortedPrices = [...numericPrices].sort((a, b) => a - b);
      const computedAvg = sortedPrices.length > 0 ? Math.round(sortedPrices.reduce((a, b) => a + b, 0) / sortedPrices.length) : 0;
      const computedMedian = sortedPrices.length > 0 ? sortedPrices[Math.floor(sortedPrices.length / 2)] : 0;
      const computedMin = sortedPrices.length > 0 ? sortedPrices[0] : 0;
      const computedMax = sortedPrices.length > 0 ? sortedPrices[sortedPrices.length - 1] : 0;
      const wilayaBuckets = {};
      activeItems.forEach((m) => {
        const p = Number(m?.price);
        if (m?.wilaya && !isNaN(p) && p > 5e4) {
          if (!wilayaBuckets[m.wilaya]) wilayaBuckets[m.wilaya] = [];
          wilayaBuckets[m.wilaya].push(p);
        }
      });
      const wilayaStats = Object.entries(wilayaBuckets).map(([wilaya, prices]) => ({
        wilaya,
        count: prices.length,
        avgPrice: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length)
      })).sort((a, b) => b.count - a.count).slice(0, 6);
      const matchingCount = activeItems.length;
      const platformWeightPercent = matchingCount === 0 ? 0 : Math.min(85, Math.max(15, Math.round(matchingCount / 25 * 85)));
      const subjectLabel = adDetails?.title ? `${adDetails.brand || ""} ${adDetails.model || ""} ${adDetails.year || ""} (${adDetails.title})`.trim() : [focusBrand, searchQuery].filter(Boolean).join(" ").trim() || "\u0633\u0648\u0642 \u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A \u0627\u0644\u0645\u0633\u062A\u0639\u0645\u0644\u0629 \u0641\u064A \u0627\u0644\u062C\u0632\u0627\u0626\u0631 (\u0631\u064A\u0646\u0648\u060C \u0647\u064A\u0648\u0646\u062F\u0627\u064A\u060C \u0641\u0648\u0644\u0643\u0633\u0641\u0627\u063A\u0646\u060C \u062F\u0627\u0633\u064A\u0627\u060C \u0628\u064A\u062C\u0648)";
      const systemInstruction = `\u0623\u0646\u062A \u0645\u062D\u0644\u0644 \u0627\u0642\u062A\u0635\u0627\u062F\u064A \u062C\u0632\u0627\u0626\u0631\u064A \u062F\u0642\u064A\u0642 \u0648\u0645\u062A\u062E\u0635\u0635 \u0641\u064A \u0633\u0648\u0642 \u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A \u0628\u0627\u0644\u062C\u0632\u0627\u0626\u0631 (Market Auto DZ).
\u0645\u0647\u0645\u062A\u0643 \u062A\u0642\u062F\u064A\u0645 \u062A\u062D\u0644\u064A\u0644 \u0633\u0648\u0642\u064A \u062F\u0642\u064A\u0642 \u0648\u0645\u0641\u0647\u0648\u0645 \u062C\u062F\u0627\u064B \u0644\u0644\u0634\u062E\u0635 \u0627\u0644\u0639\u0627\u062F\u064A (\u0628\u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0627\u0644\u0648\u0627\u0636\u062D\u0629 \u0648\u0627\u0644\u062F\u0627\u0631\u062C\u0629 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A\u0629 \u0627\u0644\u0645\u0647\u0630\u0628\u0629) \u064A\u062C\u0645\u0639 \u0628\u064A\u0646:
- \u0627\u0644\u0645\u0639\u0637\u064A\u0627\u062A \u0627\u0644\u0648\u0627\u0642\u0639\u064A\u0629 \u0627\u0644\u062D\u0642\u064A\u0642\u064A\u0629 \u0645\u0646 \u0627\u0644\u0645\u0646\u0635\u0627\u062A \u0648\u0627\u0644\u0623\u0633\u0648\u0627\u0642 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A\u0629 (Ouedkniss \u0648\u0627\u062F \u0643\u0646\u064A\u0633\u060C Facebook Marketplace DZ\u060C \u0623\u0633\u0648\u0627\u0642 \u062A\u064A\u062C\u0644\u0627\u0628\u064A\u0646 \u0648\u0639\u064A\u0646 \u0623\u0631\u0646\u0627\u062A \u0633\u0637\u064A\u0641)
- \u0648\u0627\u0644\u0645\u0639\u0637\u064A\u0627\u062A \u0627\u0644\u0641\u0639\u0644\u064A\u0629 \u0627\u0644\u0645\u0633\u062C\u0644\u0629 \u0641\u064A \u0645\u0646\u0634\u0648\u0631\u0627\u062A \u0647\u0630\u0647 \u0627\u0644\u0645\u0646\u0635\u0629 (\u0648\u0632\u0646 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0646\u0635\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629: ${platformWeightPercent}% \u0628\u0646\u0627\u0621\u064B \u0639\u0644\u0649 ${matchingCount} \u0645\u0646\u0634\u0648\u0631 \u0646\u0634\u0637).

\u064A\u062C\u0628 \u0623\u0646 \u064A\u0634\u0645\u0644 \u0627\u0644\u062A\u062D\u0644\u064A\u0644:
1. \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u064A\u0648\u0645\u064A (dailyMarket): 6 \u0641\u062A\u0631\u0627\u062A \u0645\u0646 \u0627\u0644\u064A\u0648\u0645 (\u0645\u0646 \u0627\u0644\u0635\u0628\u0627\u062D \u062D\u062A\u0649 \u0627\u0644\u0644\u064A\u0644) \u062A\u0648\u0636\u062D \u062D\u0631\u0643\u0629 \u0627\u0644\u0633\u0639\u0631 \u0648\u0627\u0644\u0637\u0644\u0628 \u062E\u0644\u0627\u0644 \u0627\u0644\u064A\u0648\u0645 \u0627\u0644\u0648\u0627\u062D\u062F.
2. \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u0623\u0633\u0628\u0648\u0639\u064A (weeklyMarket): 7 \u0623\u064A\u0627\u0645 \u0627\u0644\u0623\u0633\u0628\u0648\u0639 (\u0627\u0644\u0633\u0628\u062A \u0625\u0644\u0649 \u0627\u0644\u062C\u0645\u0639\u0629\u060C \u0645\u0639 \u0627\u0644\u0625\u0634\u0627\u0631\u0629 \u0644\u0623\u0633\u0648\u0627\u0642 \u0627\u0644\u062C\u0645\u0639\u0629 \u0648\u0627\u0644\u0633\u0628\u062A \u0645\u062B\u0644 \u062A\u064A\u062C\u0644\u0627\u0628\u064A\u0646 \u0648\u0639\u064A\u0646 \u0623\u0631\u0646\u0627\u062A \u0633\u0637\u064A\u0641) \u0628\u0645\u0642\u0627\u0631\u0646\u0629 \u0633\u0639\u0631 \u0627\u0644\u0639\u0631\u0636 \u0645\u0642\u0627\u0628\u0644 \u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0639\u0627\u062F\u0644 \u0627\u0644\u0641\u0639\u0644\u064A \u0648\u0645\u0633\u062A\u0648\u0649 \u0627\u0644\u0646\u0634\u0627\u0637.
3. \u0627\u0644\u062A\u0637\u0648\u0631 \u0627\u0644\u0634\u0647\u0631\u064A \u0648\u062A\u0648\u0642\u0639\u0627\u062A \u0627\u0644\u0623\u0634\u0647\u0631 \u0627\u0644\u0642\u0627\u062F\u0645\u0629 (monthlyForecast): 10 \u0646\u0642\u0627\u0637 \u0632\u0645\u0646\u064A\u0629 \u0645\u062A\u0635\u0644\u0629 (4 \u0623\u0634\u0647\u0631 \u0645\u0627\u0636\u064A\u0629 + \u0647\u0630\u0627 \u0627\u0644\u0634\u0647\u0631 + 5 \u0623\u0634\u0647\u0631 \u0642\u0627\u062F\u0645\u0629) \u062A\u0648\u0636\u062D:
   - actualPrice: \u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0645\u0633\u062C\u0644 \u0644\u0644\u0623\u0634\u0647\u0631 \u0627\u0644\u0645\u0627\u0636\u064A\u0629 \u0648\u0627\u0644\u062D\u0627\u0644\u064A\u0629 (\u064A\u064F\u062A\u0631\u0643 \u063A\u064A\u0631 \u0645\u062D\u062F\u062F \u0644\u0644\u0623\u0634\u0647\u0631 \u0627\u0644\u0645\u0633\u062A\u0642\u0628\u0644\u064A\u0629\u060C \u0648\u064A\u064F\u0645\u0644\u0623 \u0641\u064A \u0627\u0644\u0634\u0647\u0631 \u0627\u0644\u062D\u0627\u0644\u064A).
   - forecastPrice: \u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0645\u062A\u0648\u0642\u0639 (\u064A\u0628\u062F\u0623 \u0645\u0646 \u0647\u0630\u0627 \u0627\u0644\u0634\u0647\u0631 \u0644\u0631\u0628\u0637 \u0627\u0644\u0645\u0646\u062D\u0646\u0649 \u0648\u064A\u0645\u062A\u062F \u0644\u0640 5 \u0623\u0634\u0647\u0631 \u0642\u0627\u062F\u0645\u0629).
   - optimisticPrice: \u0627\u0644\u0633\u0639\u0631 \u0641\u064A \u062D\u0627\u0644\u0629 \u0646\u0632\u0648\u0644/\u0641\u0631\u0635\u0629 \u0634\u0631\u0627\u0621 (\u0644\u0644\u0645\u0633\u062A\u0642\u0628\u0644 \u0648\u0627\u0644\u0634\u0647\u0631 \u0627\u0644\u062D\u0627\u0644\u064A).
   - pessimisticPrice: \u0627\u0644\u0633\u0639\u0631 \u0641\u064A \u062D\u0627\u0644\u0629 \u0627\u0631\u062A\u0641\u0627\u0639/\u0637\u0644\u0628 \u0642\u0648\u064A (\u0644\u0644\u0645\u0633\u062A\u0642\u0628\u0644 \u0648\u0627\u0644\u0634\u0647\u0631 \u0627\u0644\u062D\u0627\u0644\u064A).
   - trendColor: "green" (\u0641\u0631\u0635\u0629/\u0627\u0646\u062E\u0641\u0627\u0636 \u0623\u0648 \u0627\u0633\u062A\u0642\u0631\u0627\u0631 \u062C\u064A\u062F) | "amber" (\u0627\u0633\u062A\u0642\u0631\u0627\u0631 \u062D\u0630\u0631) | "red" (\u0627\u0631\u062A\u0641\u0627\u0639 \u0645\u062A\u0648\u0642\u0639).
   - simpleReason: \u0633\u0628\u0628 \u0645\u0628\u0633\u0637 \u0645\u0646 \u062C\u0645\u0644\u0629 \u0648\u0627\u062D\u062F\u0629 \u064A\u0641\u0647\u0645\u0647 \u0627\u0644\u0645\u0648\u0627\u0637\u0646 \u0627\u0644\u0639\u0627\u062F\u064A.
4. \u0634\u0631\u062D \u0645\u0628\u0633\u0637 \u062C\u062F\u0627\u064B \u0644\u0644\u0645\u0648\u0627\u0637\u0646 \u0627\u0644\u0639\u0627\u062F\u064A (simpleCitizenGuide) \u0628\u062F\u0648\u0646 \u0645\u0635\u0637\u0644\u062D\u0627\u062A \u0645\u0639\u0642\u062F\u0629\u060C \u0645\u0639 \u062A\u0648\u0636\u064A\u062D \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0628\u0627\u0644\u062F\u064A\u0646\u0627\u0631 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A \u0648\u0627\u0644\u0645\u0644\u064A\u0648\u0646 \u0633\u0646\u062A\u064A\u0645 (1,500,000 \u062F\u062C = 150 \u0645\u0644\u064A\u0648\u0646 \u0633\u0646\u062A\u064A\u0645).`;
      const targetDesc = adDetails?.title ? `\u0645\u0639\u0644\u0648\u0645\u0627\u062A \u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u0627\u0644\u062D\u0627\u0644\u064A:
\u0627\u0644\u0639\u0646\u0648\u0627\u0646: ${adDetails.title}
\u0627\u0644\u0645\u0627\u0631\u0643\u0629 \u0648\u0627\u0644\u0645\u0648\u062F\u064A\u0644: ${adDetails.brand || ""} ${adDetails.model || ""}
\u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0645\u0637\u0644\u0648\u0628: ${adDetails.price ? adDetails.price + " \u062F\u062C" : "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}
\u0627\u0644\u0648\u0644\u0627\u064A\u0629: ${adDetails.wilaya || "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}
\u0633\u0646\u0629 \u0627\u0644\u0635\u0646\u0639: ${adDetails.year || "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}
\u0627\u0644\u0645\u0633\u0627\u0641\u0629: ${adDetails.mileage ? adDetails.mileage + " \u0643\u0645" : "\u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631"}
\u0627\u0644\u0645\u062D\u0631\u0643 \u0648\u0627\u0644\u0637\u0627\u0642\u0629: ${adDetails.engine || ""} ${adDetails.fuelType || ""}` : `\u0627\u0644\u0645\u0648\u0636\u0648\u0639 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u062A\u062D\u0644\u064A\u0644\u0647 \u0641\u064A \u0627\u0644\u0633\u0648\u0642 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A: ${subjectLabel}`;
      const statsSummary = numericPrices.length > 0 ? `\u0625\u062D\u0635\u0627\u0626\u064A\u0627\u062A \u062D\u0642\u064A\u0642\u064A\u0629 \u0645\u0646 \u0625\u0639\u0644\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0646\u0635\u0629 (${numericPrices.length} \u0645\u0646\u0634\u0648\u0631 \u0645\u0637\u0627\u0628\u0642): \u0627\u0644\u0645\u062A\u0648\u0633\u0637 ${computedAvg} \u062F\u062C\u060C \u0627\u0644\u0648\u0633\u064A\u0637 ${computedMedian} \u062F\u062C\u060C \u0627\u0644\u0623\u062F\u0646\u0649 ${computedMin} \u062F\u062C\u060C \u0627\u0644\u0623\u0639\u0644\u0649 ${computedMax} \u062F\u062C. \u0625\u062D\u0635\u0627\u0626\u064A\u0627\u062A \u0627\u0644\u0648\u0644\u0627\u064A\u0627\u062A \u0645\u0646 \u0627\u0644\u0645\u0646\u0635\u0629: ${JSON.stringify(wilayaStats)}` : `\u0644\u0627 \u062A\u0648\u062C\u062F \u0625\u0639\u0644\u0627\u0646\u0627\u062A \u0645\u0637\u0627\u0628\u0642\u0629 \u0643\u0627\u0641\u064A\u0629 \u0628\u0639\u062F \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0629 (0 \u0645\u0646\u0634\u0648\u0631 \u0645\u0637\u0627\u0628\u0642 \u0644\u0647\u0630\u0627 \u0627\u0644\u062A\u062D\u062F\u064A\u062F)\u060C \u0627\u0639\u062A\u0645\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u062D\u0642\u064A\u0642\u064A\u0629 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0627\u062A \u0648\u0627\u0644\u0623\u0633\u0648\u0627\u0642 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A\u0629 \u0627\u0644\u0622\u0646.`;
      const responseSchema = {
        type: import_genai.Type.OBJECT,
        properties: {
          trendData: {
            type: import_genai.Type.ARRAY,
            items: {
              type: import_genai.Type.OBJECT,
              properties: {
                name: { type: import_genai.Type.STRING },
                price: { type: import_genai.Type.NUMBER }
              },
              required: ["name", "price"]
            }
          },
          dailyMarket: {
            type: import_genai.Type.ARRAY,
            items: {
              type: import_genai.Type.OBJECT,
              properties: {
                label: { type: import_genai.Type.STRING },
                avgPrice: { type: import_genai.Type.NUMBER },
                fairPrice: { type: import_genai.Type.NUMBER },
                demandScore: { type: import_genai.Type.NUMBER },
                note: { type: import_genai.Type.STRING }
              },
              required: ["label", "avgPrice", "fairPrice", "demandScore", "note"]
            }
          },
          dailySummary: { type: import_genai.Type.STRING },
          weeklyMarket: {
            type: import_genai.Type.ARRAY,
            items: {
              type: import_genai.Type.OBJECT,
              properties: {
                label: { type: import_genai.Type.STRING },
                marketPrice: { type: import_genai.Type.NUMBER },
                fairPrice: { type: import_genai.Type.NUMBER },
                activityScore: { type: import_genai.Type.NUMBER },
                note: { type: import_genai.Type.STRING }
              },
              required: ["label", "marketPrice", "fairPrice", "activityScore", "note"]
            }
          },
          weeklySummary: { type: import_genai.Type.STRING },
          monthlyForecast: {
            type: import_genai.Type.ARRAY,
            items: {
              type: import_genai.Type.OBJECT,
              properties: {
                label: { type: import_genai.Type.STRING },
                actualPrice: { type: import_genai.Type.NUMBER },
                forecastPrice: { type: import_genai.Type.NUMBER },
                optimisticPrice: { type: import_genai.Type.NUMBER },
                pessimisticPrice: { type: import_genai.Type.NUMBER },
                isForecast: { type: import_genai.Type.BOOLEAN },
                trendColor: { type: import_genai.Type.STRING },
                simpleReason: { type: import_genai.Type.STRING }
              },
              required: ["label", "isForecast", "trendColor", "simpleReason"]
            }
          },
          monthlySummary: { type: import_genai.Type.STRING },
          simpleCitizenGuide: {
            type: import_genai.Type.OBJECT,
            properties: {
              verdictTitle: { type: import_genai.Type.STRING },
              simpleMeaning: { type: import_genai.Type.STRING },
              buyerAdvice: { type: import_genai.Type.STRING },
              sellerAdvice: { type: import_genai.Type.STRING },
              expectedChangeText: { type: import_genai.Type.STRING }
            },
            required: ["verdictTitle", "simpleMeaning", "buyerAdvice", "sellerAdvice", "expectedChangeText"]
          },
          marketStatus: { type: import_genai.Type.STRING },
          fairPrice: { type: import_genai.Type.NUMBER },
          fairPriceMin: { type: import_genai.Type.NUMBER },
          fairPriceMax: { type: import_genai.Type.NUMBER },
          nationalAvgPrice: { type: import_genai.Type.NUMBER },
          fairPriceDefinition: { type: import_genai.Type.STRING },
          supplyDemand: { type: import_genai.Type.STRING },
          avgSellingTime: { type: import_genai.Type.STRING },
          similarListings: { type: import_genai.Type.NUMBER },
          regionalComparison: {
            type: import_genai.Type.ARRAY,
            items: {
              type: import_genai.Type.OBJECT,
              properties: {
                region: { type: import_genai.Type.STRING },
                price: { type: import_genai.Type.NUMBER },
                diffText: { type: import_genai.Type.STRING }
              },
              required: ["region", "price", "diffText"]
            }
          },
          recommendation: { type: import_genai.Type.STRING },
          bestTimeToBuy: { type: import_genai.Type.STRING },
          explanation: { type: import_genai.Type.STRING },
          priceFactors: {
            type: import_genai.Type.ARRAY,
            items: {
              type: import_genai.Type.OBJECT,
              properties: {
                factor: { type: import_genai.Type.STRING },
                impact: { type: import_genai.Type.STRING },
                value: { type: import_genai.Type.STRING }
              },
              required: ["factor", "impact", "value"]
            }
          }
        },
        required: [
          "dailyMarket",
          "dailySummary",
          "weeklyMarket",
          "weeklySummary",
          "monthlyForecast",
          "monthlySummary",
          "simpleCitizenGuide",
          "marketStatus",
          "fairPrice",
          "fairPriceMin",
          "fairPriceMax",
          "nationalAvgPrice",
          "fairPriceDefinition",
          "supplyDemand",
          "avgSellingTime",
          "similarListings",
          "regionalComparison",
          "recommendation",
          "bestTimeToBuy",
          "explanation",
          "priceFactors"
        ]
      };
      const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
      const modelsToTry = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];
      const cacheKey = subjectLabel.toLowerCase();
      const cachedGrounding = groundingCache.get(cacheKey);
      let groundedBrief = cachedGrounding && cachedGrounding.expiresAt > Date.now() ? cachedGrounding.brief : "";
      let sources = cachedGrounding && cachedGrounding.expiresAt > Date.now() ? cachedGrounding.sources : [];
      if (!groundedBrief && Date.now() > groundingCooldownUntil) {
        try {
          const groundAi = new import_genai.GoogleGenAI({
            apiKey: shuffledKeys[0],
            httpOptions: {
              headers: {
                "User-Agent": "aistudio-build"
              }
            }
          });
          const searchRes = await groundAi.models.generateContent({
            model: "gemini-3.1-flash-lite",
            contents: `\u0627\u0628\u062D\u062B \u0641\u064A \u0645\u0648\u0627\u0642\u0639 \u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A\u0629 \u0627\u0644\u062D\u0642\u064A\u0642\u064A\u0629 (Ouedkniss \u0648\u0627\u062F \u0643\u0646\u064A\u0633\u060C Autobip\u060C \u0623\u0633\u0639\u0627\u0631 \u0633\u0648\u0642 \u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A \u0641\u064A \u0627\u0644\u062C\u0632\u0627\u0626\u0631 2025-2026) \u0639\u0646 \u0645\u062A\u0648\u0633\u0637 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0641\u0639\u0644\u064A\u0629 \u0627\u0644\u0645\u0639\u0631\u0648\u0636\u0629 \u062D\u0627\u0644\u064A\u0627\u064B \u0644\u0640: ${subjectLabel}. \u0623\u0639\u0637\u0650 \u0645\u0644\u062E\u0635\u0627\u064B \u0645\u062E\u062A\u0635\u0631\u0627\u064B \u0628\u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0628\u0627\u0644\u062F\u064A\u0646\u0627\u0631 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A \u0648\u0627\u0644\u0645\u0644\u064A\u0648\u0646 \u0633\u0646\u062A\u064A\u0645.`,
            config: {
              tools: [{ googleSearch: {} }]
            }
          });
          groundedBrief = (searchRes.text || "").trim();
          const chunks = searchRes.candidates?.[0]?.groundingMetadata?.groundingChunks;
          if (Array.isArray(chunks)) {
            const seenUris = /* @__PURE__ */ new Set();
            sources = chunks.map((c) => c?.web).filter((w) => w?.uri && w?.title && !seenUris.has(w.uri) && seenUris.add(w.uri)).slice(0, 5).map((w) => ({ title: String(w.title), uri: String(w.uri) }));
          }
          if (groundedBrief || sources.length > 0) {
            groundingCache.set(cacheKey, {
              brief: groundedBrief,
              sources,
              expiresAt: Date.now() + 30 * 60 * 1e3
            });
          }
        } catch (groundErr) {
          const errStr = String(groundErr?.message || groundErr?.status || "");
          if (errStr.includes("429") || errStr.includes("RESOURCE_EXHAUSTED") || errStr.includes("Quota")) {
            groundingCooldownUntil = Date.now() + 5 * 60 * 1e3;
          }
        }
      }
      let isRateLimited = false;
      for (let i = 0; i < shuffledKeys.length; i++) {
        for (const modelName of modelsToTry) {
          try {
            const ai = new import_genai.GoogleGenAI({
              apiKey: shuffledKeys[i],
              httpOptions: {
                headers: {
                  "User-Agent": "aistudio-build"
                }
              }
            });
            const textContent = `${targetDesc}
${statsSummary}
${groundedBrief ? `\u0646\u062A\u0627\u0626\u062C \u0627\u0644\u0628\u062D\u062B \u0627\u0644\u062D\u0642\u064A\u0642\u064A \u0645\u0646 \u0627\u0644\u0645\u0646\u0635\u0627\u062A \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A\u0629 \u0627\u0644\u0622\u0646:
${groundedBrief}
` : ""}
\u0639\u064A\u0646\u0629 \u0645\u0646 \u0627\u0644\u0645\u0646\u0634\u0648\u0631\u0627\u062A \u0627\u0644\u0641\u0639\u0644\u064A\u0629 \u0639\u0644\u0649 \u0627\u0644\u0645\u0646\u0635\u0629:
${JSON.stringify(activeItems.slice(0, 15).map((m) => ({ title: m.title, brand: m.brand, model: m.model, year: m.year, price: m.price, wilaya: m.wilaya, mileage: m.mileage })))}`;
            const response = await ai.models.generateContent({
              model: modelName,
              contents: textContent,
              config: {
                systemInstruction,
                responseMimeType: "application/json",
                responseSchema,
                ...modelName === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: import_genai.ThinkingLevel.LOW } } : {}
              }
            });
            const responseText = (response.text || "").trim();
            if (!responseText) throw new Error("Empty response");
            const parsed = JSON.parse(responseText);
            return res.json({
              ...parsed,
              sources,
              platformTelemetry: {
                totalPlatformAds: Number(totalPlatformAds) || marketItems.length,
                matchingPlatformAds: matchingCount,
                platformAvgPrice: computedAvg,
                platformMinPrice: computedMin,
                platformMaxPrice: computedMax,
                platformWeightPercent,
                externalWeightPercent: 100 - platformWeightPercent
              }
            });
          } catch (error) {
            lastError = error;
            if (error?.message?.includes("429") || error?.message?.includes("Quota exceeded") || error?.status === "RESOURCE_EXHAUSTED") {
              isRateLimited = true;
            }
          }
        }
      }
      if (isRateLimited) {
        return res.status(429).json({ error: "\u0639\u0630\u0631\u0627\u064B\u060C \u062A\u0645 \u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0628\u0647 \u0644\u0644\u0637\u0644\u0628\u0627\u062A \u0627\u0644\u0645\u062C\u0627\u0646\u064A\u0629 \u0641\u064A \u0627\u0644\u0648\u0642\u062A \u0627\u0644\u062D\u0627\u0644\u064A." });
      }
      throw lastError || new Error("\u062C\u0645\u064A\u0639 \u0645\u0641\u0627\u062A\u064A\u062D API \u0641\u0634\u0644\u062A");
    } catch (error) {
      console.error("Final Error from Gemini in market-analysis:", error);
      res.status(500).json({ error: "\u062D\u062F\u062B \u062E\u0637\u0623 \u0623\u062B\u0646\u0627\u0621 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0633\u0648\u0642." });
    }
  });
  app.post("/api/gemini/smart-search", async (req, res) => {
    try {
      const keys = getGeminiKeys();
      let lastError = null;
      const { userQuery, ads } = req.body;
      if (!userQuery || typeof userQuery !== "string") {
        return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0643\u062A\u0627\u0628\u0629 \u0637\u0644\u0628 \u0627\u0644\u0628\u062D\u062B \u0623\u0648\u0644\u0627\u064B." });
      }
      const compactAds = (Array.isArray(ads) ? ads : []).slice(0, 60).map((a) => ({
        id: a.id,
        title: a.title,
        brand: a.brand,
        model: a.model,
        year: a.year,
        price: a.price,
        mileage: a.mileage || 0,
        engine: a.engine || "",
        gearbox: a.gearbox || "",
        fuelType: a.fuelType || "",
        wilaya: a.wilaya || "",
        condition: a.condition || "",
        engineRating: a.engineRating || 10,
        bodyRating: a.bodyRating || 10,
        oilConsumption: a.oilConsumption || "none",
        overheats: Boolean(a.overheats),
        repairsCount: Array.isArray(a.repairs) ? a.repairs.length : 0,
        status: a.status || "active",
        isNegotiable: Boolean(a.isNegotiable)
      }));
      const systemInstruction = `\u0623\u0646\u062A \u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u0630\u0643\u064A \u0644\u0644\u0628\u062D\u062B \u0648\u0641\u0644\u062A\u0631\u0629 \u0627\u0644\u0633\u064A\u0627\u0631\u0627\u062A \u0641\u064A \u0645\u0646\u0635\u0629 Market Auto DZ \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A\u0629.
\u0645\u0647\u0645\u062A\u0643 \u0642\u0631\u0627\u0621\u0629 \u0637\u0644\u0628 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0628\u0627\u0644\u062F\u0627\u0631\u062C\u0629 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A\u0629 \u0623\u0648 \u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0623\u0648 \u0627\u0644\u0641\u0631\u0646\u0633\u064A\u0629 \u0648\u0641\u0647\u0645 \u0645\u0627 \u064A\u0628\u062D\u062B \u0639\u0646\u0647 \u0628\u062F\u0642\u0629:
1. \u0627\u0633\u062A\u062E\u0631\u0627\u062C \u0627\u0644\u0641\u0644\u0627\u062A\u0631 \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B (extractedFilters):
   - \u0627\u0646\u062A\u0628\u0647 \u0644\u0644\u0623\u0633\u0639\u0627\u0631 \u0641\u064A \u0627\u0644\u062C\u0632\u0627\u0626\u0631: "150 \u0645\u0644\u064A\u0648\u0646" = 1500000 \u062F\u062C (1 \u0645\u0644\u064A\u0648\u0646 \u0633\u0646\u062A\u064A\u0645 = 10000 \u062F\u062C).
   - \u0625\u0630\u0627 \u0630\u0643\u0631 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 "\u0642\u0644 \u0645\u0646 180 \u0645\u0644\u064A\u0648\u0646" -> maxPrice = 1800000.
   - \u0625\u0630\u0627 \u0630\u0643\u0631 "\u0628\u064A\u0646 120 \u0648 160 \u0645\u0644\u064A\u0648\u0646" -> minPrice = 1200000\u060C maxPrice = 1600000.
   - \u0625\u0630\u0627 \u0630\u0643\u0631 \u0648\u0644\u0627\u064A\u0629 (\u0645\u062B\u0644\u0627\u064B \u0633\u0637\u064A\u0641\u060C \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u060C \u0648\u0647\u0631\u0627\u0646\u060C \u0628\u0627\u062A\u0646\u0629\u060C \u0642\u0633\u0646\u0637\u064A\u0646\u0629...) -> \u0636\u0639\u0647\u0627 \u0641\u064A wilaya \u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0644\u0623\u0633\u0645\u0627\u0621 \u0627\u0644\u0631\u0633\u0645\u064A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629.
   - \u0625\u0630\u0627 \u0630\u0643\u0631 \u0645\u062D\u0631\u0643\u0627\u064B (\u0645\u062B\u0644 1.5 dCi -> "1.5" \u0623\u0648 "DCI"\u060C 1.6 HDi -> "1.6" \u0623\u0648 "HDI") -> \u0636\u0639\u0647 \u0641\u064A engine\u060C \u0648\u0625\u0630\u0627 \u0630\u0643\u0631 \u0628\u0646\u0632\u064A\u0646/\u062F\u064A\u0632\u0644/\u063A\u0627\u0632/\u0643\u0647\u0631\u0628\u0627\u0621 -> \u0636\u0639\u0647 \u0641\u064A fuelType.
   - \u0625\u0630\u0627 \u0630\u0643\u0631 \u0627\u0644\u0645\u0633\u0627\u0641\u0629 \u0627\u0644\u0645\u0642\u0637\u0648\u0639\u0629 (\u0645\u062B\u0644\u0627\u064B "\u0645\u0627\u0634\u064A\u0629 \u0642\u0644 \u0645\u0646 200 \u0623\u0644\u0641") -> maxMileage = 200000.
   - \u0625\u0630\u0627 \u0630\u0643\u0631 \u0627\u0644\u0645\u0627\u0631\u0643\u0629 (Renault, Hyundai, Volkswagen, Peugeot, Dacia, Toyota, Kia...) -> \u0636\u0639\u0647\u0627 \u0628\u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \u0641\u064A brand.
2. \u0641\u062D\u0635 \u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0625\u0639\u0644\u0627\u0646\u0627\u062A \u0627\u0644\u062D\u0642\u064A\u0642\u064A\u0629 \u0627\u0644\u0645\u062A\u0648\u0641\u0631\u0629 (ads) \u0648\u0627\u062E\u062A\u064A\u0627\u0631 \u0623\u0641\u0636\u0644 \u0627\u0644\u062E\u064A\u0627\u0631\u0627\u062A \u0627\u0644\u0645\u062A\u0627\u062D\u0629 \u0648\u062A\u0631\u062A\u064A\u0628\u0647\u0627 \u0645\u0646 \u0627\u0644\u0623\u0641\u0636\u0644 \u0644\u0644\u0623\u0642\u0644 (\u0623\u0642\u0635\u0649 \u062D\u062F 4 \u062E\u064A\u0627\u0631\u0627\u062A) \u0641\u064A bestMatches:
   - \u062A\u062C\u0646\u0628 \u062A\u0631\u0634\u064A\u062D \u0627\u0644\u0625\u0639\u0644\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0628\u0627\u0639\u0629 (status === 'sold') \u0643\u0623\u0648\u0644\u0648\u064A\u0629.
   - \u0623\u0639\u0637\u0650 \u0643\u0644 \u0625\u0639\u0644\u0627\u0646 \u062F\u0631\u062C\u0629 \u062A\u0648\u0627\u0641\u0642 (matchScore \u0645\u0646 0 \u0625\u0644\u0649 100)\u060C \u0648\u0633\u0628\u0628 \u0648\u0627\u0636\u062D \u0648\u0645\u0642\u0646\u0639 \u0628\u0627\u0644\u062F\u0627\u0631\u062C\u0629 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A\u0629 (reason) \u064A\u0648\u0636\u062D \u0644\u0645\u0627\u0630\u0627 \u0647\u0630\u0627 \u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u0647\u0648 \u0623\u0641\u0636\u0644 \u062E\u064A\u0627\u0631 \u062D\u0633\u0628 \u0627\u0644\u0633\u0639\u0631 \u0648\u0627\u0644\u0645\u0643\u0627\u0646 \u0648\u0627\u0644\u0645\u062D\u0631\u0643 \u0648\u0627\u0644\u0645\u0633\u0627\u0641\u0629 \u0648\u0627\u0644\u062D\u0627\u0644\u0629\u060C \u0645\u0639 \u0646\u0642\u0627\u0637 \u0627\u0644\u0642\u0648\u0629 (pros) \u0648\u0623\u064A \u062A\u0646\u0628\u064A\u0647\u0627\u062A (warnings \u0645\u062B\u0644 \u0646\u0642\u0635 \u0627\u0644\u0632\u064A\u062A \u0623\u0648 \u0627\u0644\u0633\u062E\u0648\u0646\u0629 \u0623\u0648 \u0627\u0644\u0643\u064A\u0644\u0648\u0645\u062A\u0631\u0627\u062C).
   - \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 adId \u0645\u0637\u0627\u0628\u0642\u0627\u064B \u062A\u0645\u0627\u0645\u0627\u064B \u0644\u0640 id \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0627\u0644\u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0645\u0631\u0633\u0644\u0629!
   - \u0625\u0630\u0627 \u0644\u0645 \u064A\u0648\u062C\u062F \u062A\u0637\u0627\u0628\u0642 100%\u060C \u0627\u0642\u062A\u0631\u062D \u0623\u0642\u0631\u0628 \u0627\u0644\u0628\u062F\u0627\u0626\u0644 \u0627\u0644\u0648\u0627\u0642\u0639\u064A\u0629 \u0648\u0627\u0634\u0631\u062D \u0644\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0644\u0645\u0627\u0630\u0627.
3. \u0627\u0643\u062A\u0628 \u0645\u0644\u062E\u0635\u0627\u064B \u0648\u062F\u064A\u0627\u064B (assistantSummary) \u0628\u0627\u0644\u062F\u0627\u0631\u062C\u0629/\u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u064A\u0648\u062C\u0651\u0647 \u0627\u0644\u0645\u0634\u062A\u0631\u064A \u0646\u062D\u0648 \u0627\u0644\u062E\u064A\u0627\u0631 \u0627\u0644\u0623\u0641\u0636\u0644.`;
      const responseSchema = {
        type: import_genai.Type.OBJECT,
        properties: {
          extractedFilters: {
            type: import_genai.Type.OBJECT,
            properties: {
              brand: { type: import_genai.Type.STRING },
              wilaya: { type: import_genai.Type.STRING },
              fuelType: { type: import_genai.Type.STRING },
              engine: { type: import_genai.Type.STRING },
              minPrice: { type: import_genai.Type.NUMBER },
              maxPrice: { type: import_genai.Type.NUMBER },
              maxMileage: { type: import_genai.Type.NUMBER },
              minYear: { type: import_genai.Type.NUMBER },
              maxYear: { type: import_genai.Type.NUMBER },
              searchText: { type: import_genai.Type.STRING }
            }
          },
          bestMatches: {
            type: import_genai.Type.ARRAY,
            items: {
              type: import_genai.Type.OBJECT,
              properties: {
                adId: { type: import_genai.Type.STRING },
                matchScore: { type: import_genai.Type.NUMBER },
                badgeLabel: { type: import_genai.Type.STRING },
                reason: { type: import_genai.Type.STRING },
                pros: { type: import_genai.Type.ARRAY, items: { type: import_genai.Type.STRING } },
                warnings: { type: import_genai.Type.ARRAY, items: { type: import_genai.Type.STRING } }
              },
              required: ["adId", "matchScore", "badgeLabel", "reason", "pros", "warnings"]
            }
          },
          assistantSummary: { type: import_genai.Type.STRING },
          suggestedRefinements: {
            type: import_genai.Type.ARRAY,
            items: { type: import_genai.Type.STRING }
          }
        },
        required: ["extractedFilters", "bestMatches", "assistantSummary", "suggestedRefinements"]
      };
      const textContent = `\u0637\u0644\u0628 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645:
"${userQuery}"

\u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0625\u0639\u0644\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u062A\u0648\u0641\u0631\u0629 \u0641\u064A \u0627\u0644\u0645\u0646\u0635\u0629 (${compactAds.length} \u0625\u0639\u0644\u0627\u0646):
${JSON.stringify(compactAds)}`;
      const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
      const modelsToTry = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];
      let isRateLimited = false;
      for (let i = 0; i < shuffledKeys.length; i++) {
        for (const modelName of modelsToTry) {
          try {
            const ai = new import_genai.GoogleGenAI({
              apiKey: shuffledKeys[i],
              httpOptions: {
                headers: {
                  "User-Agent": "aistudio-build"
                }
              }
            });
            const response = await ai.models.generateContent({
              model: modelName,
              contents: textContent,
              config: {
                systemInstruction,
                responseMimeType: "application/json",
                responseSchema,
                ...modelName === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: import_genai.ThinkingLevel.LOW } } : {}
              }
            });
            const text = (response.text || "").trim();
            if (!text) throw new Error("Empty response");
            return res.json(JSON.parse(text));
          } catch (error) {
            lastError = error;
            if (error?.message?.includes("429") || error?.message?.includes("Quota exceeded") || error?.status === "RESOURCE_EXHAUSTED") {
              isRateLimited = true;
            }
          }
        }
      }
      if (isRateLimited) {
        return res.status(429).json({ error: "\u0639\u0630\u0631\u0627\u064B\u060C \u062A\u0645 \u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0628\u0647 \u0644\u0644\u0637\u0644\u0628\u0627\u062A \u0627\u0644\u0645\u062C\u0627\u0646\u064A\u0629 \u0641\u064A \u0627\u0644\u0648\u0642\u062A \u0627\u0644\u062D\u0627\u0644\u064A." });
      }
      throw lastError || new Error("\u062C\u0645\u064A\u0639 \u0645\u0641\u0627\u062A\u064A\u062D API \u0641\u0634\u0644\u062A");
    } catch (error) {
      console.error("Final Error from Gemini in smart-search:", error);
      res.status(500).json({ error: "\u062D\u062F\u062B \u062E\u0637\u0623 \u0623\u062B\u0646\u0627\u0621 \u0627\u0644\u0628\u062D\u062B \u0627\u0644\u0630\u0643\u064A." });
    }
  });
  const wifiObdSessions = /* @__PURE__ */ new Map();
  const closeWifiSession = (sessionId) => {
    const sess = wifiObdSessions.get(sessionId);
    if (!sess) return;
    if (sess.timeoutHandle) clearTimeout(sess.timeoutHandle);
    try {
      sess.socket.destroy();
    } catch {
    }
    wifiObdSessions.delete(sessionId);
  };
  setInterval(() => {
    const now = Date.now();
    for (const [id, sess] of wifiObdSessions.entries()) {
      if (now - sess.lastActive > 10 * 60 * 1e3) {
        closeWifiSession(id);
      }
    }
  }, 60 * 1e3).unref();
  app.post("/api/obd/wifi/connect", async (req, res) => {
    try {
      const host = String(req.body?.host || "192.168.0.10").trim();
      const port = Number(req.body?.port || 35e3);
      if (!host || host === "169.254.169.254" || !/^[a-zA-Z0-9.\-:]+$/.test(host)) {
        return res.status(400).json({ error: "\u0639\u0646\u0648\u0627\u0646 IP \u0623\u0648 \u0627\u0644\u0645\u0636\u064A\u0641 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
      }
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        return res.status(400).json({ error: "\u0631\u0642\u0645 \u0627\u0644\u0645\u0646\u0641\u0630 (Port) \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
      }
      const isPrivateLan = host.startsWith("192.168.") || host.startsWith("10.") || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);
      const sessionId = import_crypto.default.randomUUID();
      const socket = import_net.default.createConnection({ host, port });
      let settled = false;
      const connectTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          socket.destroy();
        } catch {
        }
        res.status(504).json({
          error: isPrivateLan ? `\u0627\u0644\u0639\u0646\u0648\u0627\u0646 ${host}:${port} \u0634\u0628\u0643\u0629 Wi-Fi \u0645\u062D\u0644\u064A\u0629 \u062F\u0627\u062E\u0644 \u0647\u0627\u062A\u0641\u0643\u060C \u0648\u0627\u0644\u062E\u0627\u062F\u0645 \u0627\u0644\u0633\u062D\u0627\u0628\u064A \u0644\u0627 \u064A\u0631\u0649 \u0634\u0628\u0643\u062A\u0643 \u0627\u0644\u0645\u062D\u0644\u064A\u0629 \u0645\u0628\u0627\u0634\u0631\u0629. \u0627\u0633\u062A\u062E\u062F\u0645 \u062A\u0628\u0648\u064A\u0628 \xAB\u0631\u0628\u0637 \u0647\u0627\u062A\u0641 \u062B\u0627\u0646\u064D / \u062C\u0633\u0631 Wi-Fi (\u0643\u0648\u062F)\xBB \u0644\u0644\u0627\u062A\u0635\u0627\u0644 \u0627\u0644\u062D\u0642\u064A\u0642\u064A \u0641\u0648\u0631\u0627\u064B.` : `\u062A\u0639\u0630\u0631 \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u062C\u0647\u0627\u0632 ELM327 Wi-Fi \u0639\u0644\u0649 ${host}:${port}.`
        });
      }, isPrivateLan ? 2200 : 4500);
      socket.on("connect", () => {
        if (settled) return;
        settled = true;
        clearTimeout(connectTimer);
        const sess = {
          socket,
          host,
          port,
          buffer: "",
          lastActive: Date.now(),
          pendingResolve: null,
          pendingReject: null,
          timeoutHandle: null
        };
        socket.on("data", (chunk) => {
          sess.lastActive = Date.now();
          sess.buffer += chunk.toString("ascii");
          if (sess.buffer.includes(">") && sess.pendingResolve) {
            const out = sess.buffer.split(">")[0].trim();
            sess.buffer = "";
            if (sess.timeoutHandle) clearTimeout(sess.timeoutHandle);
            const resolve = sess.pendingResolve;
            sess.pendingResolve = null;
            sess.pendingReject = null;
            resolve(out);
          }
        });
        socket.on("close", () => {
          if (sess.pendingReject) sess.pendingReject(new Error("\u0627\u0646\u0642\u0637\u0639 \u0627\u062A\u0635\u0627\u0644 Wi-Fi ELM327."));
          wifiObdSessions.delete(sessionId);
        });
        socket.on("error", (err) => {
          if (sess.pendingReject) sess.pendingReject(err);
          closeWifiSession(sessionId);
        });
        wifiObdSessions.set(sessionId, sess);
        res.json({ sessionId, host, port, connected: true });
      });
      socket.on("error", (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(connectTimer);
        res.status(502).json({
          error: isPrivateLan ? `\u0641\u0634\u0644 \u0627\u0644\u0648\u0635\u0648\u0644 \u0644\u0644\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0645\u062D\u0644\u064A ${host}:${port} \u0645\u0646 \u0627\u0644\u0633\u062D\u0627\u0628\u0629 (${err?.code || "LAN"}). \u0627\u0633\u062A\u062E\u062F\u0645 \u0648\u0636\u0639 \xAB\u0643\u0648\u062F \u0627\u0644\u0631\u0628\u0637 \u0628\u064A\u0646 \u062C\u0647\u0627\u0632\u064A\u0646 / \u062C\u0633\u0631 Wi-Fi\xBB \u0627\u0644\u0645\u062A\u0627\u062D \u0641\u064A \u0646\u0641\u0633 \u0627\u0644\u0635\u0641\u062D\u0629.` : `\u0641\u0634\u0644 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u0640 ${host}:${port} (${err?.code || err?.message || "\u062E\u0637\u0623 \u0634\u0628\u0643\u0629"}).`
        });
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || "\u062A\u0639\u0630\u0631 \u062A\u0647\u064A\u0626\u0629 \u0627\u062A\u0635\u0627\u0644 Wi-Fi." });
    }
  });
  app.post("/api/obd/wifi/command", async (req, res) => {
    const sessionId = String(req.body?.sessionId || "");
    const command = String(req.body?.command || "").trim();
    const timeoutMs = Math.min(Math.max(Number(req.body?.timeoutMs || 4e3), 500), 12e3);
    const sess = wifiObdSessions.get(sessionId);
    if (!sess) {
      return res.status(404).json({ error: "\u062C\u0644\u0633\u0629 Wi-Fi \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629 \u0623\u0648 \u0627\u0646\u062A\u0647\u062A \u0635\u0644\u0627\u062D\u064A\u062A\u0647\u0627." });
    }
    if (!command || command.length > 64) {
      return res.status(400).json({ error: "\u0623\u0645\u0631 OBD \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
    }
    try {
      const reply = await new Promise((resolve, reject) => {
        sess.buffer = "";
        sess.pendingResolve = resolve;
        sess.pendingReject = reject;
        sess.lastActive = Date.now();
        sess.timeoutHandle = setTimeout(() => {
          const partial = sess.buffer.trim();
          sess.pendingResolve = null;
          sess.pendingReject = null;
          sess.buffer = "";
          if (partial) {
            resolve(partial);
          } else {
            reject(new Error("\u0627\u0646\u062A\u0647\u062A \u0645\u0647\u0644\u0629 \u0627\u0646\u062A\u0638\u0627\u0631 \u0627\u0633\u062A\u062C\u0627\u0628\u0629 \u0648\u062D\u062F\u0629 \u0627\u0644\u062A\u062D\u0643\u0645 ECU."));
          }
        }, timeoutMs);
        sess.socket.write(`${command}\r`, "ascii");
      });
      res.json({ raw: reply });
    } catch (err) {
      res.status(504).json({ error: err?.message || "\u0641\u0634\u0644 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0623\u0645\u0631 \u0644\u0644\u062C\u0647\u0627\u0632." });
    }
  });
  app.post("/api/obd/wifi/disconnect", (req, res) => {
    const sessionId = String(req.body?.sessionId || "");
    closeWifiSession(sessionId);
    res.json({ disconnected: true });
  });
  const relayRooms = /* @__PURE__ */ new Map();
  const cleanupRelayRoom = (code) => {
    const room = relayRooms.get(code);
    if (!room) return;
    if (room.pollTimer) clearTimeout(room.pollTimer);
    if (room.pollWaiter) room.pollWaiter(null);
    for (const cmd of room.inFlight.values()) {
      clearTimeout(cmd.timer);
      cmd.reject(new Error("\u062A\u0645 \u0625\u063A\u0644\u0627\u0642 \u062C\u0644\u0633\u0629 \u0627\u0644\u0631\u0628\u0637 \u0645\u0646 \u0627\u0644\u0637\u0631\u0641 \u0627\u0644\u0622\u062E\u0631."));
    }
    relayRooms.delete(code);
  };
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of relayRooms.entries()) {
      if (now - room.lastResponderSeen > 10 * 60 * 1e3) {
        cleanupRelayRoom(code);
      }
    }
  }, 60 * 1e3).unref();
  app.post("/api/obd/relay/register", (req, res) => {
    const requestedCode = String(req.body?.code || "").replace(/\D/g, "").slice(0, 6);
    const label = String(req.body?.label || "\u0647\u0627\u062A\u0641 / \u062C\u0633\u0631 ELM327").slice(0, 80);
    let code = requestedCode.length === 6 ? requestedCode : String(Math.floor(1e5 + Math.random() * 9e5));
    while (relayRooms.has(code) && !requestedCode) {
      code = String(Math.floor(1e5 + Math.random() * 9e5));
    }
    if (relayRooms.has(code)) {
      cleanupRelayRoom(code);
    }
    const token = import_crypto.default.randomUUID();
    const room = {
      code,
      token,
      label,
      createdAt: Date.now(),
      lastResponderSeen: Date.now(),
      queue: [],
      inFlight: /* @__PURE__ */ new Map(),
      pollWaiter: null,
      pollTimer: null
    };
    relayRooms.set(code, room);
    res.json({ code, token, label });
  });
  app.get("/api/obd/relay/poll", (req, res) => {
    const code = String(req.query.code || "").trim();
    const token = String(req.query.token || "").trim();
    const room = relayRooms.get(code);
    if (!room || room.token !== token) {
      return res.status(404).json({ error: "\u0631\u0645\u0632 \u0627\u0644\u0631\u0628\u0637 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0623\u0648 \u0645\u0646\u062A\u0647\u064A \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629." });
    }
    room.lastResponderSeen = Date.now();
    if (room.queue.length > 0) {
      const next = room.queue.shift();
      return res.json(next);
    }
    if (room.pollWaiter) {
      if (room.pollTimer) clearTimeout(room.pollTimer);
      room.pollWaiter(null);
      room.pollWaiter = null;
    }
    let responded = false;
    room.pollWaiter = (item) => {
      if (responded) return;
      responded = true;
      if (room.pollTimer) clearTimeout(room.pollTimer);
      room.pollWaiter = null;
      room.lastResponderSeen = Date.now();
      res.json(item || { commandId: null, command: null });
    };
    room.pollTimer = setTimeout(() => {
      if (room.pollWaiter) room.pollWaiter(null);
    }, 12e3);
    req.on("close", () => {
      if (!responded && room.pollTimer) clearTimeout(room.pollTimer);
      if (room.pollWaiter) room.pollWaiter = null;
    });
  });
  app.post("/api/obd/relay/respond", (req, res) => {
    const code = String(req.body?.code || "").trim();
    const token = String(req.body?.token || "").trim();
    const commandId = String(req.body?.commandId || "").trim();
    const raw = String(req.body?.raw ?? "");
    const room = relayRooms.get(code);
    if (!room || room.token !== token) {
      return res.status(404).json({ error: "\u0631\u0645\u0632 \u0627\u0644\u0631\u0628\u0637 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
    }
    room.lastResponderSeen = Date.now();
    const item = room.inFlight.get(commandId);
    if (item) {
      clearTimeout(item.timer);
      room.inFlight.delete(commandId);
      item.resolve(raw);
    }
    res.json({ ok: true });
  });
  app.post("/api/obd/relay/join", (req, res) => {
    const code = String(req.body?.code || "").trim();
    const room = relayRooms.get(code);
    if (!room) {
      return res.status(404).json({ error: "\u0644\u0645 \u064A\u062A\u0645 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u062C\u0647\u0627\u0632 \u0628\u0647\u0630\u0627 \u0627\u0644\u0643\u0648\u062F. \u0627\u0641\u062A\u062D \u0648\u0636\u0639 \u0627\u0644\u0645\u0631\u0633\u0644 \u0639\u0644\u0649 \u0627\u0644\u0647\u0627\u062A\u0641 \u0627\u0644\u062B\u0627\u0646\u064A \u0623\u0648 \u0634\u063A\u0651\u0644 \u0627\u0644\u062C\u0633\u0631 \u0623\u0648\u0644\u0627\u064B." });
    }
    const ageMs = Date.now() - room.lastResponderSeen;
    if (ageMs > 3e4) {
      return res.status(410).json({ error: "\u0627\u0644\u0647\u0627\u062A\u0641 \u0627\u0644\u062B\u0627\u0646\u064A \u0623\u0648 \u0627\u0644\u062C\u0633\u0631 \u063A\u064A\u0631 \u0646\u0634\u0637 \u062D\u0627\u0644\u064A\u0627\u064B. \u0623\u0639\u062F \u062A\u0641\u0639\u064A\u0644\u0647 \u0639\u0644\u0649 \u0627\u0644\u062C\u0647\u0627\u0632 \u0627\u0644\u0622\u062E\u0631." });
    }
    res.json({ connected: true, code: room.code, label: room.label });
  });
  app.post("/api/obd/relay/command", async (req, res) => {
    const code = String(req.body?.code || "").trim();
    const command = String(req.body?.command || "").trim();
    const timeoutMs = Math.min(Math.max(Number(req.body?.timeoutMs || 5e3), 800), 12e3);
    const room = relayRooms.get(code);
    if (!room) {
      return res.status(404).json({ error: "\u0627\u0646\u062A\u0647\u062A \u062C\u0644\u0633\u0629 \u0627\u0644\u0631\u0628\u0637 \u0645\u0639 \u0627\u0644\u062C\u0647\u0627\u0632 \u0627\u0644\u0622\u062E\u0631." });
    }
    if (!command || command.length > 64) {
      return res.status(400).json({ error: "\u0623\u0645\u0631 OBD \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
    }
    const commandId = import_crypto.default.randomUUID();
    try {
      const reply = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          room.inFlight.delete(commandId);
          reject(new Error(`\u0644\u0645 \u064A\u0631\u062F \u0627\u0644\u062C\u0647\u0627\u0632 \u0627\u0644\u0622\u062E\u0631 \u0639\u0644\u0649 \u0627\u0644\u0623\u0645\u0631 ${command} \u0641\u064A \u0627\u0644\u0648\u0642\u062A \u0627\u0644\u0645\u062D\u062F\u062F.`));
        }, timeoutMs);
        room.inFlight.set(commandId, { commandId, command, resolve, reject, timer });
        if (room.pollWaiter) {
          const w = room.pollWaiter;
          room.pollWaiter = null;
          w({ commandId, command });
        } else {
          room.queue.push({ commandId, command });
        }
      });
      res.json({ raw: reply });
    } catch (err) {
      res.status(504).json({ error: err?.message || "\u062A\u0639\u0630\u0631 \u0627\u0633\u062A\u0644\u0627\u0645 \u0627\u0644\u0631\u062F \u0639\u0628\u0631 \u0627\u0644\u062C\u0633\u0631." });
    }
  });
  app.post("/api/obd/relay/disconnect", (req, res) => {
    const code = String(req.body?.code || "").trim();
    cleanupRelayRoom(code);
    res.json({ disconnected: true });
  });
  app.post("/api/gemini/mechanic-diagnose", async (req, res) => {
    try {
      const keys = getGeminiKeys();
      let lastError = null;
      const {
        vehicle,
        confirmedDtcs,
        pendingDtcs,
        permanentDtcs,
        freezeFrame,
        liveSnapshot,
        protocolInfo,
        glossaryTerms,
        pricingMatches
      } = req.body;
      const confirmedList = Array.isArray(confirmedDtcs) ? confirmedDtcs : [];
      const pendingList = Array.isArray(pendingDtcs) ? pendingDtcs : [];
      const permanentList = Array.isArray(permanentDtcs) ? permanentDtcs : [];
      const hasRealTelemetry = Boolean(liveSnapshot || freezeFrame || protocolInfo?.ecuResponding);
      if (confirmedList.length === 0 && pendingList.length === 0 && permanentList.length === 0 && !hasRealTelemetry) {
        return res.status(400).json({ error: "\u0644\u0627 \u062A\u0648\u062C\u062F \u0628\u064A\u0627\u0646\u0627\u062A \u062A\u0634\u062E\u064A\u0635 \u062D\u0642\u064A\u0642\u064A\u0629 \u0623\u0648 \u0623\u0643\u0648\u0627\u062F \u0623\u0639\u0637\u0627\u0644 \u0644\u062A\u062D\u0644\u064A\u0644\u0647\u0627. \u0627\u062A\u0635\u0644 \u0628\u0627\u0644\u0633\u064A\u0627\u0631\u0629 \u0623\u0648 \u0623\u0636\u0641 \u0643\u0648\u062F\u0627\u064B \u064A\u062F\u0648\u064A\u0627\u064B \u0623\u0648\u0644\u0627\u064B." });
      }
      const systemInstruction = `\u0623\u0646\u062A \u0631\u0626\u064A\u0633 \u0645\u0647\u0646\u062F\u0633\u064A \u062A\u0634\u062E\u064A\u0635 \u0627\u0644\u0623\u0639\u0637\u0627\u0644 \u0648\u0627\u0644\u0643\u0647\u0631\u0628\u0627\u0621 \u0627\u0644\u0645\u064A\u0643\u0627\u0646\u064A\u0643\u064A\u0629 \u0641\u064A \u0645\u0646\u0635\u0629 AI Mechanic DZ \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A\u0629.
\u0645\u0647\u0645\u062A\u0643 \u062A\u062D\u0644\u064A\u0644 \u0623\u0643\u0648\u0627\u062F \u0627\u0644\u0623\u0639\u0637\u0627\u0644 (\u0627\u0644\u0645\u0624\u0643\u062F\u0629 vs \u0627\u0644\u0645\u0639\u0644\u0642\u0629/\u0627\u0644\u062F\u0627\u0626\u0645\u0629) \u0648\u0625\u0637\u0627\u0631 \u0627\u0644\u062A\u062C\u0645\u064A\u062F Freeze Frame \u0648\u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062D\u064A\u0629 \u0628\u062F\u0642\u0629 \u0639\u0644\u0645\u064A\u0629 \u0635\u0627\u0631\u0645\u0629:

\u0642\u0648\u0627\u0639\u062F \u0625\u0644\u0632\u0627\u0645\u064A\u0629 \u0644\u0627 \u062A\u0642\u0628\u0644 \u0627\u0644\u062A\u0646\u0627\u0632\u0644:
1. \u0627\u0644\u0644\u063A\u0627\u062A \u0627\u0644\u062B\u0644\u0627\u062B \u0644\u0643\u0644 \u0639\u0637\u0644:
   - darijaExplanation: \u0634\u0631\u062D \u0639\u0645\u0644\u064A \u0628\u0627\u0644\u062F\u0627\u0631\u062C\u0629 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A\u0629 \u0627\u0644\u0623\u0635\u064A\u0644\u0629 \u0628\u0645\u0635\u0637\u0644\u062D\u0627\u062A \u0627\u0644\u0645\u064A\u0643\u0627\u0646\u064A\u0643\u064A\u064A\u0646 \u0641\u064A \u0627\u0644\u062C\u0632\u0627\u0626\u0631 (\u0645\u062B\u0644: \u0643\u0627\u062A\u0644\u064A\u0632\u0627\u0631\u060C \u0628\u0627\u0628\u064A\u0648\u060C \u062F\u064A\u0628\u064A\u0645\u062A\u0631\u060C \u0644\u0627\u0628\u0648\u0628\u064A\u0646\u060C \u0633\u0648\u0646\u062F \u0644\u0627\u0645\u0628\u062F\u0627\u060C \u0641\u0627\u0646 EGR\u060C \u0628\u0648\u0645\u0628\u0648\u060C \u062A\u064A\u0631\u0645\u0648\u0633\u0637\u0627\u060C \u0641\u0627\u0628\u060C \u0625\u0644\u062E).
   - arabicExplanation: \u0634\u0631\u062D \u062A\u0642\u0646\u064A \u0648\u0627\u0636\u062D \u0628\u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0627\u0644\u0641\u0635\u062D\u0649.
   - frenchExplanation: Explication technique pr\xE9cise en fran\xE7ais automobile (capteurs, faisceau, calculateur ECU, valeurs de r\xE9f\xE9rence).
2. \u0627\u0644\u062A\u0645\u064A\u064A\u0632 \u0627\u0644\u0635\u0627\u0631\u0645:
   - \u0627\u0641\u0635\u0644 \u0628\u064A\u0646 \u0627\u0644\u0623\u0643\u0648\u0627\u062F \u0627\u0644\u0645\u0624\u0643\u062F\u0629 (Confirmed) \u0648\u0627\u0644\u0627\u062D\u062A\u0645\u0627\u0644\u0627\u062A \u0627\u0644\u062A\u0634\u062E\u064A\u0635\u064A\u0629\u060C \u0648\u0644\u0627 \u062A\u062F\u0651\u0639\u0650 \u0623\u0646 OBD-II \u064A\u0643\u0634\u0641 \u0627\u0644\u0623\u0639\u0637\u0627\u0644 \u0627\u0644\u0645\u064A\u0643\u0627\u0646\u064A\u0643\u064A\u0629 \u0627\u0644\u0628\u062D\u062A\u0629 \u063A\u064A\u0631 \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0629 (\u0645\u062B\u0644 \u062A\u0622\u0643\u0644 \u0642\u0631\u0635 \u0627\u0644\u0623\u0645\u0628\u0631\u064A\u0627\u062C \u0623\u0648 \u0627\u0644\u0633\u064A\u0633\u0628\u0648\u0646\u0633\u064A\u0648 \u0623\u0648 \u0627\u0644\u0645\u0643\u0627\u0628\u062D) \u0625\u0644\u0627 \u0643\u0627\u062D\u062A\u0645\u0627\u0644 \u064A\u062D\u062A\u0627\u062C \u0641\u062D\u0635\u0627\u064B \u0645\u064A\u062F\u0627\u0646\u064A\u0627\u064B \u0628\u0627\u0644\u0639\u064A\u0646/\u0627\u0644\u064A\u062F.
3. \u0627\u0644\u062A\u0633\u0639\u064A\u0631 \u0627\u0644\u0648\u0627\u0642\u0639\u064A \u0641\u064A \u0627\u0644\u062C\u0632\u0627\u0626\u0631 (\u0628\u0627\u0644\u062F\u064A\u0646\u0627\u0631 \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A \u062F\u062C):
   - \u0625\u0630\u0627 \u0648\u064F\u062C\u062F\u062A \u0623\u0633\u0639\u0627\u0631 \u0645\u0637\u0627\u0628\u0642\u0629 \u0641\u064A pricingMatches \u0627\u0644\u0645\u0631\u0633\u0644\u0629\u060C \u0627\u0639\u062A\u0645\u062F \u0639\u0644\u064A\u0647\u0627 \u062D\u0631\u0641\u064A\u0627\u064B \u0645\u0639 \u0630\u0643\u0631 \u0623\u0646\u0647\u0627 \u0645\u0646 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0623\u0633\u0639\u0627\u0631.
   - \u0625\u0630\u0627 \u0644\u0645 \u064A\u0648\u062C\u062F \u0633\u0639\u0631 \u0645\u0637\u0627\u0628\u0642 \u0641\u064A pricingMatches\u060C \u0644\u0627 \u062A\u062E\u062A\u0631\u0639 \u0633\u0639\u0631\u0627\u064B \u0648\u0643\u0623\u0646\u0647 \u0645\u0624\u0643\u062F: \u0627\u0630\u0643\u0631 "\u0627\u0644\u0633\u0639\u0631 \u063A\u064A\u0631 \u0645\u0633\u062C\u0644 \u0641\u064A \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0645\u062D\u0644\u064A\u0629 \u0644\u0647\u0630\u0627 \u0627\u0644\u0645\u0648\u062F\u064A\u0644 \u062D\u0627\u0644\u064A\u0627\u064B" \u0648\u0642\u062F\u0645 \u062A\u0642\u062F\u064A\u0631\u0627\u064B \u062A\u0642\u0631\u064A\u0628\u064A\u0627\u064B \u063A\u064A\u0631 \u0645\u0644\u0632\u0645 \u0641\u064A \u062D\u0642\u0644 partsCostText/laborCostText \u0645\u0639 \u062A\u0646\u0628\u064A\u0647 \u0635\u0631\u064A\u062D.
4. \u0644\u0643\u0644 \u0639\u0637\u0644 \u0623\u0639\u0637\u0650:
   - severityLevel \u0645\u0646 1 \u0625\u0644\u0649 4 (1: \u0628\u0633\u064A\u0637\u060C 2: \u0645\u062A\u0648\u0633\u0637\u060C 3: \u0645\u0631\u062A\u0641\u0639 \u064A\u062A\u0637\u0644\u0628 \u0641\u062D\u0635\u0627\u064B \u0642\u0631\u064A\u0628\u0627\u064B\u060C 4: \u062E\u0637\u064A\u0631 \u0642\u062F \u064A\u062A\u0644\u0641 \u0627\u0644\u0645\u062D\u0631\u0643 \u0623\u0648 \u064A\u0647\u062F\u062F \u0627\u0644\u0633\u0644\u0627\u0645\u0629).
   - driveSafety: "safe" | "caution" | "stop_immediately".
   - confidencePercent (\u0631\u0642\u0645 0-100) \u0645\u0639 \u062A\u0648\u0636\u064A\u062D \u0623\u0646\u0647\u0627 \u0646\u0633\u0628\u0629 \u062A\u0642\u062F\u064A\u0631\u064A\u0629 \u063A\u064A\u0631 \u0642\u0627\u0637\u0639\u0629 \u062F\u0648\u0646 \u0641\u062D\u0635 \u0645\u064A\u062F\u0627\u0646\u064A.`;
      const responseSchema = {
        type: import_genai.Type.OBJECT,
        properties: {
          overallVerdictDarija: { type: import_genai.Type.STRING },
          overallVerdictArabic: { type: import_genai.Type.STRING },
          overallVerdictFrench: { type: import_genai.Type.STRING },
          confirmedVsProbabilitiesNote: { type: import_genai.Type.STRING },
          mechanicalLimitationsNote: { type: import_genai.Type.STRING },
          diagnoses: {
            type: import_genai.Type.ARRAY,
            items: {
              type: import_genai.Type.OBJECT,
              properties: {
                code: { type: import_genai.Type.STRING },
                codeCategory: { type: import_genai.Type.STRING },
                faultName: { type: import_genai.Type.STRING },
                darijaExplanation: { type: import_genai.Type.STRING },
                arabicExplanation: { type: import_genai.Type.STRING },
                frenchExplanation: { type: import_genai.Type.STRING },
                probableCauses: {
                  type: import_genai.Type.ARRAY,
                  items: {
                    type: import_genai.Type.OBJECT,
                    properties: {
                      cause: { type: import_genai.Type.STRING },
                      probability: { type: import_genai.Type.NUMBER },
                      note: { type: import_genai.Type.STRING }
                    },
                    required: ["cause", "probability", "note"]
                  }
                },
                partsToCheck: { type: import_genai.Type.ARRAY, items: { type: import_genai.Type.STRING } },
                confirmationTests: { type: import_genai.Type.ARRAY, items: { type: import_genai.Type.STRING } },
                proposedFix: { type: import_genai.Type.STRING },
                severityLevel: { type: import_genai.Type.NUMBER },
                driveSafety: { type: import_genai.Type.STRING },
                driveSafetyNote: { type: import_genai.Type.STRING },
                partsCostText: { type: import_genai.Type.STRING },
                laborCostText: { type: import_genai.Type.STRING },
                repairDuration: { type: import_genai.Type.STRING },
                confidencePercent: { type: import_genai.Type.NUMBER },
                confidenceDisclaimer: { type: import_genai.Type.STRING },
                pricingNote: { type: import_genai.Type.STRING }
              },
              required: [
                "code",
                "codeCategory",
                "faultName",
                "darijaExplanation",
                "arabicExplanation",
                "frenchExplanation",
                "probableCauses",
                "partsToCheck",
                "confirmationTests",
                "proposedFix",
                "severityLevel",
                "driveSafety",
                "driveSafetyNote",
                "partsCostText",
                "laborCostText",
                "repairDuration",
                "confidencePercent",
                "confidenceDisclaimer",
                "pricingNote"
              ]
            }
          }
        },
        required: [
          "overallVerdictDarija",
          "overallVerdictArabic",
          "overallVerdictFrench",
          "confirmedVsProbabilitiesNote",
          "mechanicalLimitationsNote",
          "diagnoses"
        ]
      };
      const promptPayload = `\u0645\u0639\u0644\u0648\u0645\u0627\u062A \u0627\u0644\u0633\u064A\u0627\u0631\u0629:
${JSON.stringify(vehicle || {})}

\u0645\u0639\u0644\u0648\u0645\u0627\u062A \u0648\u062D\u062F\u0629 \u0627\u0644\u062A\u062D\u0643\u0645 ECU \u0648\u0627\u0644\u0628\u0631\u0648\u062A\u0648\u0643\u0648\u0644:
${JSON.stringify(protocolInfo || null)}

\u0627\u0644\u0623\u0643\u0648\u0627\u062F \u0627\u0644\u0645\u0624\u0643\u062F\u0629 (Confirmed DTCs - Mode 03):
${JSON.stringify(confirmedList)}

\u0627\u0644\u0623\u0643\u0648\u0627\u062F \u0627\u0644\u0645\u0639\u0644\u0642\u0629 (Pending DTCs - Mode 07):
${JSON.stringify(pendingList)}

\u0627\u0644\u0623\u0643\u0648\u0627\u062F \u0627\u0644\u062F\u0627\u0626\u0645\u0629 (Permanent DTCs - Mode 0A):
${JSON.stringify(permanentList)}

\u0628\u064A\u0627\u0646\u0627\u062A \u0625\u0637\u0627\u0631 \u0627\u0644\u062A\u062C\u0645\u064A\u062F \u0627\u0644\u062D\u0642\u064A\u0642\u064A\u0629 (Freeze Frame - Mode 02):
${JSON.stringify(freezeFrame || null)}

\u0622\u062E\u0631 \u0642\u0631\u0627\u0621\u0627\u062A \u0627\u0644\u062D\u0633\u0627\u0633\u0627\u062A \u0627\u0644\u062D\u064A\u0629 (Live Data \u063A\u064A\u0631 \u0627\u0644\u0645\u062E\u062A\u0644\u0642\u0629: RPM / Speed / Coolant / Engine Load % / Sensors):
${JSON.stringify(liveSnapshot || null)}

\u0645\u0644\u0627\u062D\u0638\u0629 \u0647\u0627\u0645\u0629: \u0625\u0630\u0627 \u0643\u0627\u0646\u062A \u0642\u0648\u0627\u0626\u0645 \u0627\u0644\u0623\u0643\u0648\u0627\u062F \u0641\u0627\u0631\u063A\u0629 \u0648\u062A\u0648\u062C\u062F \u0628\u064A\u0627\u0646\u0627\u062A \u062D\u0633\u0627\u0633\u0627\u062A \u062D\u0642\u064A\u0642\u064A\u0629 \u0645\u0646 ECU\u060C \u0642\u062F\u0651\u0645 \u062A\u062D\u0644\u064A\u0644\u0627\u064B \u062A\u0642\u0646\u064A\u0627\u064B \u062D\u0642\u064A\u0642\u064A\u0627\u064B \u0644\u062D\u0627\u0644\u0629 \u0627\u0644\u0645\u062D\u0631\u0643 \u0648\u0627\u0644\u062D\u0633\u0627\u0633\u0627\u062A \u0645\u0639 \u0639\u0646\u0635\u0631 \u0648\u0627\u062D\u062F \u0641\u064A diagnoses \u0628\u0631\u0645\u0632 "NO_DTC_HEALTH".

\u0642\u0627\u0645\u0648\u0633 \u0627\u0644\u0645\u0635\u0637\u0644\u062D\u0627\u062A \u0627\u0644\u062C\u0632\u0627\u0626\u0631\u064A\u0629 \u0627\u0644\u0645\u0631\u062C\u0639\u064A:
${JSON.stringify((Array.isArray(glossaryTerms) ? glossaryTerms : []).slice(0, 20))}

\u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0627\u0644\u0645\u0633\u062C\u0644\u0629 \u0641\u0639\u0644\u064A\u0627\u064B \u0641\u064A \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0644\u0647\u0630\u0647 \u0627\u0644\u0633\u064A\u0627\u0631\u0629/\u0627\u0644\u0648\u0644\u0627\u064A\u0629:
${JSON.stringify((Array.isArray(pricingMatches) ? pricingMatches : []).slice(0, 15))}`;
      const shuffledKeys = [...keys].sort(() => Math.random() - 0.5);
      const modelsToTry = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];
      let isRateLimited = false;
      for (let i = 0; i < shuffledKeys.length; i++) {
        for (const modelName of modelsToTry) {
          try {
            const ai = new import_genai.GoogleGenAI({
              apiKey: shuffledKeys[i],
              httpOptions: {
                headers: { "User-Agent": "aistudio-build" }
              }
            });
            const response = await ai.models.generateContent({
              model: modelName,
              contents: promptPayload,
              config: {
                systemInstruction,
                responseMimeType: "application/json",
                responseSchema,
                ...modelName === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel: import_genai.ThinkingLevel.LOW } } : {}
              }
            });
            const raw = (response.text || "").trim();
            if (!raw) throw new Error("Empty response");
            return res.json(JSON.parse(raw));
          } catch (error) {
            lastError = error;
            if (error?.message?.includes("429") || error?.message?.includes("Quota exceeded") || error?.status === "RESOURCE_EXHAUSTED") {
              isRateLimited = true;
            }
          }
        }
      }
      if (isRateLimited) {
        return res.status(429).json({ error: "\u0639\u0630\u0631\u0627\u064B\u060C \u062A\u0645 \u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0628\u0647 \u0644\u0644\u0637\u0644\u0628\u0627\u062A \u0627\u0644\u0645\u062C\u0627\u0646\u064A\u0629 \u0641\u064A \u0627\u0644\u0648\u0642\u062A \u0627\u0644\u062D\u0627\u0644\u064A." });
      }
      throw lastError || new Error("\u062C\u0645\u064A\u0639 \u0645\u0641\u0627\u062A\u064A\u062D API \u0641\u0634\u0644\u062A");
    } catch (error) {
      console.error("Final Error in mechanic-diagnose:", error);
      res.status(500).json({ error: "\u062D\u062F\u062B \u062E\u0637\u0623 \u0623\u062B\u0646\u0627\u0621 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0623\u0639\u0637\u0627\u0644 \u0628\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A." });
    }
  });
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}
startServer();
//# sourceMappingURL=server.cjs.map
