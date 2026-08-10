import { useState, useEffect, useRef, useMemo } from "react";
import {
  Recycle, Camera, Images, Sparkles, ThumbsUp, ThumbsDown, History,
  BarChart3, Brain, XCircle, FileText, Package, Wine, Magnet, Leaf,
  Trash2, Battery, Check,
} from "lucide-react";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar,
  XAxis, YAxis, CartesianGrid,
} from "recharts";

/* ---------------------------------------------------------------------
   Design tokens (see accompanying design note): teal = action/input,
   indigo = AI, seven material hues = category identity, neutral = chrome.
--------------------------------------------------------------------- */

const CATEGORIES = [
  { key: "Paper & Cardboard", icon: FileText, hex: "#f59e0b", chipBg: "bg-amber-950/40", text: "text-amber-300", ring: "ring-amber-400" },
  { key: "Plastic", icon: Package, hex: "#0ea5e9", chipBg: "bg-sky-950/40", text: "text-sky-300", ring: "ring-sky-400" },
  { key: "Glass", icon: Wine, hex: "#10b981", chipBg: "bg-emerald-950/40", text: "text-emerald-300", ring: "ring-emerald-400" },
  { key: "Metal", icon: Magnet, hex: "#94a3b8", chipBg: "bg-slate-900/50", text: "text-slate-200", ring: "ring-slate-400" },
  { key: "Organic Waste", icon: Leaf, hex: "#f97316", chipBg: "bg-orange-950/40", text: "text-orange-300", ring: "ring-orange-400" },
  { key: "Landfill", icon: Trash2, hex: "#a8a29e", chipBg: "bg-stone-900/50", text: "text-stone-300", ring: "ring-stone-400" },
  { key: "E-waste & Hazardous", icon: Battery, hex: "#ef4444", chipBg: "bg-red-950/40", text: "text-red-300", ring: "ring-red-400" },
];
const getCategory = (key) => CATEGORIES.find((c) => c.key === key) || CATEGORIES[5];

