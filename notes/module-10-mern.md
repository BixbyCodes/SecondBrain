# 🥞 Module 10 — MERN, Explained Through This Project
### MongoDB · Express · React · Node

> **What this covers:** what MERN is, what each letter does **in my app**, how one click travels through all of them, and the questions interviewers ask. Modules 1–6 go deeper on each part.

---

## 🧩 MERN at a glance

| Letter | Tool | Job | In my project |
|--------|------|-----|---------------|
| **M** | MongoDB | Stores data | Users, notes, embeddings (Atlas) |
| **E** | Express | Handles HTTP requests | `/auth`, `/notes`, `/ai` routes |
| **R** | React | Draws the UI | Login screen, notes list, chat box |
| **N** | Node.js | Runs JavaScript on the server | Runs Express and Socket.IO |

> 🎯 **The one-liner:** *"MERN is a full-stack JavaScript setup: React in the browser, Express on Node for the API, and MongoDB for storage, all passing JSON."*

**Why use it:** one language on both sides, and JSON-shaped data from database to screen.

**What I added on top:** TypeScript, JWT + bcrypt, Socket.IO, Gemini and Atlas Vector Search.

```
 React (browser)  ──HTTP + JSON──▶  Express on Node  ──Mongoose──▶  MongoDB Atlas
        ▲                                 │
        └────────── Socket.IO ────────────┤
                                          └──▶ Gemini (embeddings + answers)
```

---

## 🟢 N — Node.js

**What it is:** a runtime that runs JavaScript outside the browser.

**Key idea — non-blocking I/O.** Node runs my JavaScript on **one main thread**. When it waits for the database or Gemini, it doesn't stop; it serves other requests and comes back when the result arrives. The **event loop** manages this.

```ts
const notes = await Note.find({ owner: req.userId });  // pauses THIS function only
```

- **`async` / `await`:** readable syntax for Promises.
- **npm / `package.json`:** dependencies and scripts.
- **`process.env`:** where secrets come from (`MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`).

**Strong at:** many requests that mostly wait. **Weak at:** heavy CPU work, which blocks the one thread.

---

## 🚂 E — Express

**What it is:** a small framework for routes and middleware on Node.

**Middleware** is a function that runs between the request arriving and the response leaving. It can change the request, end it, or call `next()`.

```ts
app.use(express.json());                  // 1) parse the JSON body
app.use(cors());                          // 2) allow other origins
app.use("/auth", authRoutes);             // public
app.use("/notes", protect, noteRoutes);   // protect runs first
app.use("/ai", aiRoutes);                 // /chat applies protect itself
```

My `protect` middleware reads `Authorization: Bearer <token>`, verifies it, sets `req.userId` and calls `next()`. Otherwise it returns **401**.

**REST:** the URL names the thing, the method names the action.

| Method + route | Action | Mongoose call |
|---|---|---|
| `POST /notes` | Create | `Note.create` |
| `GET /notes` | Read all | `Note.find` |
| `GET /notes/:id` | Read one | `Note.findOne` |
| `PATCH /notes/:id` | Update | `Note.findOneAndUpdate` |
| `DELETE /notes/:id` | Delete | `Note.findOneAndDelete` |

---

## 🍃 M — MongoDB (with Mongoose)

**What it is:** a document database. It stores JSON-like **documents** in **collections**.

| SQL | MongoDB |
|-----|---------|
| Table | Collection |
| Row | Document |
| Column | Field |
| Join | `populate` / `$lookup`, or embed the data |

**Mongoose** adds a **schema** (shape and validation) and a **model** (the object I query with).

```ts
const noteSchema = new mongoose.Schema({
  title:     { type: String, required: true },
  content:   { type: String, required: true },
  owner:     { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  embedding: { type: [Number], default: [] },
}, { timestamps: true });
```

- **`owner` is a reference.** Every query filters by it, so users only see their own notes.
- **Hooks:** `userSchema.pre("save", ...)` hashes the password before storing it.
- **`unique: true` on email** creates an index. It is not a validator.
- **Index:** speeds up finding documents. The **vector index** finds notes by meaning.

---

## ⚛️ R — React

**What it is:** a library for building UIs from **components**. You describe what the screen should look like for the current **state**, and React updates the page.

| Concept | In my app |
|---------|-----------|
| **Component** | `App`, `Notes`, `Chat` |
| **State** (`useState`) | `token`, `notes`, `question`, `answer`, `error` |
| **Props** | `App` passes `token` and `onLogout` to `Notes` |
| **Effect** (`useEffect`) | fetch notes on load; open and close the socket |
| **Controlled input** | `value={title}` + `onChange` |
| **List + `key`** | `notes.map(...)` with `key={note._id}` |

**Never mutate state, replace it:**
```ts
setNotes((prev) => prev.filter((n) => n._id !== id));   // new array → React re-renders
```

**Vite** is the dev server and build tool. React is the **R**; Vite is not part of MERN.

---

## 🔄 One click through the whole stack: "Add note"

```
1. R  handleCreate() sends POST /notes with the JWT
2. N  Node receives the request
3. E  express.json() parses the body → protect checks the JWT → route runs
4.    getEmbedding(title + content) asks Gemini for the vector
5. M  Note.create() validates and saves, with owner = req.userId
6.    server emits "noteCreated" to that user's Socket.IO room
7. E  responds 201
8. R  the socket listener adds the note to state → React re-renders every open tab
```

**Practice:** explain these 8 steps out loud without looking. Then do the same for login and for "ask your notes".

---

## 💬 Questions they might ask

**"What is MERN?"** — MongoDB, Express, React, Node: a JavaScript stack where the browser, server and data all speak JSON.

**"Why MongoDB and not SQL?"** — Notes are self-contained documents with flexible fields, and Atlas gives me vector search in the same database. SQL would be better for many relationships and complex joins, and Postgres with pgvector could also have worked.

**"Node is single-threaded. How does it handle many users?"** — It doesn't wait on I/O. The event loop runs other work while the database or API responds.

**"What is middleware?"** — A function in the request pipeline. Mine parses JSON, handles CORS and checks authentication.

**"`PUT` vs `PATCH`?"** — PUT replaces the whole resource. PATCH changes part of it.

**"401 vs 403?"** — 401: I don't know who you are. 403: I know, but you aren't allowed.

**"Why did you use `useEffect`?"** — For work outside rendering: fetching and the socket. The returned function cleans up by disconnecting.

**"How does the client stay logged in?"** — The JWT is in `localStorage` and sent in the `Authorization` header. It expires after 7 days.

**"Is `localStorage` safe for tokens?"** — Scripts can read it, so an XSS attack could steal the token. An `httpOnly` cookie is safer, with CSRF protection.

**"What is CORS?"** — A browser rule about which origins may read a response. My Express API currently allows all origins; Socket.IO allows only `CLIENT_URL`. Restricting Express is a next step.

---

## 🗺️ How to learn it (order)

1. **JavaScript:** arrays, objects, destructuring, spread, Promises, `async`/`await`.
2. **Node + Express:** module 01. Build two routes and one middleware from memory.
3. **MongoDB + Mongoose:** module 02. Write the CRUD calls from memory.
4. **Auth:** module 03.
5. **React:** `react-basics-to-pro.md`, then module 04.
6. **Connect everything:** this note, then modules 05, 06, 07 and 09.

---

## 🧠 The short version to remember

**React** shows it, **Express** routes it, **Node** runs it, **MongoDB** keeps it. JSON travels between them, and a JWT says who is asking.
