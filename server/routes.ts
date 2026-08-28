import type { Express } from "express";
import { createServer, type Server } from "node:http";
import { insertFeedbackSchema } from "@shared/schema";
import { storage } from "./storage";

export async function registerRoutes(app: Express): Promise<Server> {
  app.post("/api/feedback", async (req, res, next) => {
    const parsed = insertFeedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message ?? "Invalid feedback submission",
      });
    }

    try {
      const submission = await storage.createFeedback(parsed.data);
      return res.status(201).json({ feedback: submission });
    } catch (error) {
      return next(error);
    }
  });

  app.get("/api/feedback", async (_req, res, next) => {
    try {
      const submissions = await storage.listFeedback();
      return res.json({ feedback: submissions });
    } catch (error) {
      return next(error);
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
