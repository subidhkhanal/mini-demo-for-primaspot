# InfluencerAI — Agentic Influencer Matching Engine

An AI-powered multi-step agent that autonomously analyzes brands and discovers the best influencer matches using OpenAI Function Calling, Chain-of-Thought reasoning, and real-time streaming.

## Architecture

```
User Input → [Brand Analysis Agent] → [Influencer Search Agent] → [Compatibility Scoring Agent] → Ranked Results
```

**Agent Workflow:**
1. **Brand Analysis** — Extracts industry, target audience, values, campaign goals using structured function calling
2. **Influencer Search** — Autonomously queries the database with dynamic parameters, performs multiple searches if needed
3. **Compatibility Scoring** — Scores each match on audience overlap, value alignment, engagement quality, and ROI

## Tech Stack

- **Frontend:** Next.js 14, TypeScript, Tailwind CSS
- **AI:** OpenAI GPT-4o-mini with Function Calling (tool use)
- **Pattern:** ReAct (Reasoning + Acting) with streaming SSE

## Quick Start

```bash
npm install
# Add your OpenAI API key to .env.local
npm run dev
```

## Deploy to Vercel

```bash
npm i -g vercel
vercel
# When prompted, add OPENAI_API_KEY as environment variable
```

## Built By

**Subidh Khanal** — M.Tech AI, Amity University  
[LinkedIn](https://linkedin.com/in/subidh-khanal) | [GitHub](https://github.com/subidh)