const STORAGE_KEY = "resort-data";

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500&display=swap');
.resort-root { font-family: 'Inter', sans-serif; }
.font-display { font-family: 'Space Grotesk', sans-serif; }
.font-data { font-family: 'IBM Plex Mono', monospace; }
@keyframes resortFadeUp { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
.resort-animate-in { animation: resortFadeUp 0.35s ease-out; }
@media (prefers-reduced-motion: reduce) {
  * { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
`;

/* ---------------------------------------------------------------------
   Helpers
--------------------------------------------------------------------- */

function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 768;
        let { width, height } = img;
        if (width > height && width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else if (height >= width && height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        resolve({ dataUrl, base64: dataUrl.split(",")[1], mediaType: "image/jpeg" });
      };
      img.onerror = () => reject(new Error("Couldn't read that image"));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error("Couldn't read that file"));
    reader.readAsDataURL(file);
  });
}

async function classifyWithAI(base64, mediaType, learningExamples) {
  const categoryList = CATEGORIES.map((c) => c.key).join(", ");
  let learningBlock = "";
  if (learningExamples.length > 0) {
    const recent = learningExamples.slice(-8);
    learningBlock =
      "\n\nPast corrections from this user to weigh when similar items appear again:\n" +
      recent.map((e) => `- An item described as "${e.description}" was classified as ${e.wrongCategory}, but the correct category is ${e.correctCategory}.`).join("\n");
  }
  const systemPrompt = `You are the AI sorting engine inside RE-sort, an app that helps people sort household trash correctly. Look at the photographed item and classify it into exactly one of these categories: ${categoryList}.${learningBlock}

Respond with ONLY a JSON object, no markdown fences, no extra text, in exactly this shape:
{"category":"<one of the categories above, exact text>","confidence":<integer 0-100>,"itemDescription":"<3-6 word description of the item>","binGuidance":"<one short sentence telling the person how to dispose of it>"}`;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1000,
      system: systemPrompt,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
            { type: "text", text: "Classify this item and respond with the JSON object only." },
          ],
        },
      ],
    }),
  });

  if (!response.ok) throw new Error("Sorting engine request failed");
  const data = await response.json();
  const textBlock = (data.content || []).find((b) => b.type === "text");
  if (!textBlock) throw new Error("No response from sorting engine");
  const cleaned = textBlock.text.replace(/```json|```/g, "").trim();
  const parsed = JSON.parse(cleaned);
  const validCategory = CATEGORIES.some((c) => c.key === parsed.category);
  return {
    category: validCategory ? parsed.category : "Landfill",
    confidence: Math.max(0, Math.min(100, Number(parsed.confidence) || 0)),
    itemDescription: parsed.itemDescription || "Unidentified item",
    binGuidance: parsed.binGuidance || "When unsure, place in general waste.",
  };
}

function formatTimestamp(ts) {
  const d = new Date(ts);
  const now = new Date();
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return `Today · ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday · ${time}`;
  return `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })} · ${time}`;
}

function newId() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/* ---------------------------------------------------------------------
   Small presentational pieces
--------------------------------------------------------------------- */

function StatCard({ label, value, Icon }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-xl bg-neutral-900/60 px-3 py-3 ring-1 ring-white/5">
      <Icon className="h-4 w-4 text-neutral-500" />
      <div className="font-data text-lg font-semibold text-neutral-50">{value}</div>
      <div className="text-[11px] text-neutral-500">{label}</div>
    </div>
  );
}

function Toast({ message }) {
  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4">
      <div className="resort-animate-in pointer-events-auto rounded-full bg-neutral-800 px-4 py-2 text-sm text-neutral-100 shadow-lg ring-1 ring-white/10">
        {message}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------
   Main app
--------------------------------------------------------------------- */

export default function App() {
  const [page, setPage] = useState("sort");
  const [data, setData] = useState({ sorts: [], learningExamples: [] });
  const [loadingData, setLoadingData] = useState(true);

  const [status, setStatus] = useState("idle"); // idle | scanning | result | error
  const [capturedImage, setCapturedImage] = useState(null);
  const [capturedMeta, setCapturedMeta] = useState(null);
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");

  const [feedbackState, setFeedbackState] = useState(null); // pending | correcting | done
  const [correctionCategory, setCorrectionCategory] = useState("");
  const [correctionNotes, setCorrectionNotes] = useState("");

  const [toastMsg, setToastMsg] = useState("");
  const toastTimer = useRef(null);

  const cameraInputRef = useRef(null);
  const libraryInputRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get(STORAGE_KEY, false);
        if (res && res.value) {
          const parsed = JSON.parse(res.value);
          setData({ sorts: parsed.sorts || [], learningExamples: parsed.learningExamples || [] });
        }
      } catch (err) {
        // no saved data yet — start fresh
      } finally {
        setLoadingData(false);
      }
    })();
    return () => { if (toastTimer.current) clearTimeout(toastTimer.current); };
  }, []);

  function showToast(msg) {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(""), 3000);
  }

  async function persist(newData) {
    setData(newData);
    try {
      const res = await window.storage.set(STORAGE_KEY, JSON.stringify(newData), false);
      if (!res) showToast("Couldn't save — your data may not persist.");
    } catch (err) {
      showToast("Couldn't save — your data may not persist.");
    }
  }

  async function runClassification(base64, mediaType) {
    setStatus("scanning");
    setErrorMessage("");
    try {
      const outcome = await classifyWithAI(base64, mediaType, data.learningExamples);
      setResult(outcome);
      setStatus("result");
      setFeedbackState("pending");
    } catch (err) {
      setErrorMessage("Couldn't reach the sorting engine. Check your connection and try again.");
      setStatus("error");
    }
  }

  async function onFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setResult(null);
    setFeedbackState(null);
    try {
      const { dataUrl, base64, mediaType } = await resizeImage(file);
      setCapturedImage(dataUrl);
      setCapturedMeta({ base64, mediaType });
      await runClassification(base64, mediaType);
    } catch (err) {
      setErrorMessage("Couldn't read that photo. Try again.");
      setStatus("error");
    }
  }

  function retry() {
    if (!capturedMeta) { resetSort(); return; }
    runClassification(capturedMeta.base64, capturedMeta.mediaType);
  }

  function resetSort() {
    setCapturedImage(null);
    setCapturedMeta(null);
    setResult(null);
    setStatus("idle");
    setFeedbackState(null);
    setCorrectionCategory("");
    setCorrectionNotes("");
    setErrorMessage("");
  }

  async function submitFeedback(accurate) {
    if (!result) return;
    if (!accurate && !correctionCategory) return;
    const record = {
      id: newId(),
      timestamp: Date.now(),
      category: result.category,
      confidence: result.confidence,
      itemDescription: result.itemDescription,
      feedbackAccurate: accurate,
      correctedCategory: accurate ? null : correctionCategory,
    };
    const newSorts = [record, ...data.sorts].slice(0, 500);
    let newLearning = data.learningExamples;
    if (!accurate) {
      newLearning = [
        ...data.learningExamples,
        {
          description: result.itemDescription,
          wrongCategory: result.category,
          correctCategory: correctionCategory,
          notes: correctionNotes.trim(),
        },
      ].slice(-30);
    }
    await persist({ sorts: newSorts, learningExamples: newLearning });
    setFeedbackState("done");
    showToast(accurate ? "Thanks — glad we got it right." : "Got it — RE-sort will remember this.");
  }

  function skipFeedback() {
    if (!result) return;
    const record = {
      id: newId(),
      timestamp: Date.now(),
      category: result.category,
      confidence: result.confidence,
      itemDescription: result.itemDescription,
      feedbackAccurate: null,
      correctedCategory: null,
    };
    persist({ ...data, sorts: [record, ...data.sorts].slice(0, 500) });
    setFeedbackState("done");
  }

  const analytics = useMemo(() => {
    const sorts = data.sorts;
    const withFeedback = sorts.filter((s) => s.feedbackAccurate === true || s.feedbackAccurate === false);
    const accurateCount = sorts.filter((s) => s.feedbackAccurate === true).length;
    const accuracyPct = withFeedback.length > 0 ? Math.round((accurateCount / withFeedback.length) * 100) : null;

    const categoryCounts = {};
    CATEGORIES.forEach((c) => { categoryCounts[c.key] = 0; });
    sorts.forEach((s) => {
      const effective = s.feedbackAccurate === false && s.correctedCategory ? s.correctedCategory : s.category;
      if (categoryCounts[effective] !== undefined) categoryCounts[effective] += 1;
    });
    const pieData = CATEGORIES.map((c) => ({ name: c.key, value: categoryCounts[c.key], hex: c.hex })).filter((d) => d.value > 0);

    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      days.push(d);
    }
    const dailyData = days.map((d) => ({
      label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      count: sorts.filter((s) => new Date(s.timestamp).toDateString() === d.toDateString()).length,
    }));

    const pairCounts = {};
    data.learningExamples.forEach((e) => {
      const key = `${e.wrongCategory}|||${e.correctCategory}`;
      pairCounts[key] = (pairCounts[key] || 0) + 1;
    });
    const topCorrections = Object.entries(pairCounts)
      .map(([key, count]) => {
        const [wrong, correct] = key.split("|||");
        return { wrong, correct, count };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    return { total: sorts.length, accuracyPct, categoryCounts, pieData, dailyData, topCorrections };
  }, [data]);

  const tabs = [
    { key: "sort", label: "Sort", Icon: Camera },
    { key: "history", label: "History", Icon: History },
    { key: "analytics", label: "Analytics", Icon: BarChart3 },
  ];

  return (
    <div className="resort-root min-h-screen w-full bg-neutral-950 text-neutral-100">
      <style>{CSS}</style>
      <div className="mx-auto flex min-h-screen max-w-md flex-col">

        {/* Header */}
        <header className="border-b border-white/5 px-5 pb-4 pt-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700">
              <Recycle className="h-5 w-5 text-teal-100" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-semibold tracking-tight text-neutral-50">RE-sort</h1>
              <p className="truncate text-[10px] uppercase tracking-widest text-neutral-500">Reduce · Reuse · Recycle · RE-sort</p>
            </div>
            {data.learningExamples.length > 0 && (
              <div className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-indigo-950/50 px-2 py-1 text-[11px] text-indigo-300 ring-1 ring-indigo-800/60">
                <Brain className="h-3 w-3" />
                <span className="font-data">{data.learningExamples.length}</span>
              </div>
            )}
          </div>
        </header>

        {/* Main */}
        <main className="flex-1 px-5 py-5">

          {/* ---------------- SORT PAGE ---------------- */}
          {page === "sort" && (
            <div>
              {status === "idle" && (
                <div className="resort-animate-in">
                  <div className="flex flex-col items-center gap-3 pb-8 pt-8 text-center">
                    <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-teal-950/60 ring-1 ring-teal-800">
                      <Camera className="h-9 w-9 text-teal-300" />
                    </div>
                    <h2 className="font-display text-2xl font-semibold text-neutral-50">Point, snap, sort.</h2>
                    <p className="max-w-[26ch] text-sm text-neutral-400">Take a photo or choose one from your library — RE-sort tells you where it goes.</p>
                  </div>
                  <div className="flex flex-col gap-3">
                    <button
                      onClick={() => cameraInputRef.current?.click()}
                      className="flex items-center gap-3 rounded-2xl bg-teal-700 px-5 py-4 text-left transition-colors hover:bg-teal-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
                    >
                      <Camera className="h-6 w-6 shrink-0 text-teal-100" />
                      <div>
                        <div className="font-medium text-teal-50">Take photo</div>
                        <div className="text-xs text-teal-200/70">Instant camera capture</div>
                      </div>
                    </button>
                    <button
                      onClick={() => libraryInputRef.current?.click()}
                      className="flex items-center gap-3 rounded-2xl bg-teal-900/60 px-5 py-4 text-left ring-1 ring-teal-800 transition-colors hover:bg-teal-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
                    >
                      <Images className="h-6 w-6 shrink-0 text-teal-200" />
                      <div>
                        <div className="font-medium text-teal-50">Choose from library</div>
                        <div className="text-xs text-teal-200/70">Select saved photos</div>
                      </div>
                    </button>
                  </div>
                  <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
                  <input ref={libraryInputRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
                </div>
              )}

              {status === "scanning" && (
                <div className="resort-animate-in flex flex-col items-center gap-5 py-10">
                  <div className="relative">
                    <img src={capturedImage} alt="Captured item" className="h-48 w-48 rounded-2xl object-cover ring-1 ring-white/10" />
                    <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-indigo-950/50">
                      <div className="h-12 w-12 animate-spin rounded-full border-2 border-indigo-300/30 border-t-indigo-300" />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-indigo-300">
                    <Sparkles className="h-4 w-4" />
                    <span className="text-sm font-medium">AI sorting engine is classifying…</span>
                  </div>
                  {data.learningExamples.length > 0 && (
                    <p className="text-xs text-neutral-500">Checking against {data.learningExamples.length} past correction{data.learningExamples.length === 1 ? "" : "s"}</p>
                  )}
                </div>
              )}

              {status === "error" && (
                <div className="resort-animate-in flex flex-col items-center gap-4 py-12 text-center">
                  <XCircle className="h-8 w-8 text-red-400" />
                  <p className="max-w-[28ch] text-sm text-neutral-300">{errorMessage}</p>
                  <div className="flex gap-2">
                    <button onClick={retry} className="rounded-full bg-teal-700 px-4 py-2 text-sm font-medium text-teal-50 hover:bg-teal-600">Try again</button>
                    <button onClick={resetSort} className="rounded-full bg-neutral-800 px-4 py-2 text-sm font-medium text-neutral-300 hover:bg-neutral-700">Start over</button>
                  </div>
                </div>
              )}

              {status === "result" && result && (() => {
                const cat = getCategory(result.category);
                const Icon = cat.icon;
                return (
                  <div className="resort-animate-in">
                    <div className="flex flex-col items-center gap-4">
                      <img src={capturedImage} alt="Captured item" className="h-32 w-32 rounded-2xl object-cover ring-1 ring-white/10" />

                      {/* Result card */}
                      <div className="w-full rounded-2xl bg-indigo-950/30 p-4 ring-1 ring-indigo-800/50">
                        <div className="flex items-center gap-1.5 text-indigo-300">
                          <Sparkles className="h-3.5 w-3.5" />
                          <span className="text-[11px] font-medium uppercase tracking-wide">AI sorting engine</span>
                        </div>
                        <div className="mt-2 flex items-center gap-3">
                          <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${cat.chipBg}`}>
                            <Icon className={`h-5 w-5 ${cat.text}`} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-lg font-semibold text-neutral-50">{cat.key}</div>
                            <div className="truncate text-xs text-neutral-400">{result.itemDescription}</div>
                          </div>
                        </div>
                        <div className="mt-3">
                          <div className="mb-1 flex items-center justify-between text-[11px] text-neutral-500">
                            <span>Confidence</span>
                            <span className="font-data">{result.confidence}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div className="h-full rounded-full" style={{ width: `${result.confidence}%`, backgroundColor: cat.hex }} />
                          </div>
                        </div>
                        <p className="mt-3 text-sm text-neutral-200">{result.binGuidance}</p>
                      </div>

                      {/* Bin rail — signature element */}
                      <div className="flex w-full justify-between gap-1">
                        {CATEGORIES.map((c) => {
                          const CIcon = c.icon;
                          const active = c.key === cat.key;
                          return (
                            <div
                              key={c.key}
                              className={`flex h-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg transition-all duration-500 ${c.chipBg} ${active ? `scale-110 opacity-100 ring-2 ${c.ring}` : "opacity-35"}`}
                              title={c.key}
                            >
                              <CIcon className={`h-4 w-4 ${c.text}`} />
                            </div>
                          );
                        })}
                      </div>

                      {/* Feedback */}
                      {feedbackState === "pending" && (
                        <div className="w-full rounded-2xl bg-neutral-900/60 p-4 ring-1 ring-white/5">
                          <p className="mb-3 text-center text-sm font-medium text-neutral-200">Is this correct?</p>
                          <div className="flex gap-2">
                            <button onClick={() => submitFeedback(true)} className="flex flex-1 items-center justify-center gap-2 rounded-full bg-teal-700 py-2.5 text-sm font-medium text-teal-50 hover:bg-teal-600">
                              <ThumbsUp className="h-4 w-4" /> Yes, correct
                            </button>
                            <button onClick={() => setFeedbackState("correcting")} className="flex flex-1 items-center justify-center gap-2 rounded-full bg-neutral-800 py-2.5 text-sm font-medium text-neutral-300 hover:bg-neutral-700">
                              <ThumbsDown className="h-4 w-4" /> No, fix it
                            </button>
                          </div>
                          <button onClick={skipFeedback} className="mt-2 w-full text-center text-xs text-neutral-600 hover:text-neutral-400">Skip feedback</button>
                        </div>
                      )}

                      {feedbackState === "correcting" && (
                        <div className="w-full rounded-2xl bg-neutral-900/60 p-4 ring-1 ring-white/5">
                          <p className="mb-3 text-sm font-medium text-neutral-200">What's the right category?</p>
                          <div className="grid grid-cols-2 gap-2">
                            {CATEGORIES.map((c) => {
                              const CIcon = c.icon;
                              const selected = correctionCategory === c.key;
                              return (
                                <button
                                  key={c.key}
                                  onClick={() => setCorrectionCategory(c.key)}
                                  className={`flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors ${selected ? `${c.chipBg} ring-1 ${c.ring} ${c.text}` : "bg-neutral-800/60 text-neutral-400 hover:bg-neutral-800"}`}
                                >
                                  <CIcon className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate">{c.key}</span>
                                </button>
                              );
                            })}
                          </div>
                          <textarea
                            value={correctionNotes}
                            onChange={(e) => setCorrectionNotes(e.target.value)}
                            placeholder="Anything else worth noting? (optional)"
                            rows={2}
                            className="mt-3 w-full resize-none rounded-xl bg-neutral-800/60 px-3 py-2 text-xs text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus-visible:ring-1 focus-visible:ring-teal-400"
                          />
                          <button
                            onClick={() => submitFeedback(false)}
                            disabled={!correctionCategory}
                            className="mt-3 w-full rounded-full bg-teal-700 py-2.5 text-sm font-medium text-teal-50 hover:bg-teal-600 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Send correction
                          </button>
                        </div>
                      )}

                      {feedbackState === "done" && (
                        <button onClick={resetSort} className="w-full rounded-full bg-teal-700 py-3 text-sm font-medium text-teal-50 hover:bg-teal-600">
                          Sort another item
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* ---------------- HISTORY PAGE ---------------- */}
          {page === "history" && (
            <div className="resort-animate-in">
              <h2 className="font-display mb-4 text-xl font-semibold text-neutral-50">History</h2>
              {loadingData ? (
                <p className="text-sm text-neutral-500">Loading…</p>
              ) : data.sorts.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-16 text-center">
                  <History className="h-7 w-7 text-neutral-700" />
                  <p className="text-sm text-neutral-500">No scans yet. Sort your first item to start your history.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {data.sorts.map((s) => {
                    const cat = getCategory(s.category);
                    const Icon = cat.icon;
                    return (
                      <div key={s.id} className="flex items-center gap-3 rounded-xl bg-neutral-900/60 px-3 py-2.5 ring-1 ring-white/5">
                        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${cat.chipBg}`}>
                          <Icon className={`h-4 w-4 ${cat.text}`} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-neutral-100">{s.itemDescription}</div>
                          <div className="truncate text-xs text-neutral-500">{formatTimestamp(s.timestamp)} · {cat.key}</div>
                        </div>
                        {s.feedbackAccurate === true && <Check className="h-4 w-4 shrink-0 text-teal-400" />}
                        {s.feedbackAccurate === false && <div className="shrink-0 text-[11px] text-indigo-300">→ {s.correctedCategory}</div>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ---------------- ANALYTICS PAGE ---------------- */}
          {page === "analytics" && (
            <div className="resort-animate-in">
              <h2 className="font-display mb-4 text-xl font-semibold text-neutral-50">Analytics</h2>
              {loadingData ? (
                <p className="text-sm text-neutral-500">Loading…</p>
              ) : analytics.total === 0 ? (
                <div className="flex flex-col items-center gap-2 py-16 text-center">
                  <BarChart3 className="h-7 w-7 text-neutral-700" />
                  <p className="text-sm text-neutral-500">Sort a few items to see your stats.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-5">
                  <div className="grid grid-cols-3 gap-3">
                    <StatCard label="Total sorts" value={analytics.total} Icon={Recycle} />
                    <StatCard label="Accuracy" value={analytics.accuracyPct !== null ? `${analytics.accuracyPct}%` : "—"} Icon={ThumbsUp} />
                    <StatCard label="Learned" value={data.learningExamples.length} Icon={Brain} />
                  </div>

                  <div className="rounded-2xl bg-neutral-900/60 p-4 ring-1 ring-white/5">
                    <p className="mb-2 text-sm font-medium text-neutral-300">Sorted by material</p>
                    <div style={{ width: "100%", height: 200 }}>
                      <ResponsiveContainer>
                        <PieChart>
                          <Pie data={analytics.pieData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2} stroke="none">
                            {analytics.pieData.map((d) => <Cell key={d.name} fill={d.hex} />)}
                          </Pie>
                          <Tooltip contentStyle={{ backgroundColor: "#1c1c1e", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 12 }} itemStyle={{ color: "#e5e5e5" }} labelStyle={{ color: "#a3a3a3" }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
                      {CATEGORIES.map((c) => (
                        <div key={c.key} className="flex items-center gap-1.5 text-xs text-neutral-400">
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c.hex }} />
                          <span className="truncate">{c.key}</span>
                          <span className="font-data ml-auto text-neutral-500">{analytics.categoryCounts[c.key]}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-neutral-900/60 p-4 ring-1 ring-white/5">
                    <p className="mb-2 text-sm font-medium text-neutral-300">Activity, last 14 days</p>
                    <div style={{ width: "100%", height: 160 }}>
                      <ResponsiveContainer>
                        <BarChart data={analytics.dailyData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                          <XAxis dataKey="label" tick={{ fontSize: 9, fill: "#737373" }} interval={2} axisLine={false} tickLine={false} />
                          <YAxis allowDecimals={false} width={20} tick={{ fontSize: 10, fill: "#737373" }} axisLine={false} tickLine={false} />
                          <Tooltip contentStyle={{ backgroundColor: "#1c1c1e", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 12 }} itemStyle={{ color: "#e5e5e5" }} labelStyle={{ color: "#a3a3a3" }} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                          <Bar dataKey="count" fill="#2dd4bf" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-neutral-900/60 p-4 ring-1 ring-white/5">
                    <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-neutral-300">
                      <Brain className="h-3.5 w-3.5 text-indigo-300" /> What RE-sort has learned
                    </p>
                    {analytics.topCorrections.length === 0 ? (
                      <p className="text-xs text-neutral-500">No corrections yet — RE-sort is starting from a clean slate.</p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {analytics.topCorrections.map((t) => (
                          <div key={`${t.wrong}-${t.correct}`} className="flex items-center justify-between text-xs">
                            <span className="text-neutral-400">{t.wrong} <span className="text-indigo-300">→</span> {t.correct}</span>
                            <span className="font-data text-neutral-500">×{t.count}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </main>

        {/* Tab bar */}
        <nav className="sticky bottom-0 border-t border-white/10 bg-neutral-950/95 px-2 py-2 backdrop-blur">
          <div className="grid grid-cols-3 gap-1">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setPage(tab.key)}
                className={`flex flex-col items-center gap-1 rounded-xl py-2 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-400 ${page === tab.key ? "bg-teal-950/40 text-teal-300" : "text-neutral-500 hover:text-neutral-300"}`}
              >
                <tab.Icon className="h-5 w-5" />
                {tab.label}
              </button>
            ))}
          </div>
        </nav>
      </div>

      <Toast message={toastMsg} />
    </div>
  );
}
