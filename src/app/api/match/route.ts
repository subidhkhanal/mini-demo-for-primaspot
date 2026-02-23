import { NextRequest, NextResponse } from "next/server";
import Groq from "groq-sdk";
import influencersData from "@/data/influencers.json";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const tools: Groq.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "analyze_brand",
      description:
        "Analyze a brand description to extract key attributes for influencer matching. Call this FIRST to understand the brand before searching.",
      parameters: {
        type: "object",
        properties: {
          brand_name: { type: "string", description: "Extracted brand name" },
          industry: { type: "string", description: "Brand's industry/sector" },
          target_audience: {
            type: "object",
            properties: {
              age_range: { type: "string" },
              gender_focus: { type: "string" },
              interests: {
                type: "array",
                items: { type: "string" },
              },
            },
          },
          brand_values: {
            type: "array",
            items: { type: "string" },
            description: "Core values and messaging themes",
          },
          campaign_goal: {
            type: "string",
            description: "Inferred campaign objective",
          },
          preferred_niches: {
            type: "array",
            items: { type: "string" },
            description:
              "Influencer niches that would align with this brand",
          },
          budget_tier: {
            type: "string",
            enum: ["micro", "mid", "macro", "mega"],
            description: "Suggested influencer tier based on brand size",
          },
        },
        required: [
          "brand_name",
          "industry",
          "target_audience",
          "brand_values",
          "campaign_goal",
          "preferred_niches",
          "budget_tier",
        ],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_influencers",
      description:
        "Search the influencer database by niches, follower range, and minimum engagement rate. Call this AFTER analyzing the brand.",
      parameters: {
        type: "object",
        properties: {
          niches: {
            type: "array",
            items: { type: "string" },
            description: "Niches to search for (e.g. fitness, food, tech)",
          },
          min_followers: { type: "number" },
          max_followers: { type: "number" },
          min_engagement_rate: { type: "number" },
          platform_preference: {
            type: "string",
            enum: ["Instagram", "YouTube", "LinkedIn", "any"],
          },
        },
        required: ["niches"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "score_compatibility",
      description:
        "Score how well each influencer matches the brand. Call this AFTER searching to rank results. Provide your reasoning for each score.",
      parameters: {
        type: "object",
        properties: {
          matches: {
            type: "array",
            items: {
              type: "object",
              properties: {
                influencer_id: { type: "string" },
                compatibility_score: {
                  type: "number",
                  description: "Score from 0-100",
                },
                reasoning: {
                  type: "string",
                  description:
                    "Why this influencer is or isn't a good match",
                },
                strengths: {
                  type: "array",
                  items: { type: "string" },
                },
                concerns: {
                  type: "array",
                  items: { type: "string" },
                },
                estimated_roi: {
                  type: "string",
                  description:
                    "Expected ROI indicator: high, medium, low",
                },
              },
            },
          },
        },
        required: ["matches"],
      },
    },
  },
];

function executeSearch(params: {
  niches: string[];
  min_followers?: number;
  max_followers?: number;
  min_engagement_rate?: number;
  platform_preference?: string;
}) {
  const results = influencersData.filter((inf) => {
    const nicheMatch = params.niches.some(
      (n) =>
        inf.niche.some((infl_n) =>
          infl_n.toLowerCase().includes(n.toLowerCase())
        ) ||
        inf.content_style.toLowerCase().includes(n.toLowerCase())
    );
    if (!nicheMatch) return false;

    if (params.min_followers && inf.followers < params.min_followers)
      return false;
    if (params.max_followers && inf.followers > params.max_followers)
      return false;
    if (
      params.min_engagement_rate &&
      inf.engagement_rate < params.min_engagement_rate
    )
      return false;
    if (
      params.platform_preference &&
      params.platform_preference !== "any" &&
      inf.platform !== params.platform_preference
    )
      return false;

    return true;
  });

  return results;
}

