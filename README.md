# 🧠 Second Brain

A full-stack notes app with AI chat: write notes, see them sync live across tabs, and ask questions that are answered from what you wrote.

**Live demo:** https://second-brain-silk-mu.vercel.app

> The backend runs on Render's free tier and sleeps when idle, so the first request can take about a minute.

## Features

- **Accounts:** email and password sign-up, bcrypt password hashing, JWT sessions (7 days)
- **Private notes:** create, read, edit and delete, scoped to the signed-in user
- **Real-time sync:** changes appear in all your open tabs through Socket.IO
- **Ask your notes:** retrieval-augmented generation (RAG) using Gemini and MongoDB Atlas Vector Search

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, TypeScript, Vite, Socket.IO client |
| Backend | Node.js, Express 5, TypeScript, Socket.IO |
| Database | MongoDB Atlas with Mongoose, Atlas Vector Search |
| AI | Google Gemini (`gemini-3.6-flash` with `gemini-3.5-flash-lite` as fallback, `gemini-embedding-001`) |
| Hosting | Vercel (frontend), Render (backend) |

## How "Ask your notes" works

1. Each note is turned into an embedding when it is created or its text is edited.
2. Your question is embedded the same way.
3. Vector search picks up to 3 of your closest notes.
4. Gemini answers using only those notes. Busy or failed calls are retried, then sent to the fallback model.

## Run it locally

You need Node.js 22.12 or newer, a MongoDB Atlas cluster and a [Gemini API key](https://aistudio.google.com/apikey).

```bash
git clone https://github.com/BixbyCodes/SecondBrain.git
cd SecondBrain
```

### 1. Backend

Create `server/.env`:

```env
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=a_long_random_string
GEMINI_API_KEY=your_gemini_api_key
CLIENT_URL=http://localhost:5173
PORT=3000
```

```bash
cd server
npm install
npm run dev
```

### 2. Vector search index

In Atlas, create a **Vector Search** index named `note_vector_index` on the `notes` collection:

```json
{
  "fields": [
    { "type": "vector", "path": "embedding", "numDimensions": 3072, "similarity": "cosine" },
    { "type": "filter", "path": "owner" }
  ]
}
```

### 3. Frontend

In a second terminal:

```bash
cd client
npm install
npm run dev
```

Open http://localhost:5173. The frontend calls `http://localhost:3000` unless `VITE_API_URL` is set.

## API

| Method | Route | Login needed | Purpose |
|---|---|---|---|
| POST | `/auth/register` | No | Create an account |
| POST | `/auth/login` | No | Get a token |
| GET, POST | `/notes` | Yes | List or create notes |
| GET, PATCH, DELETE | `/notes/:id` | Yes | Read, update or delete a note |
| POST | `/ai/chat` | Yes | Ask a question about your notes |
| GET | `/health` | No | Health check |

Protected routes expect `Authorization: Bearer <token>`.

## Deployment

| Service | Root directory | Commands | Environment variables |
|---|---|---|---|
| Render | `server` | Build: `npm install && npm run build`<br>Start: `npm start` | `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `CLIENT_URL` |
| Vercel | `client` | Vite defaults | `VITE_API_URL` |

Use URLs without a trailing slash. `VITE_API_URL` is read at build time, so redeploy the frontend after changing it.

## Project structure

```
client/   React app
server/   Express API, models, routes
notes/    Module-by-module build notes
```

## Known limitations

- AI calls are not rate limited.
- The Express API accepts requests from any origin.
- Tags and images exist in the data model but not in the interface.

See [the wrap-up note](notes/module-08-wrap-up-and-future-scope.md) for future plans.
