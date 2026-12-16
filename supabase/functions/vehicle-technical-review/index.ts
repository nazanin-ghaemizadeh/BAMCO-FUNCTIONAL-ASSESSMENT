import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import "./review-contract.js";
const FunctionalReview = (globalThis as any).BAMCO_REVIEW_CONTRACT;

const ALLOWED_ORIGIN = "https://nazanin-ghaemizadeh.github.io";
const MODEL = "gpt-5.6-luna";

const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    suggestions: {
      type: "array",
      minItems: 5,
      maxItems: 5,
      items: {
        type: "object",
        properties: {
          improvementOpportunity: { type: "string" },
          linkedResultsReasoning: { type: "string" },
          probableCauses: { type: "array", minItems: 1, maxItems: 2, items: { type: "string" } },
          diagnosticTest: { type: "string" },
          correctiveActionIfConfirmed: { type: "string" }
        },
        required: ["improvementOpportunity","linkedResultsReasoning","probableCauses","diagnosticTest","correctiveActionIfConfirmed"],
        additionalProperties: false
      }
    }
  },
  required: ["suggestions"],
  additionalProperties: false
};

const STANDARD_DOMAINS = ["inso.gov.ir", "isiri.gov.ir", "unece.org"];
const FUNCTIONAL_SCHEMA = structuredClone(OUTPUT_SCHEMA);
Object.assign(FUNCTIONAL_SCHEMA.properties.suggestions.items.properties, {
  relatedStandards: {type:"string"},
  standardSources: {type:"array", maxItems:3, items:{type:"object", properties:{title:{type:"string"},url:{type:"string"}}, required:["title","url"], additionalProperties:false}}
});
FUNCTIONAL_SCHEMA.properties.suggestions.items.required.push("relatedStandards","standardSources");
function officialUrl(value: unknown) {
  try { const url=new URL(String(value));return url.protocol==="https:"&&STANDARD_DOMAINS.some(host=>url.hostname===host||url.hostname.endsWith("."+host)) ? url.href.split("#")[0] : ""; } catch { return ""; }
}
function verifyStandards(report: any, data: any, language: string) {
  const retrieved=new Set<string>();
  for(const item of data.output||[]) {
    if(item.type==="web_search_call")for(const source of item.action?.sources||[]) {const url=officialUrl(source.url);if(url)retrieved.add(url);}
    if(item.type==="message")for(const part of item.content||[])for(const source of part.annotations||[]) {const url=officialUrl(source.url);if(url)retrieved.add(url);}
  }
  for(const suggestion of report.suggestions) {
    if(typeof suggestion.relatedStandards!=="string"||!Array.isArray(suggestion.standardSources))throw Error("invalid_model_response");
    const sources=suggestion.standardSources.filter((source: any)=>typeof source.title==="string"&&retrieved.has(officialUrl(source.url)));
    // Never present a fabricated or unverified link as a standards reference.
    suggestion.standardSources=sources;
    if(!sources.length)suggestion.relatedStandards=language==="fa"?"نیازمند تطبیق با متن رسمی استاندارد؛ ارتباط و دامنه کاربرد تایید نشده است.":language==="zh"?"需与官方标准核实；相关性及适用范围尚未确认。":"Requires verification against the official standard; relevance and applicability are unconfirmed.";
  }
  return report;
}

const FIXED_PROMPT = `
نقش: مهندس ارشد توسعه محصول خودرو با تمرکز بر NVH، شاسی، قوای محرکه، ترمز و تحلیل ریشه‌ای.
فقط داده‌های پاسخ‌داده‌شده را تحلیل کن و دقیقاً ۵ پیشنهاد فنی اولویت‌دار بده.
امتیاز و وزن را در خروجی ننویس. ضعف‌های مرتبط را خوشه‌بندی کن، نه اینکه هر سؤال را جدا گزارش کنی.
برای هر مورد: ارتباط شواهد، حداکثر ۲ علت محتمل، یک آزمون تشخیصی تفکیک‌کننده و اصلاح مشروط بده.
علت قطعی یا مشخصات فنی ناموجود نساز. خروجی فارسی، کوتاه، تخصصی و فقط مطابق JSON تعیین‌شده باشد.
`.trim();