export async function POST(req: NextRequest) {
  try {
    const { brandDescription } = await req.json();

    if (!brandDescription) {
      return NextResponse.json(
        { error: "Brand description is required" },
        { status: 400 }
      );
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        function send(data: Record<string, unknown>) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
          );
        }

        try {
          const messages: Groq.Chat.Completions.ChatCompletionMessageParam[] =
            [
              {
                role: "system",
                content: `You are an AI influencer matching agent for a marketing platform. Your job is to find the best influencer matches for brands.

IMPORTANT: You MUST follow this exact workflow:
1. FIRST call analyze_brand to understand the brand
2. THEN call search_influencers to find candidates (you may call this multiple times with different parameters to find more matches)
3. FINALLY call score_compatibility to rank all found influencers

Be thorough in your analysis. Consider audience overlap, brand-influencer value alignment, engagement quality, and estimated ROI. Think step by step.`,
              },
              {
                role: "user",
                content: `Find the best influencer matches for this brand:\n\n${brandDescription}`,
              },
            ];

          let step = 0;
          let searchResults: typeof influencersData = [];
          let brandAnalysis: Record<string, unknown> | null = null;
          let scoredMatches: unknown[] = [];
          let enrichedMatches: unknown[] = [];
          const maxIterations = 8;
          let iteration = 0;

          while (iteration < maxIterations) {
            iteration++;

            const response = await groq.chat.completions.create({
              model: "llama-3.3-70b-versatile",
              messages,
              tools,
              tool_choice: "auto",
            });

            const choice = response.choices[0];

            if (
              choice.finish_reason === "stop" ||
              !choice.message.tool_calls ||
              choice.message.tool_calls.length === 0
            ) {
              // Agent is done — send final summary
              send({
                type: "complete",
                step: step + 1,
                summary: choice.message.content,
                brand_analysis: brandAnalysis,
                matches: enrichedMatches.length > 0 ? enrichedMatches : scoredMatches,
                search_results: searchResults,
                data: {
                  scored_matches: enrichedMatches.length > 0 ? enrichedMatches : scoredMatches,
                },
              });
              break;
            }

            // Process each tool call
            messages.push(choice.message);

            for (const toolCall of choice.message.tool_calls) {
              step++;
              const args = JSON.parse(toolCall.function.arguments);

              if (toolCall.function.name === "analyze_brand") {
                brandAnalysis = args;
                send({
                  type: "step",
                  step,
                  action: "analyze_brand",
                  title: "Analyzing Brand Profile",
                  description: `Identified ${args.brand_name} in ${args.industry} industry. Target: ${args.target_audience?.age_range || "broad"} audience. Campaign goal: ${args.campaign_goal}`,
                  data: args,
                });

                messages.push({
                  role: "tool",
                  tool_call_id: toolCall.id,
                  content: JSON.stringify({
                    status: "success",
                    message:
                      "Brand analysis complete. Now search for matching influencers.",
                    analysis: args,
                  }),
                });
              } else if (toolCall.function.name === "search_influencers") {
                const results = executeSearch(args);
                searchResults = [
                  ...searchResults,
                  ...results.filter(
                    (r) => !searchResults.find((s) => s.id === r.id)
                  ),
                ];

                send({
                  type: "step",
                  step,
                  action: "search_influencers",
                  title: "Searching Influencer Database",
                  description: `Searched for niches: ${args.niches.join(", ")}. Found ${results.length} influencers (${searchResults.length} total unique).`,
                  data: {
                    params: args,
                    results_count: results.length,
                    influencers_found: results.map((r) => ({
                      name: r.name,
                      handle: r.handle,
                      followers: r.followers,
                      platform: r.platform,
                    })),
                  },
                });

                messages.push({
                  role: "tool",
                  tool_call_id: toolCall.id,
                  content: JSON.stringify({
                    status: "success",
                    results_count: results.length,
                    influencers: results.map((r) => ({
                      id: r.id,
                      name: r.name,
                      handle: r.handle,
                      platform: r.platform,
                      followers: r.followers,
                      engagement_rate: r.engagement_rate,
                      niche: r.niche,
                      audience_demographics: r.audience_demographics,
                      content_style: r.content_style,
                      brand_collaborations: r.brand_collaborations,
                      rate_per_post_inr: r.rate_per_post_inr,
                      authenticity_score: r.authenticity_score,
                      avg_post_reach: r.avg_post_reach,
                    })),
                    message:
                      results.length > 0
                        ? "Influencers found. You may search with different parameters for more options, or proceed to score_compatibility."
                        : "No results for these criteria. Try broader niches or adjust filters.",
                  }),
                });
              } else if (toolCall.function.name === "score_compatibility") {
                scoredMatches = args.matches;

                enrichedMatches = args.matches.map(
                  (m: {
                    influencer_id: string;
                    compatibility_score: number;
                    reasoning: string;
                    strengths: string[];
                    concerns: string[];
                    estimated_roi: string;
                  }) => {
                    const inf = searchResults.find(
                      (s) => s.id === m.influencer_id
                    );
                    return {
                      ...m,
                      influencer: inf
                        ? {
                            name: inf.name,
                            handle: inf.handle,
                            platform: inf.platform,
                            followers: inf.followers,
                            engagement_rate: inf.engagement_rate,
                            niche: inf.niche,
                            rate_per_post_inr: inf.rate_per_post_inr,
                            authenticity_score: inf.authenticity_score,
                            avg_post_reach: inf.avg_post_reach,
                            content_style: inf.content_style,
                            audience_demographics:
                              inf.audience_demographics,
                          }
                        : null,
                    };
                  }
                );

                send({
                  type: "step",
                  step,
                  action: "score_compatibility",
                  title: "Scoring Compatibility",
                  description: `Evaluated ${args.matches.length} influencers. Top match score: ${Math.max(...args.matches.map((m: { compatibility_score: number }) => m.compatibility_score))}/100`,
                  data: {
                    scored_matches: enrichedMatches,
                  },
                });

                messages.push({
                  role: "tool",
                  tool_call_id: toolCall.id,
                  content: JSON.stringify({
                    status: "success",
                    message:
                      "Scoring complete. Now provide the final summary and recommendations.",
                  }),
                });
              }
            }
          }
        } catch (err) {
          send({
            type: "error",
            message:
              err instanceof Error ? err.message : "An error occurred",
          });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to process request" },
      { status: 500 }
    );
  }
}
