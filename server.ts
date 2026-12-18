import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import * as dotenv from "dotenv";
import assessCarHandler from "./api/gemini/assess-car";
import expertChatHandler from "./api/gemini/expert-chat";
import marketAnalysisHandler from "./api/gemini/market-analysis";
import smartSearchHandler from "./api/gemini/smart-search";
import partsSmartSearchHandler from "./api/gemini/parts-smart-search";
import mechanicDiagnoseHandler from "./api/gemini/mechanic-diagnose";
import inspectCarPhotosHandler from "./api/gemini/inspect-car-photos";
import car360IdentityHandler from "./api/gemini/car-360-identity";
import car360AngleHandler from "./api/gemini/car-360-angle";
import car360ClassifyFramesHandler from "./api/gemini/car-360-classify-frames";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "20mb" }));

  // Unified API Routes delegating directly to single-source-of-truth Vercel handlers
  app.post("/api/gemini/assess-car", (req, res) => assessCarHandler(req, res));
  app.post("/api/gemini/expert-chat", (req, res) => expertChatHandler(req, res));
  app.post("/api/gemini/market-analysis", (req, res) => marketAnalysisHandler(req, res));
  app.post("/api/gemini/smart-search", (req, res) => smartSearchHandler(req, res));
  app.post("/api/gemini/parts-smart-search", (req, res) => partsSmartSearchHandler(req, res));
  app.post("/api/gemini/mechanic-diagnose", (req, res) => mechanicDiagnoseHandler(req, res));
  app.post("/api/gemini/inspect-car-photos", (req, res) => inspectCarPhotosHandler(req, res));
  app.post("/api/gemini/car-360-identity", (req, res) => car360IdentityHandler(req, res));
  app.post("/api/gemini/car-360-angle", (req, res) => car360AngleHandler(req, res));
  app.post("/api/gemini/car-360-classify-frames", (req, res) => car360ClassifyFramesHandler(req, res));

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