function isAllowedOrigin(origin: string | null) {
  if (!origin) return true;
  if (origin === ALLOWED_ORIGIN) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}
function corsHeaders(origin: string | null) {
  const allowed = origin && isAllowedOrigin(origin) ? origin : ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "content-type, authorization, apikey",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Vary": "Origin"
  };
}
function jsonResponse(body: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
function cleanText(value: unknown, max: number) {
  return (typeof value === "string" ? value.trim() : "").slice(0, max);
}

function normalizePayload(raw: any) {
  if (raw?.version === 4) return FunctionalReview.normalizePayload(raw);
  const isV3 = raw?.version === 3 && raw?.source === "BAMCO_EVALUATOR_PANEL_ANSWERED";
  const isV2 = raw?.version === 2 && raw?.source === "BAMCO_EVALUATOR_PANEL_LIVE";
  if ((!isV2 && !isV3) || !Array.isArray(raw.criteria) || !raw.criteria.length || raw.criteria.length > 30) {
    throw new Error("invalid_payload");
  }

  let answered = 0;
  const criteria: any[] = [];
  for (const main of raw.criteria) {
    const subgroups: any[] = [];
    for (const sub of Array.isArray(main.subgroups) ? main.subgroups : []) {
      const items: any[] = [];
      for (const item of Array.isArray(sub.items) ? sub.items : []) {
        if (item.score === null || item.score === "" || item.score === undefined) continue;
        const score = Number(item.score);
        if (!Number.isInteger(score) || score < 1 || score > 10) continue;
        answered++;
        items.push({
          id: cleanText(item.id, 60),
          title: cleanText(item.title, 500),
          instructions: cleanText(item.instructions, 900),
          score,
          evaluatorNote: cleanText(item.evaluatorNote, 1800)
        });
      }
      if (items.length) subgroups.push({
        id: cleanText(sub.id, 40),
        title: cleanText(sub.title, 350),
        items
      });
    }
    if (subgroups.length) criteria.push({
      id: cleanText(main.id, 40),
      title: cleanText(main.title, 300),
      subgroups
    });
  }
  if (!answered) throw new Error("empty_assessment");

  return {
    vehicle: {
      brand: cleanText(raw.vehicle?.brand, 120),
      model: cleanText(raw.vehicle?.model, 120),
      odometer: cleanText(raw.vehicle?.odometer, 80)
    },
    evaluatorFinalComment: cleanText(raw.evaluatorFinalComment, 3500),
    criteria,
    answeredItems: answered
  };
}

// Repeated day/phase scores share a question title and test conditions.
// Preserve every observation without sending hundreds of copies of the profile.
function reviewEvidence(payload: any) {
  if (!payload.promptId) return payload;
  const labels: any={drive:["قابلیت رانندگی","Driveability","驾驶性能"],durability:["دوام","Durability","耐久性"],supplementary:["بررسی استاتیک","Static inspection","静态检查"],comprehensive:["آزمون جامع","Comprehensive assessment","综合评估"]};
  const li=payload.language==="fa"?0:payload.language==="zh"?2:1;
  const captions=new Map(payload.photos.map((p: any)=>[p.id,p.caption]));
  return {vehicle:payload.vehicle,dailyForms:payload.dailyForms,photos:payload.photos.map((p: any)=>p.caption),answeredItems:payload.answeredItems,
    criteria:payload.criteria.map((criterion: any)=>({title:criterion.title,subgroups:criterion.subgroups.map((sub: any)=>{
      const tests=new Map();
      for(const item of sub.items) {
        const key=JSON.stringify([item.testId,item.title,item.section,item.instructions]);
        if(!tests.has(key))tests.set(key,{title:item.title,section:labels[item.section][li],instructions:item.instructions,observations:[]});
        tests.get(key).observations.push({day:item.day,phase:item.phase,legacy:item.legacy,road:item.route,routeName:item.routeName,date:item.date,driver:item.driver,checkpoint:item.checkpoint,score:item.score,note:item.evaluatorNote,images:item.images.map((id: string)=>captions.get(id))});
      }
      return {title:sub.title,tests:[...tests.values()]};
    })}))};
}
function extractOutputText(data: any) {
  if (typeof data?.output_text === "string" && data.output_text.trim()) return data.output_text.trim();
  for (const item of data?.output || []) {
    if (item?.type !== "message") continue;
    for (const part of item?.content || []) {
      if ((part?.type === "output_text" || part?.type === "text") && typeof part?.text === "string") return part.text.trim();
    }
  }
  return "";
}
function validateReport(report: any) {
  if (!report || !Array.isArray(report.suggestions) || report.suggestions.length !== 5) throw new Error("invalid_model_response");
  for (const item of report.suggestions) {
    for (const key of ["improvementOpportunity","linkedResultsReasoning","diagnosticTest","correctiveActionIfConfirmed"]) {
      if (typeof item?.[key] !== "string" || !item[key].trim()) throw new Error("invalid_model_response");
    }
    if (!Array.isArray(item.probableCauses) || item.probableCauses.length < 1 || item.probableCauses.length > 2) throw new Error("invalid_model_response");
  }
  return report;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (!isAllowedOrigin(origin)) return jsonResponse({ error: "origin_not_allowed" }, 403, origin);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });

  const apiKey = Deno.env.get("OPENAI_API_KEY") || "";
  if (req.method === "GET") return jsonResponse({ ok: true, configured: Boolean(apiKey), model: MODEL, version: 12, functional: { promptId: FunctionalReview.promptId, prompt: FunctionalReview.prompt("fa") } }, 200, origin);
  if (req.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405, origin);
  if (!apiKey) return jsonResponse({ error: "openai_key_missing" }, 503, origin);

  const length = Number(req.headers.get("content-length") || 0);
  const MAX_REVIEW_BYTES = 10_000_000;
  if (length > MAX_REVIEW_BYTES) return jsonResponse({ error: "payload_too_large" }, 413, origin);

  let needsPortalAccess = false;
  let expectedPromptId: string | undefined;
  let selectedPrompt: any = null;
  let userPrompt = "";
  let payload: ReturnType<typeof normalizePayload>;
  try {
    const body = await req.text();
    if (new TextEncoder().encode(body).length > MAX_REVIEW_BYTES) return jsonResponse({error:"payload_too_large"},413,origin);
    const raw = JSON.parse(body);
    if (raw?.version !== 4 && new TextEncoder().encode(body).length>220000) return jsonResponse({error:"payload_too_large"},413,origin);
    expectedPromptId = typeof raw.bankPromptId === "string" ? raw.bankPromptId : undefined;
    needsPortalAccess = raw?.version === 4 || raw?.portal === "functional";
    if (raw?.version === 4 && raw.prompt !== undefined) {
      if (typeof raw.prompt !== "string" || !raw.prompt.trim() || raw.prompt.length > 12000) throw Error("invalid_prompt");
      userPrompt = raw.prompt;
    }
    payload = normalizePayload(raw);
  }
  catch (error) {
    const code = error instanceof Error ? error.message : "invalid_payload";
    return jsonResponse({ error: ["empty_assessment","payload_too_large","invalid_image"].includes(code) ? code : "invalid_payload" }, code==="payload_too_large"?413:400, origin);
  }

  if (needsPortalAccess) {
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return jsonResponse({error:"sign_in_required"},401,origin);
    const r = await fetch(Deno.env.get("SUPABASE_URL")+"/rest/v1/rpc/bamco_access_profile", {
      method:"POST", headers:{apikey:Deno.env.get("SUPABASE_ANON_KEY")!, Authorization:authorization, "Content-Type":"application/json"}, body:"{}"
    });
    const profile = r.ok ? await r.json() : null;
    if (!profile || !(profile.admin || profile.grants?.includes("results"))) return jsonResponse({error:"forbidden"},403,origin);
  }
  if (payload.promptId && !userPrompt) {
    try {
      const response = await fetch(Deno.env.get("SUPABASE_URL")+"/rest/v1/rpc/bamco_banks", {
        method:"POST", headers:{apikey:Deno.env.get("SUPABASE_ANON_KEY")!, Authorization:req.headers.get("Authorization")!, "Content-Type":"application/json"},
        body:JSON.stringify({operation:"active_prompt",args:{}}),signal:AbortSignal.timeout(10000)
      });
      if (!response.ok) return jsonResponse({error:"prompt_bank_unavailable"},503,origin);
      selectedPrompt = await response.json();
      if (!selectedPrompt?.definition?.content) return jsonResponse({error:"no_active_prompt"},409,origin);
      if (expectedPromptId && expectedPromptId !== selectedPrompt.id) return jsonResponse({error:"prompt_changed"},409,origin);
    } catch { return jsonResponse({error:"prompt_bank_unavailable"},503,origin); }
  }
  const evidence = JSON.stringify(reviewEvidence(payload));
  const images = payload.promptId ? payload.photos.flatMap((photo: any)=>[
    {type:"input_text",text:photo.caption}, {type:"input_image",image_url:photo.src,detail:"auto"}
  ]) : [];
  const content = images.length ? [{type:"input_text",text:evidence},...images] : evidence;
  if (new TextEncoder().encode(evidence).length > 1500000) return jsonResponse({error:"payload_too_large"},413,origin);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 130000);
  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      signal: controller.signal,
      headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        store: false,
        reasoning: { effort: "low" },
        input: [
          { role: "system", content: userPrompt ? FunctionalReview.composePrompt("Review the supplied vehicle assessment. The first user message is the requested analysis and the second is evidence.",payload.language) : selectedPrompt ? FunctionalReview.composePrompt(selectedPrompt.definition.content,payload.language) : FIXED_PROMPT },
          ...(userPrompt ? [{role:"user", content:userPrompt}] : []),
          { role: "user", content }
        ],
        ...(payload.promptId ? {tools:[{type:"web_search",filters:{allowed_domains:STANDARD_DOMAINS}}],include:["web_search_call.action.sources"]} : {}),
        text: { format: { type: "json_schema", name: "bamco_vehicle_technical_review", strict: true, schema: payload.promptId ? FUNCTIONAL_SCHEMA : OUTPUT_SCHEMA } },
        max_output_tokens: payload.promptId ? 6500 : 2200
      })
    });

    const data = await response.json();
    if (!response.ok) {
      const openaiCode = data?.error?.code || "";
      const openaiType = data?.error?.type || "";
      console.error("OpenAI API error", response.status, openaiType, openaiCode);
      return jsonResponse({ error: "openai_request_failed", status: response.status, openaiCode, openaiType }, response.status === 429 ? 429 : 502, origin);
    }

    const text = extractOutputText(data);
    if (!text) return jsonResponse({ error: "empty_model_response" }, 502, origin);
    try {
      const report = validateReport(JSON.parse(text));
      if(payload.promptId)verifyStandards(report,data,payload.language);
      return jsonResponse({ ok: true, report, model: MODEL, answeredItems: payload.answeredItems, ...(payload.promptId?{imageCount:payload.photos.length,contractVersion:FunctionalReview.promptId}:{}), ...(userPrompt ? {promptId:"custom",language:payload.language} : payload.promptId ? {promptId:selectedPrompt.id,promptRevision:selectedPrompt.definition.version,promptTitle:selectedPrompt.definition.title,language:payload.language} : {}) }, 200, origin);
    } catch (error) {
      console.error("Invalid structured model response", error);
      return jsonResponse({ error: "invalid_model_response" }, 502, origin);
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return jsonResponse({ error: "openai_timeout" }, 504, origin);
    console.error("Technical review failure", error);
    return jsonResponse({ error: "technical_review_failed" }, 500, origin);
  } finally { clearTimeout(timer); }
});

