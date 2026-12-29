import { GoogleGenAI, ApiError } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Tried in order: the main model first, then a lighter backup.
const MODELS = ["gemini-3.6-flash", "gemini-3.5-flash-lite"];
const ATTEMPTS_PER_MODEL = 2;
const RETRY_DELAY_MS = 1000;
const TIMEOUT_MS = 20_000; // don't let one slow call hang the chat

export class AIBusyError extends Error {}

export async function generateAnswer(prompt: string): Promise<string | undefined> {
  let lastError: unknown;

  for (const model of MODELS) {
    for (let attempt = 1; attempt <= ATTEMPTS_PER_MODEL; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: { abortSignal: AbortSignal.timeout(TIMEOUT_MS) },
        });
        return response.text;
      } catch (error) {
        const status = error instanceof ApiError ? error.status : undefined;
        const timedOut = error instanceof Error && /abort|timeout/i.test(`${error.name} ${error.message}`);

        // A bad key or bad request fails the same way every time, so don't retry it.
        if (!timedOut && status !== 404 && status !== 429 && !(status && status >= 500)) throw error;

        lastError = error;
        console.warn(`Gemini ${model} attempt ${attempt} failed (${status ?? "timeout"})`);

        // A missing model, a used-up quota or a timeout: go straight to the backup.
        if (timedOut || status === 404 || status === 429) break;
        if (attempt < ATTEMPTS_PER_MODEL) {
          await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        }
      }
    }
  }

  throw new AIBusyError("All Gemini models failed", { cause: lastError });
}
