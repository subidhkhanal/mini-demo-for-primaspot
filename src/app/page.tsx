"use client";

import { useState, useRef } from "react";

interface StepData {
  type: "step" | "complete" | "error";
  step: number;
  action?: string;
  title?: string;
  description?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data?: Record<string, any>;
  summary?: string;
  brand_analysis?: Record<string, unknown>;
  matches?: ScoredMatch[];
  search_results?: Influencer[];
  message?: string;
}

interface ScoredMatch {
  influencer_id: string;
  compatibility_score: number;
  reasoning: string;
  strengths: string[];
  concerns: string[];
  estimated_roi: string;
  influencer?: Influencer;
}

interface Influencer {
  name: string;
  handle: string;
  platform: string;
  followers: number;
  engagement_rate: number;
  niche: string[];
  rate_per_post_inr: number;
  authenticity_score: number;
  avg_post_reach: number;
  content_style: string;
  audience_demographics: {
    age_range: string;
    gender_split: string;
    top_locations: string[];
  };
}

const SAMPLE_BRANDS = [
  {
    name: "Organic Skincare Startup",
    desc: "We are 'PureSkin Naturals', an Indian D2C skincare brand launching our new vitamin C serum line. Our products are 100% organic, cruelty-free, and priced between ₹500-1500. We target urban women aged 22-35 who care about clean beauty. Our brand tone is educational yet approachable — we want to debunk skincare myths. Budget for influencer campaign: ₹2-5 lakhs total.",
  },
  {
    name: "Fintech App Launch",
    desc: "We're 'WealthPilot', a new investment app making mutual funds and SIPs accessible to Gen Z. Think Groww but for 18-25 year olds with gamified learning modules. We want influencers who can make finance feel fun, not intimidating. Our app just raised Series A funding. We need awareness in tier-1 cities. Campaign budget: ₹5-10 lakhs.",
  },
  {
    name: "Fitness Equipment Brand",
    desc: "FitGear India — premium home gym equipment brand. We sell resistance bands, adjustable dumbbells, and yoga mats on our website and Amazon. Average order value ₹3000. Our audience is health-conscious professionals aged 25-40 who prefer home workouts. We want content creators who can demonstrate exercises using our products authentically.",
  },
];

const stepIcons: Record<string, string> = {
  analyze_brand: "🧠",
  search_influencers: "🔍",
  score_compatibility: "⚡",
};

const stepColors: Record<string, string> = {
  analyze_brand: "from-indigo-500/20 to-purple-500/20 border-indigo-500/30",
  search_influencers: "from-cyan-500/20 to-blue-500/20 border-cyan-500/30",
  score_compatibility:
    "from-emerald-500/20 to-teal-500/20 border-emerald-500/30",
};

function formatFollowers(n: number): string {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + "M";
  if (n >= 1000) return (n / 1000).toFixed(0) + "K";
  return n.toString();
}

function ScoreBar({ score }: { score: number }) {
  const color =
    score >= 85
      ? "bg-emerald-500"
      : score >= 70
        ? "bg-yellow-500"
        : "bg-orange-500";
  return (
    <div className="w-full bg-[#1e1e2e] rounded-full h-2">
      <div
        className={`h-2 rounded-full ${color} transition-all duration-1000`}
        style={{ width: `${score}%` }}
      />
    </div>
  );
}

function ROIBadge({ roi }: { roi: string }) {
  const styles: Record<string, string> = {
    high: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    medium: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
    low: "bg-red-500/15 text-red-400 border-red-500/30",
  };
  return (
    <span
      className={`px-2 py-0.5 text-xs font-medium rounded border ${styles[roi] || styles.medium}`}
    >
      {roi.toUpperCase()} ROI
    </span>
  );
}

