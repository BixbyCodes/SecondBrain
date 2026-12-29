# 🛟 Module 9 — Making the AI Reliable
### Retries · Fallback model · Timeouts · Error messages · Fresh embeddings

> **What this covers:** the AI chat failed on the live site, and this is how I diagnosed and fixed it. For each change: **what** I added, **why**, and **how**.

---

## 🔍 The incident

The live app loaded and login worked, but AI requests returned `500 AI request failed`. The browser only showed a generic message, so I read the **server logs** on Render:

```
ApiError: {"error":{"code":503,"message":"This model is currently experiencing high demand...","status":"UNAVAILABLE"}}
    at async Models.generateContent (...)
```

**Diagnosis:** Google's model was overloaded. My server had started, MongoDB had connected, and the request had reached Google. My app's weakness was that **one failed call meant a failed answer**, with no retry, no backup and no useful message.

> 🎯 **The one-liner:** *"My AI feature depended on a third-party model that sometimes returns 503. I added retries, a fallback model, a timeout and a clear error message, so a busy provider degrades the app instead of breaking it."*

---

## 🔢 Status codes I had to understand

| Code | Meaning | Retry the same model? | What my code does |
|------|---------|----------------------|-------------------|
| **503 / 500** | Provider overloaded or broken | Yes, it is often temporary | Retry once, then fallback |
| **429** | Rate limit or quota used up | Not right away | Go straight to fallback |
| **404** | Model doesn't exist (retired) | No | Go straight to fallback |
| **Timeout** | No answer in 20 s | No, the user is waiting | Go straight to fallback |
| **400 / 401 / 403** | Bad request or bad key | No, it will fail the same way | Throw immediately |

---

## 1️⃣ Retry + fallback model

**What:** a helper, `server/src/lib/generate.ts`, that all answer generation goes through.

**Why:** overload errors are often short-lived, and a different model may be free when the main one is busy.

**How:** two nested loops. The outer one walks the list of models, the inner one retries the current model.

```ts
const MODELS = ["gemini-3.6-flash", "gemini-3.5-flash-lite"];   // main, then backup

for (const model of MODELS) {
  for (let attempt = 1; attempt <= ATTEMPTS_PER_MODEL; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: { abortSignal: AbortSignal.timeout(TIMEOUT_MS) },
      });
      return response.text;              // success: leave both loops
    } catch (error) {
      // decide: throw now, retry this model, or move to the next one
    }
  }
}
throw new AIBusyError("All Gemini models failed", { cause: lastError });
```

- **`AbortSignal.timeout(ms)`** cancels a request that takes too long.
- **`AIBusyError`** is my own error class, so the route can tell "provider is busy" apart from "my code has a bug" using `instanceof`.
- I wait 1 second between attempts, because retrying instantly usually hits the same overload.

**Why did the model name change?** `gemini-3.5-flash` was deprecated, and Google now forwards its requests to `gemini-3.6-flash`. I name the real model directly. **Lesson:** check the provider's deprecation page.

**Trade-off:** retries make a failing request slower. In the worst case (every call hangs until its timeout) the user waits about 40 s before seeing the error.

---

## 2️⃣ Honest error messages

**What:** the server answers `503` with *"The AI is busy right now..."*, and the chat box shows it.

**Why:** before, the server sent a generic `500`, and `Chat.tsx` never checked `res.ok`, so the user saw **nothing**.

**How:**
```ts
// server: aiRoutes.ts
if (error instanceof AIBusyError) {
  return res.status(503).json({ message: "The AI is busy right now. Please try again in a minute." });
}
```
```ts
// client: Chat.tsx
const data = await res.json()
if (!res.ok) { setError(data.message || "Something went wrong"); return }
```
`finally { setLoading(false) }` makes sure "Thinking…" stops even when the request fails.

> 🧠 **`fetch` gotcha:** `fetch` only throws on **network** failures. A 500 or 503 is a normal response, so you must check `res.ok` yourself.

---

## 3️⃣ Removed the open `/ai/ask` route

**What:** deleted it.

**Why:** it was a connection test with **no login check**, so anyone on the internet could send prompts using my API key and use up my quota.

**How:** removed the route from `aiRoutes.ts`. `/ai/chat` stays, protected by `protect`.

> 💡 **Lesson:** test endpoints must not reach production. Every route that costs money needs authentication.

---

## 4️⃣ Re-embed a note when it is edited

**What:** `PATCH /notes/:id` now creates a new embedding when the title or content changes.

**Why:** the embedding is the "meaning fingerprint" used by vector search. Before, it was created only on **create**, so an edited note was still found by its **old** meaning.

**How:**
```ts
const updates = { ...req.body };

if (updates.title !== undefined || updates.content !== undefined) {
  const current = await Note.findOne({ _id: req.params.id, owner: req.userId });
  if (!current) return res.status(404).json({ message: "Note not found" });

  updates.embedding = await getEmbedding(
    `${updates.title ?? current.title}\n${updates.content ?? current.content}`
  );
}
```
- A PATCH may send only one field, so I read the current note to fill in the other.
- `??` means "use the left side unless it is `null` or `undefined`".
- Changing only tags skips the AI call.
- If embedding fails, the whole save fails, so text and embedding never disagree. The editor stays open so the typed text isn't lost.

> This is called keeping **derived data** in sync: when the source changes, recompute what was built from it.

**Still to do:** notes edited before this fix keep their old embedding until they are saved again.

---

## 🧪 How I checked it

Both apps pass `npm run build`. I then ran the routes against a **fake Gemini and fake database**: one 503 then success, main model down, quota error, timeout, everything down, bad key, and the edit cases. This tests my logic without spending quota. It is not a test against the real services, so I also check the live site after deploying.

---

## 🔧 What I'd improve next
- **Exponential backoff with jitter** instead of a fixed 1 s wait.
- **Rate limiting** on `/ai/chat`.
- Retry and fallback for **embeddings** too. A different embedding model is not a drop-in fallback, because vectors from two models can't be compared.
- **Restrict which fields PATCH accepts.** It still passes the request body through, so a user could change `owner` or `embedding` on their own note.
- **Don't send raw error objects** to the client from the note and auth routes.
- **Automated tests** that run in CI.

---

## 💬 Questions they might ask

**"What do you do when a third-party API fails?"** — Sort errors into temporary and permanent. Retry the temporary ones a limited number of times, fall back to an alternative, set a timeout, and tell the user clearly if it all fails.

**"Why not retry forever?"** — The user is waiting, and hammering an overloaded service makes it worse.

**"Why not retry a 403?"** — The key is wrong. The same request gets the same answer.

**"Why can't you fall back to another embedding model?"** — Each model has its own vector space. You'd have to re-embed every note and rebuild the index.

**"How did you debug the production issue?"** — Reproduced it, saw only a generic 500, read the server logs, found a 503 from the provider, then fixed the handling around that call.

---

## 🧠 The short version to remember

External services **will** fail. **Time out, retry what's temporary, fall back, and say what happened.** Protect every route that costs money, and when data changes, update whatever was derived from it.
