# Campus Compass (Offline Demo)

This is an offline demo of the Campus Compass project (React + TypeScript + Tailwind).
It supports:
- Uploading `.txt` documents (best experience)
- Keyword-based semantic search over document chunks
- Offline assistant replies built from relevant excerpts
- Local persistence via `localStorage`

How to run:
1. Install dependencies:
   ```
   npm install
   ```
2. Start the dev server:
   ```
   npm start
   ```
3. Open http://localhost:3000

Notes:
- This is an offline demo. No external API calls are made.
- For PDFs/DOCs you'll need to copy text into a `.txt` file for best results in this demo.