export default function Home() {
  const [brandDesc, setBrandDesc] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [steps, setSteps] = useState<StepData[]>([]);
  const [finalResult, setFinalResult] = useState<StepData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scoredResults, setScoredResults] = useState<ScoredMatch[]>([]);
  const stepsEndRef = useRef<HTMLDivElement>(null);

  const runAgent = async () => {
    if (!brandDesc.trim() || isRunning) return;

    setIsRunning(true);
    setSteps([]);
    setFinalResult(null);
    setError(null);
    setScoredResults([]);

    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandDescription: brandDesc }),
      });

      if (!res.ok) throw new Error("API request failed");

      const reader = res.body?.getReader();
      if (!reader) throw new Error("No response stream");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6)) as StepData;
              if (data.type === "step") {
                setSteps((prev) => [...prev, data]);
                if (
                  data.action === "score_compatibility" &&
                  Array.isArray(data.data?.scored_matches)
                ) {
                  setScoredResults(
                    data.data.scored_matches as ScoredMatch[]
                  );
                }
                setTimeout(
                  () =>
                    stepsEndRef.current?.scrollIntoView({ behavior: "smooth" }),
                  100
                );
              } else if (data.type === "complete") {
                setFinalResult(data);
              } else if (data.type === "error") {
                setError(data.message || "Something went wrong");
              }
            } catch {
              // skip malformed data
            }
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run agent");
    } finally {
      setIsRunning(false);
    }
  };

  const rawMatches =
    scoredResults.length > 0
      ? scoredResults
      : Array.isArray(finalResult?.data?.scored_matches)
        ? (finalResult.data.scored_matches as ScoredMatch[])
        : Array.isArray(finalResult?.matches)
          ? finalResult.matches
          : [];
  const sortedMatches = [...rawMatches].sort(
    (a, b) => b.compatibility_score - a.compatibility_score
  );

  return (
    <div className="min-h-screen bg-[#0a0a0f]">
      {/* Header */}
      <header className="border-b border-[#2a2a3a] bg-[#0a0a0f]/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm">
              IA
            </div>
            <div>
              <h1 className="text-lg font-semibold text-white tracking-tight">
                InfluencerAI
              </h1>
              <p className="text-[11px] text-[#9898aa] -mt-0.5 tracking-wide uppercase">
                Agentic Matching Engine
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#9898aa]">
            <span className="w-2 h-2 rounded-full bg-emerald-500 glow-dot" />
            Multi-Step AI Agent
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10">
        {/* Hero */}
        <div className="text-center mb-10">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-3 tracking-tight">
            Find Your Perfect
            <span className="bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
              {" "}
              Influencer Match
            </span>
          </h2>
          <p className="text-[#9898aa] max-w-xl mx-auto text-sm leading-relaxed">
            Our AI agent autonomously analyzes your brand, searches through
            influencer profiles, and scores compatibility — all in real-time
            using multi-step reasoning.
          </p>
        </div>

        {/* Input Section */}
        <div className="max-w-3xl mx-auto mb-8">
          <div className="bg-[#12121a] border border-[#2a2a3a] rounded-xl p-5">
            <label className="text-sm font-medium text-[#c0c0cc] mb-2 block">
              Describe your brand and campaign goals
            </label>
            <textarea
              value={brandDesc}
              onChange={(e) => setBrandDesc(e.target.value)}
              placeholder="E.g., We are a D2C organic skincare brand targeting women aged 22-35. Our products are cruelty-free, priced ₹500-1500. We want to build awareness through authentic content creators..."
              className="w-full h-32 bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg p-4 text-sm text-white placeholder-[#555] focus:outline-none focus:border-indigo-500/50 resize-none transition-colors"
              disabled={isRunning}
            />

            {/* Sample brands */}
            <div className="flex flex-wrap gap-2 mt-3 mb-4">
              <span className="text-xs text-[#666]">Try:</span>
              {SAMPLE_BRANDS.map((s) => (
                <button
                  key={s.name}
                  onClick={() => setBrandDesc(s.desc)}
                  className="text-xs px-3 py-1.5 rounded-full border border-[#2a2a3a] text-[#9898aa] hover:border-indigo-500/50 hover:text-indigo-400 transition-colors disabled:opacity-50"
                  disabled={isRunning}
                >
                  {s.name}
                </button>
              ))}
            </div>

            <button
              onClick={runAgent}
              disabled={!brandDesc.trim() || isRunning}
              className="w-full py-3 rounded-lg font-semibold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-lg shadow-indigo-500/20"
            >
              {isRunning ? (
                <span className="flex items-center justify-center gap-2">
                  <svg
                    className="animate-spin w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                    />
                  </svg>
                  Agent Working...
                </span>
              ) : (
                "🚀 Launch Agent"
              )}
            </button>
          </div>
        </div>

        {/* Agent Pipeline */}
        {(steps.length > 0 || isRunning) && (
          <div className="max-w-3xl mx-auto mb-10">
            <h3 className="text-sm font-semibold text-[#9898aa] uppercase tracking-wider mb-4 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 glow-dot" />
              Agent Workflow
            </h3>

            <div className="space-y-3">
              {steps.map((s, i) => (
                <div
                  key={i}
                  className="animate-slide-up"
                  style={{ animationDelay: `${i * 0.1}s` }}
                >
                  <div
                    className={`bg-gradient-to-r ${stepColors[s.action || ""] || "from-gray-500/20 to-gray-600/20 border-gray-500/30"} border rounded-lg p-4`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="text-xl mt-0.5">
                        {stepIcons[s.action || ""] || "⚙️"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-mono text-[#666]">
                            STEP {s.step}
                          </span>
                          <span className="text-sm font-semibold text-white">
                            {s.title}
                          </span>
                        </div>
                        <p className="text-xs text-[#9898aa] leading-relaxed">
                          {s.description}
                        </p>

                        {/* Show brand analysis details */}
                        {s.action === "analyze_brand" &&
                        s.data &&
                        Array.isArray(s.data.preferred_niches) ? (
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            {(s.data.preferred_niches as string[]).map(
                              (n: string) => (
                                <span
                                  key={n}
                                  className="text-[10px] px-2 py-1 bg-indigo-500/10 text-indigo-300 rounded-md border border-indigo-500/20"
                                >
                                  {n}
                                </span>
                              )
                            )}
                          </div>
                        ) : null}

                        {/* Show found influencers */}
                        {s.action === "search_influencers" &&
                          s.data?.influencers_found && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {(
                                s.data.influencers_found as {
                                  name: string;
                                  handle: string;
                                  platform: string;
                                }[]
                              ).map(
                                (inf: {
                                  name: string;
                                  handle: string;
                                  platform: string;
                                }) => (
                                  <span
                                    key={inf.handle}
                                    className="text-[10px] px-2 py-1 bg-cyan-500/10 text-cyan-300 rounded-md border border-cyan-500/20"
                                  >
                                    {inf.name} ({inf.platform})
                                  </span>
                                )
                              )}
                            </div>
                          )}
                      </div>
                      <span className="text-xs text-emerald-400 font-medium">
                        ✓
                      </span>
                    </div>
                  </div>
                </div>
              ))}

              {isRunning && !finalResult && (
                <div className="flex items-center gap-3 px-4 py-3">
                  <div className="flex gap-1">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-indigo-400 glow-dot"
                      style={{ animationDelay: "0s" }}
                    />
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-indigo-400 glow-dot"
                      style={{ animationDelay: "0.3s" }}
                    />
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-indigo-400 glow-dot"
                      style={{ animationDelay: "0.6s" }}
                    />
                  </div>
                  <span className="text-xs text-[#666]">
                    Agent thinking...
                  </span>
                </div>
              )}
              <div ref={stepsEndRef} />
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="max-w-3xl mx-auto mb-8 bg-red-500/10 border border-red-500/30 rounded-lg p-4 text-sm text-red-400">
            {error}
          </div>
        )}

        {/* Results */}
        {sortedMatches.length > 0 && (
          <div className="max-w-5xl mx-auto animate-fade-in">
            <h3 className="text-sm font-semibold text-[#9898aa] uppercase tracking-wider mb-6 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Ranked Recommendations
            </h3>

            <div className="grid gap-4">
              {sortedMatches.map((match, i) => {
                const inf = match.influencer;
                if (!inf) return null;

                return (
                  <div
                    key={match.influencer_id}
                    className="bg-[#12121a] border border-[#2a2a3a] rounded-xl p-5 hover:border-[#3a3a4a] transition-colors animate-slide-up"
                    style={{ animationDelay: `${i * 0.15}s` }}
                  >
                    <div className="flex flex-col md:flex-row md:items-start gap-5">
                      {/* Rank badge */}
                      <div className="flex-shrink-0">
                        <div
                          className={`w-12 h-12 rounded-xl flex items-center justify-center text-lg font-bold ${
                            i === 0
                              ? "bg-gradient-to-br from-amber-500 to-orange-600 text-white"
                              : i === 1
                                ? "bg-gradient-to-br from-slate-300 to-slate-500 text-white"
                                : i === 2
                                  ? "bg-gradient-to-br from-amber-700 to-amber-900 text-white"
                                  : "bg-[#1e1e2e] text-[#666]"
                          }`}
                        >
                          #{i + 1}
                        </div>
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-3 mb-2">
                          <h4 className="text-lg font-semibold text-white">
                            {inf.name}
                          </h4>
                          <span className="text-xs text-[#9898aa] font-mono">
                            {inf.handle}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 bg-[#1e1e2e] rounded-full text-[#9898aa] border border-[#2a2a3a]">
                            {inf.platform}
                          </span>
                          <ROIBadge roi={match.estimated_roi} />
                        </div>

                        {/* Stats row */}
                        <div className="flex flex-wrap gap-4 mb-3 text-xs text-[#9898aa]">
                          <span>
                            <strong className="text-white">
                              {formatFollowers(inf.followers)}
                            </strong>{" "}
                            followers
                          </span>
                          <span>
                            <strong className="text-white">
                              {inf.engagement_rate}%
                            </strong>{" "}
                            engagement
                          </span>
                          <span>
                            <strong className="text-white">
                              {formatFollowers(inf.avg_post_reach)}
                            </strong>{" "}
                            avg reach
                          </span>
                          <span>
                            <strong className="text-white">
                              ₹{(inf.rate_per_post_inr / 1000).toFixed(0)}K
                            </strong>
                            /post
                          </span>
                          <span>
                            Authenticity:{" "}
                            <strong className="text-emerald-400">
                              {inf.authenticity_score}
                            </strong>
                          </span>
                        </div>

                        {/* Reasoning */}
                        <p className="text-xs text-[#c0c0cc] leading-relaxed mb-3">
                          {match.reasoning}
                        </p>

                        {/* Strengths & Concerns */}
                        <div className="flex flex-wrap gap-4">
                          {match.strengths?.length > 0 && (
                            <div className="flex-1 min-w-[200px]">
                              <span className="text-[10px] uppercase tracking-wider text-emerald-400 font-semibold">
                                Strengths
                              </span>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {match.strengths.map((s, j) => (
                                  <span
                                    key={j}
                                    className="text-[10px] px-2 py-0.5 bg-emerald-500/10 text-emerald-300 rounded border border-emerald-500/20"
                                  >
                                    {s}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                          {match.concerns?.length > 0 && (
                            <div className="flex-1 min-w-[200px]">
                              <span className="text-[10px] uppercase tracking-wider text-yellow-400 font-semibold">
                                Considerations
                              </span>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {match.concerns.map((c, j) => (
                                  <span
                                    key={j}
                                    className="text-[10px] px-2 py-0.5 bg-yellow-500/10 text-yellow-300 rounded border border-yellow-500/20"
                                  >
                                    {c}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Audience */}
                        <div className="mt-3 flex flex-wrap gap-3 text-[10px] text-[#666]">
                          <span>
                            Audience: {inf.audience_demographics.age_range}
                          </span>
                          <span>{inf.audience_demographics.gender_split}</span>
                          <span>
                            Top:{" "}
                            {inf.audience_demographics.top_locations.join(", ")}
                          </span>
                        </div>
                      </div>

                      {/* Score */}
                      <div className="flex-shrink-0 w-24 text-center">
                        <div className="text-3xl font-bold text-white mb-1">
                          {match.compatibility_score}
                        </div>
                        <div className="text-[10px] text-[#666] mb-2">
                          MATCH SCORE
                        </div>
                        <ScoreBar score={match.compatibility_score} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Summary */}
            {finalResult?.summary && (
              <div className="mt-8 bg-[#12121a] border border-indigo-500/20 rounded-xl p-5 animate-fade-in">
                <h4 className="text-sm font-semibold text-indigo-400 mb-2 flex items-center gap-2">
                  🤖 Agent Summary
                </h4>
                <p className="text-sm text-[#c0c0cc] leading-relaxed whitespace-pre-wrap">
                  {finalResult.summary}
                </p>
              </div>
            )}
          </div>
        )}

        {/* How it works - shown when idle */}
        {steps.length === 0 && !isRunning && (
          <div className="max-w-3xl mx-auto mt-12">
            <h3 className="text-sm font-semibold text-[#9898aa] uppercase tracking-wider mb-6 text-center">
              How the Agent Works
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  icon: "🧠",
                  title: "1. Brand Analysis",
                  desc: "Agent extracts brand attributes, target audience, values, and campaign goals using structured reasoning.",
                  tech: "Function Calling",
                },
                {
                  icon: "🔍",
                  title: "2. Influencer Search",
                  desc: "Autonomous search across the database with dynamic query refinement. Multiple searches if needed.",
                  tech: "Tool Use + ReAct",
                },
                {
                  icon: "⚡",
                  title: "3. Compatibility Scoring",
                  desc: "Each match scored on audience overlap, value alignment, engagement quality, and estimated ROI.",
                  tech: "Chain-of-Thought",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="bg-[#12121a] border border-[#2a2a3a] rounded-xl p-5 text-center"
                >
                  <div className="text-2xl mb-3">{item.icon}</div>
                  <h4 className="text-sm font-semibold text-white mb-2">
                    {item.title}
                  </h4>
                  <p className="text-xs text-[#9898aa] leading-relaxed mb-3">
                    {item.desc}
                  </p>
                  <span className="text-[10px] px-2 py-1 bg-[#1a1a25] rounded-full text-indigo-400 font-mono border border-[#2a2a3a]">
                    {item.tech}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#1a1a25] py-6 mt-16">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#555]">
          <span>
            Built by{" "}
            <a
              href="https://linkedin.com/in/subidh-khanal"
              target="_blank"
              className="text-indigo-400 hover:underline"
            >
              Subidh Khanal
            </a>{" "}
            — M.Tech AI, Amity University
          </span>
          <span className="flex items-center gap-2">
            <span className="font-mono">OpenAI Function Calling</span>
            <span>•</span>
            <span className="font-mono">Next.js</span>
            <span>•</span>
            <span className="font-mono">Multi-Agent Reasoning</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
