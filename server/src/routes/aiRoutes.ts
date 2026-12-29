import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import Note from "../models/Note.js";
import { getEmbedding } from "../lib/embedding.js";
import { generateAnswer, AIBusyError } from "../lib/generate.js";
import mongoose from "mongoose";

const router = express.Router();

// Chat with YOUR notes (protected): retrieve -> augment -> generate
router.post("/chat", protect, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) {
      return res.status(400).json({ message: "Question is required" });
    }

    // 1) RETRIEVE — embed the question, then vector-search for the most relevant notes
    const questionEmbedding = await getEmbedding(question);
    const notes = await Note.aggregate([
      {
        $vectorSearch: {
          index: "note_vector_index",
          path: "embedding",
          queryVector: questionEmbedding,
          numCandidates: 100,
          limit: 3,
          filter: { owner: new mongoose.Types.ObjectId(req.userId) },
        },
      },
    ]);

    // 2) AUGMENT — turn the notes into context and build the prompt
    const context = notes
      .map((n) => `Title: ${n.title}\n${n.content}`)
      .join("\n\n");

    const prompt = `You are a helpful assistant for the user's personal notes.
Answer using ONLY the notes below. If the answer isn't in them, say you don't know.

NOTES:
${context}

QUESTION: ${question}`;

    // 3) GENERATE — ask the AI, grounded in the notes
    const answer = await generateAnswer(prompt);

    res.json({ answer });
  } catch (error) {
    console.error(error);
    if (error instanceof AIBusyError) {
      return res.status(503).json({ message: "The AI is busy right now. Please try again in a minute." });
    }
    res.status(500).json({ message: "AI chat failed" });
  }
});

export default router;
