# AI Development Residency, Week 7: Career Coaching Chatbot

A career coaching chatbot that helps people explore careers and what they require, answering **only** from the U.S. Department of Labor **O*NET** dataset (a "Closed RAG" system).

> **Status:** project setup. The technical architecture and product requirements are being written in [`docs/`](docs/). Setup and run instructions will be added here as the app is built.

## Planned stack

- **Vercel:** Next.js chat interface and server-side service layer
- **Supabase:** Postgres knowledge base holding the O*NET data
- **OpenRouter** (or an equivalent AI gateway), called only from the service layer

## Data attribution

This project uses information from the O*NET Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA), used under the [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) license. O*NET® is a trademark of USDOL/ETA. The exact database version will be stated once the data is loaded.
