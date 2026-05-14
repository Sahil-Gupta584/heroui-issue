import type { CallAnalysis } from "@/lib/dynamodb";
import { Button, DrawerBody, DrawerContent, DrawerHeader } from "@heroui/react";
import { useEffect, useState, type ReactNode } from "react";
import { Chip } from "./Chip";
import {
  CheckCircle2,
  ChevronDown,
  Download,
  Loader2,
  XCircle,
} from "lucide-react";
import { formatJoinDate } from "@/lib/utils";
import CallRemarks from "./CallRemarks";

interface TranscriptEntry {
  speaker_id?: string;
  start: number;
  end: number;
  transcript: string;
}

interface CallDetail {
  call: {
    call_id: number;
    status: string;
    created_at: string;
    agent: { name: string | null; email: string };
  };
  transcript: { diarized?: boolean; entries: TranscriptEntry[] } | null;
  analysis: { call_id: string; analysis: CallAnalysis } | null;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// Assign a stable color index to each unique speaker
const SPEAKER_STYLES = [
  { bg: "bg-indigo-100", text: "text-indigo-800", label: "bg-indigo-200" },
  { bg: "bg-slate-100", text: "text-slate-800", label: "bg-slate-200" },
  { bg: "bg-purple-100", text: "text-purple-800", label: "bg-purple-200" },
  { bg: "bg-teal-100", text: "text-teal-800", label: "bg-teal-200" },
];

const PHASE_STYLES = {
  opening: {
    bg: "bg-blue-50",
    border: "border-blue-200",
    text: "text-blue-700",
  },
  middle: {
    bg: "bg-gray-50",
    border: "border-gray-200",
    text: "text-gray-600",
  },
  closing: {
    bg: "bg-emerald-50",
    border: "border-emerald-200",
    text: "text-emerald-700",
  },
};

function sentimentLabel(score: number): string {
  if (score >= 0.4) return "Positive";
  if (score >= 0.1) return "Slightly Positive";
  if (score > -0.1) return "Neutral";
  if (score > -0.4) return "Slightly Negative";
  return "Negative";
}

function gradeColor(grade: string): string {
  switch (grade) {
    case "excellent":
      return "text-emerald-600";
    case "good":
      return "text-green-600";
    case "fair":
      return "text-yellow-600";
    default:
      return "text-red-600";
  }
}

type CustomerQuestion = CallAnalysis["customer_questions"]["questions"][number];

const QUESTION_INACCURACY_MARKERS = [
  /\bThe correct\b/i,
  /\bPer the knowledge base\b/i,
  /\bAccording to the knowledge base\b/i,
  /\bThe knowledge base\b/i,
  /\bHowever,\b/i,
  /\bBut the correct\b/i,
  /\bThis was (?:incorrect|inaccurate)\b/i,
  /\bThis is (?:incorrect|inaccurate)\b/i,
];

function cleanQuestionText(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length > 0 ? text : null;
}

function getQuestionAccuracyState(question: CustomerQuestion) {
  if (!question.answered) return null;
  if (question.accurate === "unverifiable") return "unverifiable" as const;
  if (question.accurate === false || question.accurate === "false") {
    return "inaccurate" as const;
  }
  return "accurate" as const;
}

function getQuestionAccuracyMeta(question: CustomerQuestion) {
  const state = getQuestionAccuracyState(question);
  switch (state) {
    case "accurate":
      return {
        label: "Accurate",
        tone: "text-emerald-700 bg-emerald-50 border-emerald-100",
      };
    case "inaccurate":
      return {
        label: "Inaccurate",
        tone: "text-red-700 bg-red-50 border-red-100",
      };
    case "unverifiable":
      return {
        label: "Unverifiable",
        tone: "text-amber-700 bg-amber-50 border-amber-100",
      };
    default:
      return null;
  }
}

function getQuestionDisplayDetails(question: CustomerQuestion) {
  const agentResponseSummary = cleanQuestionText(
    question.agent_response_summary,
  );
  const explicitInaccuracySummary = cleanQuestionText(
    question.inaccuracy_summary,
  );

  if (explicitInaccuracySummary) {
    return {
      responseSummary: agentResponseSummary,
      inaccuracySummary: explicitInaccuracySummary,
    };
  }

  if (
    getQuestionAccuracyState(question) !== "inaccurate" ||
    !agentResponseSummary
  ) {
    return {
      responseSummary: agentResponseSummary,
      inaccuracySummary: null,
    };
  }

  for (const marker of QUESTION_INACCURACY_MARKERS) {
    const match = marker.exec(agentResponseSummary);
    if (!match || match.index <= 0) continue;

    const responseSummary = agentResponseSummary.slice(0, match.index).trim();
    const inaccuracySummary = agentResponseSummary.slice(match.index).trim();

    return {
      responseSummary: responseSummary || agentResponseSummary,
      inaccuracySummary: inaccuracySummary || null,
    };
  }

  return {
    responseSummary: agentResponseSummary,
    inaccuracySummary: null,
  };
}

function AnalysisSection({
  title,
  badge,
  experimental,
  defaultOpen = false,
  children,
}: {
  title: string;
  badge?: ReactNode;
  experimental?: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-[#e8ecf1] rounded-xl overflow-hidden bg-white">
      <button
        className="w-full flex items-center justify-between px-4 py-3 text-left"
        onClick={() => setOpen((o) => !o)}
      >
        <span className="flex items-center gap-2">
          <span className="text-xs font-semibold text-gray-700">{title}</span>
          {experimental && (
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-purple-50 text-purple-600 border border-purple-200">
              experimental
            </span>
          )}
          {badge}
        </span>
        <ChevronDown
          size={14}
          className={`text-gray-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}

async function exportCallPDF(detail: CallDetail) {
  const { default: jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });

  const PW = 210,
    PH = 297,
    M = 14,
    CW = PW - M * 2;
  let y = M;

  type RGB = [number, number, number];

  const C = {
    headerBg: [15, 23, 42] as RGB,
    white: [255, 255, 255] as RGB,
    muted: [148, 163, 184] as RGB,
    slate50: [248, 250, 252] as RGB,
    slate200: [226, 232, 240] as RGB,
    slate500: [100, 116, 139] as RGB,
    slate700: [51, 65, 85] as RGB,
    emerald600: [5, 150, 105] as RGB,
    green600: [22, 163, 74] as RGB,
    yellow600: [202, 138, 4] as RGB,
    red600: [220, 38, 38] as RGB,
    red50: [255, 241, 242] as RGB,
    red200: [254, 202, 202] as RGB,
    blue600: [37, 99, 235] as RGB,
    blue50: [239, 246, 255] as RGB,
    blue200: [191, 219, 254] as RGB,
    indigo600: [79, 70, 229] as RGB,
    indigo100: [224, 231, 255] as RGB,
    purple600: [147, 51, 234] as RGB,
    teal600: [13, 148, 136] as RGB,
    gray50: [249, 250, 251] as RGB,
    gray200: [229, 231, 235] as RGB,
    gray600: [75, 85, 99] as RGB,
    emerald50: [236, 253, 245] as RGB,
    emerald200: [167, 243, 208] as RGB,
  };

  const SPEAKER_ACCENT: RGB[] = [
    C.indigo600,
    C.slate500,
    C.purple600,
    C.teal600,
  ];
  const SPEAKER_BG: RGB[] = [
    C.indigo100,
    [226, 232, 240] as RGB,
    [243, 232, 255] as RGB,
    [204, 251, 241] as RGB,
  ];

  const PHASE_CONF = {
    opening: {
      bg: C.blue50,
      brd: C.blue200,
      text: C.blue600,
      label: "Opening",
    },
    middle: { bg: C.gray50, brd: C.gray200, text: C.gray600, label: "Middle" },
    closing: {
      bg: C.emerald50,
      brd: C.emerald200,
      text: C.emerald600,
      label: "Closing",
    },
  };

  const gradeColor = (g: string): RGB =>
    g === "excellent"
      ? C.emerald600
      : g === "good"
        ? C.green600
        : g === "fair"
          ? C.yellow600
          : C.red600;

  // Line height (mm) for a given font size (pt)
  const lh = (size: number) => size * 0.41;

  const guard = (need: number) => {
    if (y + need > PH - M) {
      doc.addPage();
      y = M;
    }
  };

  const measureText = (text: string, maxW: number, size: number): number => {
    doc.setFontSize(size);
    return doc.splitTextToSize(text, maxW).length * lh(size);
  };

  const drawText = (
    text: string,
    x: number,
    ty: number,
    size: number,
    bold = false,
    color: RGB = C.slate700,
    maxW?: number,
    align?: "right" | "center",
  ): number => {
    doc.setFontSize(size);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setTextColor(...color);
    if (maxW) {
      const lines = doc.splitTextToSize(text, maxW);
      doc.text(lines, x, ty, align ? { align } : undefined);
      return lines.length * lh(size);
    }
    doc.text(text, x, ty, align ? { align } : undefined);
    return lh(size);
  };

  // Draw a styled card with optional left accent bar
  const drawCard = (
    height: number,
    render: (ix: number, iy: number, iw: number) => void,
    bg: RGB = C.slate50,
    brd: RGB = C.slate200,
    accent?: RGB,
  ) => {
    guard(height);
    doc.setFillColor(...bg);
    doc.setDrawColor(...brd);
    doc.setLineWidth(0.2);
    doc.roundedRect(M, y, CW, height, 2, 2, "FD");
    if (accent) {
      doc.setFillColor(...accent);
      doc.roundedRect(M, y, 1.8, height, 0.9, 0.9, "F");
    }
    render(M + (accent ? 6.5 : 4), y + 4, CW - (accent ? 10.5 : 8));
    y += height + 3;
  };

  const call = detail.call;
  const analysis = detail.analysis?.analysis ?? null;
  const transcript = detail.transcript;
  const entries = transcript?.entries ?? [];

  // ── Header ───────────────────────────────────────────────
  doc.setFillColor(...C.headerBg);
  doc.rect(0, 0, PW, 26, "F");
  drawText(`Call #${call.call_id}`, M, 11, 16, true, C.white);
  drawText(
    `${call.agent.name ?? call.agent.email}  ·  ${formatJoinDate(call.created_at)}`,
    M,
    19,
    8.5,
    false,
    C.muted,
  );

  const statusText =
    call.status === "completed" ? "Completed" : "Review Pending";
  const statusColor: RGB =
    call.status === "completed" ? C.emerald600 : C.red600;
  const badgeW = statusText.length * 1.85;
  doc.setFillColor(...statusColor);
  doc.roundedRect(PW - M - badgeW, 13, badgeW, 7, 1.5, 1.5, "F");
  drawText(
    statusText,
    PW - M - badgeW / 2,
    18,
    7,
    true,
    C.white,
    undefined,
    "center",
  );

  drawText(
    `Generated ${new Date().toLocaleString()}`,
    PW - M,
    24,
    6.5,
    false,
    C.slate500,
    undefined,
    "right",
  );
  y = 32;

  // ── Analysis ─────────────────────────────────────────────
  if (analysis) {
    doc.setFontSize(7);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...C.slate500);
    doc.text("ANALYSIS", M, y);
    y += 5;

    // Quality Score
    const qs = analysis.quality_score_report;
    const breakdown = Object.entries(qs.quality_score_breakdown);
    const qColor = gradeColor(qs.quality_grade);
    const QS_H = 14 + 3 + breakdown.length * 5.5 + 8;
    drawCard(
      QS_H,
      (ix, iy, iw) => {
        drawText("Quality Score", ix, iy, 7, true, C.slate500);
        drawText(String(qs.quality_score), ix, iy + 11, 22, true, qColor);
        const scoreDigits = String(qs.quality_score).length;
        drawText(
          qs.quality_grade.charAt(0).toUpperCase() + qs.quality_grade.slice(1),
          ix + scoreDigits * 4.8 + 1.5,
          iy + 8,
          10,
          true,
          qColor,
        );
        doc.setDrawColor(...C.slate200);
        doc.setLineWidth(0.2);
        doc.line(ix, iy + 14, ix + iw, iy + 14);
        breakdown.forEach(([k, v], i) => {
          const rowY = iy + 18 + i * 5.5;
          drawText(
            k.replace(/_/g, " "),
            ix,
            rowY,
            8,
            false,
            C.slate500,
            iw * 0.75,
          );
          drawText(
            String(v),
            ix + iw,
            rowY,
            8,
            true,
            C.slate700,
            undefined,
            "right",
          );
        });
      },
      C.slate50,
      C.slate200,
      qColor,
    );

    // Red Flags
    if (analysis.red_flags.any_red_flag_triggered) {
      const flags = Object.entries(analysis.red_flags).filter(
        ([k, v]) => k !== "any_red_flag_triggered" && v === true,
      );
      const RF_H = lh(7) + 3 + flags.length * 5.5 + 8;
      drawCard(
        RF_H,
        (ix, iy, iw) => {
          drawText("Red Flags", ix, iy, 7, true, C.red600);
          flags.forEach(([k], i) => {
            drawText(
              `· ${k.replace(/_/g, " ")}`,
              ix,
              iy + 6 + i * 5.5,
              8.5,
              false,
              C.red600,
              iw,
            );
          });
        },
        C.red50,
        C.red200,
        C.red600,
      );
    }

    // Sentiment
    const sa = analysis.sentiment_analysis;
    const summaryWrapped = doc.splitTextToSize(
      sa.sentiment_summary,
      CW - 14,
    ).length;
    const SENT_H =
      lh(7) +
      3 +
      summaryWrapped * lh(8.5) +
      4 +
      3 * 5.5 +
      (sa.frustration_detected ? 5.5 : 0) +
      8;
    drawCard(
      SENT_H,
      (ix, iy, iw) => {
        drawText("Sentiment", ix, iy, 7, true, C.slate500);
        const sh = drawText(
          sa.sentiment_summary,
          ix,
          iy + 6,
          8.5,
          false,
          C.slate700,
          iw,
        );
        const phasesY = iy + 6 + sh + 4;
        (["opening", "middle", "closing"] as const).forEach((phase, pi) => {
          const p = sa.phases[phase];
          const pc = PHASE_CONF[phase];
          const rowY = phasesY + pi * 5.5;
          drawText(
            phase.charAt(0).toUpperCase() + phase.slice(1),
            ix,
            rowY,
            8,
            true,
            pc.text,
          );
          drawText(
            sentimentLabel(p.sentiment_score),
            ix + iw,
            rowY,
            8,
            false,
            C.slate700,
            undefined,
            "right",
          );
        });
        if (sa.frustration_detected) {
          drawText(
            "⚠ Frustration detected",
            ix,
            phasesY + 3 * 5.5 + 2,
            8,
            false,
            C.red600,
          );
        }
      },
      C.slate50,
      C.slate200,
      C.blue600,
    );

    // Customer Questions
    const cq = analysis.customer_questions;
    const questions = cq.questions ?? [];
    const answeredCount = questions.filter((q) => q.answered).length;
    const inaccurateCount = questions.filter(
      (q) => getQuestionAccuracyState(q) === "inaccurate",
    ).length;
    let QQ_H = lh(7) + 5 + 8;
    questions.forEach((q) => {
      const details = getQuestionDisplayDetails(q);
      QQ_H += lh(7.5);
      QQ_H += measureText(q.summary, CW - 22, 8.5) + 2;
      if (details.responseSummary) {
        QQ_H +=
          measureText(
            `Agent response: ${details.responseSummary}`,
            CW - 22,
            7.5,
          ) + 2;
      }
      if (details.inaccuracySummary) {
        QQ_H +=
          measureText(
            `Inaccuracy: ${details.inaccuracySummary}`,
            CW - 22,
            7.5,
          ) + 2;
      }
      QQ_H += 3;
    });
    drawCard(
      QQ_H,
      (ix, iy, iw) => {
        drawText("Customer Questions", ix, iy, 7, true, C.slate500);
        drawText(
          inaccurateCount > 0
            ? `${answeredCount}/${cq.total_questions_asked} answered · ${inaccurateCount} inaccurate`
            : `${answeredCount}/${cq.total_questions_asked} answered`,
          ix + iw,
          iy,
          7,
          true,
          C.slate700,
          undefined,
          "right",
        );
        let qy = iy + 6;
        questions.forEach((q) => {
          const col: RGB = q.answered ? C.emerald600 : C.red600;
          const accuracyState = getQuestionAccuracyState(q);
          const details = getQuestionDisplayDetails(q);
          const statusParts = [q.answered ? "Answered" : "Unanswered"];
          if (accuracyState === "accurate") statusParts.push("Accurate");
          if (accuracyState === "inaccurate") statusParts.push("Inaccurate");
          if (accuracyState === "unverifiable")
            statusParts.push("Unverifiable");

          drawText(q.answered ? "✓" : "✗", ix, qy, 9, true, col);
          const statusHeight = drawText(
            `Q${q.question_number} · ${statusParts.join(" · ")}`,
            ix + 6,
            qy,
            7.5,
            true,
            accuracyState === "inaccurate" ? C.red600 : C.slate500,
            iw - 6,
          );
          qy += statusHeight + 1;
          const qh = drawText(
            q.summary,
            ix + 6,
            qy,
            8.5,
            false,
            C.slate700,
            iw - 6,
          );
          qy += qh + 2;
          if (details.responseSummary) {
            const responseHeight = drawText(
              `Agent response: ${details.responseSummary}`,
              ix + 6,
              qy,
              7.5,
              false,
              C.slate500,
              iw - 6,
            );
            qy += responseHeight + 2;
          }
          if (details.inaccuracySummary) {
            const inaccuracyHeight = drawText(
              `Inaccuracy: ${details.inaccuracySummary}`,
              ix + 6,
              qy,
              7.5,
              false,
              C.red600,
              iw - 6,
            );
            qy += inaccuracyHeight + 2;
          }
          qy += 1;
        });
      },
      C.slate50,
      C.slate200,
      C.indigo600,
    );

    // SOP Compliance
    const sop = analysis.sop_compliance;
    const failedSops = Object.entries(sop).filter(
      ([k, v]) => k !== "sop_overall_passed" && v === false,
    );
    const sopColor: RGB = sop.sop_overall_passed ? C.emerald600 : C.red600;
    const SOP_H = lh(7) + 5 + failedSops.length * 5.5 + 8;
    drawCard(
      SOP_H,
      (ix, iy, iw) => {
        drawText("SOP Compliance", ix, iy, 7, true, C.slate500);
        drawText(
          sop.sop_overall_passed ? "✓ Passed" : "✗ Failed",
          ix + iw,
          iy,
          8,
          true,
          sopColor,
          undefined,
          "right",
        );
        failedSops.forEach(([k], i) => {
          drawText(
            `· ${k.replace(/_/g, " ")}`,
            ix,
            iy + 6 + i * 5.5,
            8.5,
            false,
            C.red600,
            iw,
          );
        });
      },
      sop.sop_overall_passed ? C.slate50 : C.red50,
      sop.sop_overall_passed ? C.slate200 : C.red200,
      sopColor,
    );

    // Issue Resolution
    if (analysis?.issue_resolution && false) {
      const ir = analysis!.issue_resolution!;
      const unresolved = ir.unresolved_items ?? [];
      const resolvedLabel =
        ir.issue_resolved === true
          ? "✓ Resolved"
          : ir.issue_resolved === "partially"
            ? "~ Partially Resolved"
            : "✗ Unresolved";
      const resolvedColor: RGB =
        ir.issue_resolved === true
          ? C.emerald600
          : ir.issue_resolved === "partially"
            ? C.yellow600
            : C.red600;
      const summaryH = measureText(ir.resolution_summary, CW - 14, 8.5);
      const IR_H = lh(7) + 5 + summaryH + 3 + unresolved.length * 5.5 + 8;
      drawCard(
        IR_H,
        (ix, iy, iw) => {
          drawText("Issue Resolution", ix, iy, 7, true, C.slate500);
          drawText(
            resolvedLabel,
            ix + iw,
            iy,
            8,
            true,
            resolvedColor,
            undefined,
            "right",
          );
          const sh = drawText(
            ir.resolution_summary,
            ix,
            iy + 6,
            8.5,
            false,
            C.slate700,
            iw,
          );
          unresolved.forEach((item, i) => {
            drawText(
              `· ${item}`,
              ix,
              iy + 6 + sh + 3 + i * 5.5,
              8.5,
              false,
              C.red600,
              iw,
            );
          });
        },
        C.slate50,
        C.slate200,
        resolvedColor,
      );
    }
  }

  // ── Transcript ───────────────────────────────────────────
  if (entries.length > 0) {
    doc.addPage();
    y = M;

    doc.setFillColor(...C.headerBg);
    doc.rect(0, 0, PW, 18, "F");
    drawText("Transcript", M, 11, 14, true, C.white);
    drawText(
      `Call #${call.call_id}`,
      PW - M,
      11,
      8.5,
      false,
      C.muted,
      undefined,
      "right",
    );
    y = 24;

    const isDiarized =
      transcript?.diarized !== false &&
      entries.some((e) => e.speaker_id != null);
    const speakerMap: Record<string, number> = {};
    if (isDiarized) {
      entries.forEach((e) => {
        const sid = e.speaker_id!;
        if (!(sid in speakerMap))
          speakerMap[sid] = Object.keys(speakerMap).length;
      });
    }

    const third = Math.ceil(entries.length / 3);
    const phaseNames = ["opening", "middle", "closing"] as const;
    const CHIP_W = 16;

    entries.forEach((entry, i) => {
      const phaseIdx = Math.min(Math.floor(i / third), 2);
      const prevPhase = i > 0 ? Math.min(Math.floor((i - 1) / third), 2) : -1;
      const phaseName = phaseNames[phaseIdx];
      const pc = PHASE_CONF[phaseName];

      // Phase divider band
      if (phaseIdx !== prevPhase) {
        guard(10);
        doc.setFillColor(...pc.bg);
        doc.setDrawColor(...pc.brd);
        doc.setLineWidth(0.2);
        doc.roundedRect(M, y, CW, 7, 1, 1, "FD");
        drawText(pc.label.toUpperCase(), M + 4, y + 5, 7, true, pc.text);
        const phaseData = analysis?.sentiment_analysis?.phases?.[phaseName];
        if (phaseData) {
          const sign = phaseData.sentiment_score > 0 ? "+" : "";
          drawText(
            `${sentimentLabel(phaseData.sentiment_score)} (${sign}${phaseData.sentiment_score.toFixed(2)})`,
            PW - M - 2,
            y + 5,
            7,
            false,
            pc.text,
            undefined,
            "right",
          );
        }
        y += 10;
      }

      if (isDiarized) {
        // Speaker color
        const spIdx =
          (speakerMap[entry.speaker_id!] ?? 0) % SPEAKER_ACCENT.length;
        const spAccent = SPEAKER_ACCENT[spIdx];
        const spBg = SPEAKER_BG[spIdx];

        // Measure entry height
        const TEXT_W = CW - CHIP_W - 18;
        doc.setFontSize(8.5);
        const textLines = doc.splitTextToSize(entry.transcript, TEXT_W);
        const VPAD = 3.5;
        const entryH = Math.max(VPAD * 2 + textLines.length * lh(8.5), 12);

        guard(entryH);

        // Entry bubble
        doc.setFillColor(...spBg);
        doc.setDrawColor(...C.slate200);
        doc.setLineWidth(0.15);
        doc.roundedRect(M, y, CW, entryH, 1.5, 1.5, "FD");
        doc.setFillColor(...spAccent);
        doc.roundedRect(M, y, 1.8, entryH, 0.9, 0.9, "F");

        // Speaker chip
        doc.setFillColor(...spAccent);
        doc.roundedRect(M + 4, y + VPAD - 0.5, CHIP_W, 5, 1, 1, "F");
        drawText(
          entry.speaker_id!,
          M + 4 + CHIP_W / 2,
          y + VPAD + 2.8,
          6.5,
          true,
          C.white,
          undefined,
          "center",
        );

        // Transcript text
        drawText(
          entry.transcript,
          M + 4 + CHIP_W + 2,
          y + VPAD + lh(8.5),
          8.5,
          false,
          C.slate700,
          TEXT_W,
        );

        // Timestamp
        drawText(
          formatTime(entry.start),
          PW - M - 1,
          y + VPAD + lh(7),
          7,
          false,
          C.slate500,
          undefined,
          "right",
        );

        y += entryH + 2;
      } else {
        // Non-diarized: plain text block, no speaker chip
        const TEXT_W = CW - 8;
        doc.setFontSize(8.5);
        const textLines = doc.splitTextToSize(entry.transcript, TEXT_W);
        const VPAD = 3.5;
        const entryH = Math.max(VPAD * 2 + textLines.length * lh(8.5), 12);

        guard(entryH);

        doc.setFillColor(...C.slate50);
        doc.setDrawColor(...C.slate200);
        doc.setLineWidth(0.15);
        doc.roundedRect(M, y, CW, entryH, 1.5, 1.5, "FD");

        drawText(
          entry.transcript,
          M + 4,
          y + VPAD + lh(8.5),
          8.5,
          false,
          C.slate700,
          TEXT_W,
        );

        y += entryH + 2;
      }
    });
  }

  doc.save(
    `call-${call.call_id}-${formatJoinDate(call.created_at).replace(/\s/g, "-")}.pdf`,
  );
}

export function CallDetailDrawer({
  callId,
  onClose: _onClose,
}: {
  callId: number;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<CallDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setLoading(true);
    setDetail(null);
    fetch(`/api/calls/${callId}`)
      .then((r) => r.json())
      .then(setDetail)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [callId]);

  const entries = detail?.transcript?.entries ?? [];
  const isDiarized =
    detail?.transcript?.diarized !== false &&
    entries.some((e) => e.speaker_id != null);
  const analysis = detail?.analysis?.analysis ?? null;

  // Assign speaker styles by first-seen order (diarized only)
  const speakerMap: Record<string, number> = {};
  if (isDiarized) {
    entries.forEach((e) => {
      const sid = e.speaker_id!;
      if (!(sid in speakerMap)) {
        speakerMap[sid] = Object.keys(speakerMap).length;
      }
    });
  }

  // Divide entries into 3 phase buckets
  const third = Math.ceil(entries.length / 3);
  const phaseNames = ["opening", "middle", "closing"] as const;

  return (
    <DrawerContent className="max-w-none w-full h-full bg-white overflow-hidden">
      <DrawerHeader className="border-b border-[#e8ecf1] bg-white px-6 py-4">
        {detail ? (
          <div className="flex flex-col sm:flex-row w-full items-start sm:items-center gap-4">
            <div className="flex-1">
              <h2 className="text-lg font-semibold text-gray-900">
                Call #{detail.call.call_id}
              </h2>
              <p className="text-[13px] text-gray-400 mt-0.5">
                {detail.call.agent.name ?? detail.call.agent.email} ·{" "}
                {formatJoinDate(detail.call.created_at)}
              </p>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
              <Chip
                size="sm"
                variant="flat"
                className="border-none font-semibold"
                classNames={{
                  base:
                    detail.call.status === "completed"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-orange-50 text-orange-600",
                  content: "text-[11px]",
                }}
                radius="md"
              >
                ● {detail.call.status === "completed" ? "COMPLETED" : "PENDING"}
              </Chip>
              <Button
                size="sm"
                variant="bordered"
                radius="md"
                isLoading={exporting}
                startContent={!exporting && <Download size={14} />}
                className="border-[#e8ecf1] text-gray-600 font-medium text-[13px]"
                onPress={async () => {
                  setExporting(true);
                  await exportCallPDF(detail);
                  setExporting(false);
                }}
              >
                Export PDF
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="h-6 w-48 bg-gray-100 rounded animate-pulse" />
            <div className="h-4 w-32 bg-gray-50 rounded animate-pulse" />
          </div>
        )}
      </DrawerHeader>

      <DrawerBody className="p-0 h-full bg-[#F8F9FD] overflow-y-auto lg:overflow-hidden">
        {loading ? (
          <div className="flex justify-center flex-col items-center h-full py-32">
            <Loader2 className="w-6 h-6 animate-spin text-gray-400 mb-3" />
            <span className="text-[13px] text-gray-400">
              Loading call details...
            </span>
          </div>
        ) : (
          <div className="flex flex-col lg:grid lg:grid-cols-5 h-full divide-y lg:divide-y-0 lg:divide-x divide-[#e8ecf1]">
            {/* ── TRANSCRIPT (left/top, 3/5) ── */}
            <div className="lg:col-span-3 p-6 lg:overflow-y-auto">
              <h3 className="text-sm font-semibold text-gray-700 mb-4">
                Transcript
              </h3>

              {entries.length === 0 ? (
                <div className="text-center py-12 text-gray-400">
                  <p>Transcript not available yet.</p>
                </div>
              ) : (
                <div className="space-y-1">
                  {entries.map((entry, i) => {
                    const phaseIndex = Math.min(Math.floor(i / third), 2);
                    const phaseName = phaseNames[phaseIndex];
                    const phase = PHASE_STYLES[phaseName];
                    const prevPhaseIndex =
                      i > 0 ? Math.min(Math.floor((i - 1) / third), 2) : -1;
                    const showPhaseDivider = phaseIndex !== prevPhaseIndex;

                    return (
                      <div key={i}>
                        {showPhaseDivider && (
                          <div
                            className={`flex items-center gap-3 my-4 px-3 py-2 rounded-lg border ${phase.bg} ${phase.border}`}
                          >
                            <span
                              className={`text-xs font-semibold uppercase tracking-wide ${phase.text}`}
                            >
                              {phaseName.charAt(0).toUpperCase() +
                                phaseName.slice(1)}
                            </span>
                          </div>
                        )}
                        {isDiarized ? (
                          (() => {
                            const speakerIdx =
                              speakerMap[entry.speaker_id!] ?? 0;
                            const style =
                              SPEAKER_STYLES[
                                speakerIdx % SPEAKER_STYLES.length
                              ];
                            return (
                              <div
                                className={`flex gap-3 px-2 py-2 rounded-lg ${style.bg}`}
                              >
                                <span
                                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded self-start mt-0.5 shrink-0 ${style.label} ${style.text}`}
                                >
                                  {entry.speaker_id}
                                </span>
                                <p className={`text-sm flex-1 ${style.text}`}>
                                  {entry.transcript}
                                </p>
                                <span className="text-[10px] text-gray-400 self-start mt-0.5 shrink-0">
                                  {formatTime(entry.start)}
                                </span>
                              </div>
                            );
                          })()
                        ) : (
                          <div className="px-3 py-2.5 rounded-lg bg-gray-50">
                            <p className="text-sm text-gray-700 leading-relaxed">
                              {entry.transcript}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ── ANALYSIS (right/bottom, 2/5) ── */}
            <div className="lg:col-span-2 p-6 space-y-2 lg:overflow-y-auto">
              <h3 className="text-sm font-semibold text-gray-700 mb-2">
                Analysis
              </h3>

              {!analysis ? (
                <div className="text-center py-12 text-gray-400">
                  <p>Analysis not available yet.</p>
                </div>
              ) : (
                <>
                  {/* Quality Score */}
                  <AnalysisSection
                    title="Quality Score"
                    defaultOpen
                    badge={
                      <span
                        className={`text-xs font-bold ${gradeColor(analysis.quality_score_report.quality_grade)}`}
                      >
                        {analysis.quality_score_report.quality_score} ·{" "}
                        <span className="capitalize">
                          {analysis.quality_score_report.quality_grade}
                        </span>
                      </span>
                    }
                  >
                    <div className="space-y-1 pt-1">
                      {Object.entries(
                        analysis.quality_score_report.quality_score_breakdown,
                      ).map(([key, val]) => (
                        <div
                          key={key}
                          className="flex justify-between text-xs text-gray-600"
                        >
                          <span className="capitalize">
                            {key.replace(/_/g, " ")}
                          </span>
                          <span className="font-medium">{val}</span>
                        </div>
                      ))}
                    </div>
                  </AnalysisSection>

                  {/* Rule Violations */}
                  <AnalysisSection
                    title="Rule Violations"
                    defaultOpen={analysis.red_flags.any_red_flag_triggered}
                  >
                    <div className="space-y-1.5 pt-1">
                      {Object.entries(analysis.red_flags)
                        .filter(([k]) => k !== "any_red_flag_triggered")
                        .map(([key, violated]) => (
                          <div key={key} className="flex items-center gap-2">
                            {violated ? (
                              <XCircle
                                size={13}
                                className="text-red-500 shrink-0"
                              />
                            ) : (
                              <CheckCircle2
                                size={13}
                                className="text-emerald-500 shrink-0"
                              />
                            )}
                            <span
                              className={`text-xs capitalize ${violated ? "text-red-700" : "text-gray-600"}`}
                            >
                              {key.replace(/_/g, " ")}
                            </span>
                          </div>
                        ))}
                    </div>
                  </AnalysisSection>

                  {/* SOP Compliance */}
                  <AnalysisSection
                    title="SoP Compliance"
                    badge={
                      analysis.sop_compliance.sop_overall_passed ? (
                        <CheckCircle2 size={13} className="text-emerald-500" />
                      ) : (
                        <XCircle size={13} className="text-red-500" />
                      )
                    }
                  >
                    <div className="space-y-1.5 pt-1">
                      {Object.entries(analysis.sop_compliance)
                        .filter(([k]) => k !== "sop_overall_passed")
                        .map(([key, passed]) => (
                          <div key={key} className="flex items-center gap-2">
                            {passed ? (
                              <CheckCircle2
                                size={13}
                                className="text-emerald-500 shrink-0"
                              />
                            ) : (
                              <XCircle
                                size={13}
                                className="text-red-500 shrink-0"
                              />
                            )}
                            <span
                              className={`text-xs capitalize ${!passed ? "text-red-600" : "text-gray-600"}`}
                            >
                              {key.replace(/_/g, " ")}
                            </span>
                          </div>
                        ))}
                    </div>
                  </AnalysisSection>

                  {/* Issue Resolution */}
                  {/* analysis.issue_resolution &&
                    (() => {
                      const ir = analysis.issue_resolution;
                      const resolvedIcon =
                        ir.issue_resolved === true ? (
                          <CheckCircle2
                            size={13}
                            className="text-emerald-500"
                          />
                        ) : ir.issue_resolved === "partially" ? (
                          <XCircle size={13} className="text-yellow-500" />
                        ) : (
                          <XCircle size={13} className="text-red-500" />
                        );
                      return (
                        <AnalysisSection
                          title="Issue Resolution"
                          badge={resolvedIcon}
                        >
                          <div className="pt-1 space-y-2">
                            <p className="text-xs text-gray-600">
                              {ir.resolution_summary}
                            </p>
                            {ir.unresolved_items.length > 0 && (
                              <div className="space-y-1">
                                {ir.unresolved_items.map((item, i) => (
                                  <p key={i} className="text-xs text-red-600">
                                    · {item}
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>
                        </AnalysisSection>
                      );
                    })() */}

                  {/* Questions */}
                  <AnalysisSection
                    title="Questions"
                    defaultOpen={
                      analysis.customer_questions.questions?.filter(
                        (q) => getQuestionAccuracyState(q) === "inaccurate",
                      ).length > 0
                    }
                    badge={
                      <span className="text-[11px] text-gray-500">
                        {analysis.customer_questions.questions?.filter(
                          (q) => q.answered,
                        ).length ?? 0}
                        /{analysis.customer_questions.total_questions_asked}{" "}
                        answered
                        {(() => {
                          const inaccurateCount =
                            analysis.customer_questions.questions?.filter(
                              (q) =>
                                getQuestionAccuracyState(q) === "inaccurate",
                            ).length ?? 0;
                          return inaccurateCount > 0
                            ? ` · ${inaccurateCount} inaccurate`
                            : "";
                        })()}
                      </span>
                    }
                  >
                    <div className="space-y-2 pt-1">
                      {analysis.customer_questions.questions?.map((q) => {
                        const accuracyMeta = getQuestionAccuracyMeta(q);
                        const { responseSummary, inaccuracySummary } =
                          getQuestionDisplayDetails(q);

                        return (
                          <div
                            key={q.question_number}
                            className="rounded-xl border border-[#e8ecf1] bg-[#fbfcfd] p-3"
                          >
                            <div className="flex gap-2">
                              {q.answered ? (
                                <CheckCircle2
                                  size={13}
                                  className="text-emerald-500 shrink-0 mt-0.5"
                                />
                              ) : (
                                <XCircle
                                  size={13}
                                  className="text-red-400 shrink-0 mt-0.5"
                                />
                              )}

                              <div className="min-w-0 flex-1 space-y-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] font-semibold text-gray-700">
                                    Q{q.question_number}
                                  </span>
                                  <span
                                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                      q.answered
                                        ? "border-emerald-100 bg-emerald-50 text-emerald-700"
                                        : "border-red-100 bg-red-50 text-red-700"
                                    }`}
                                  >
                                    {q.answered ? "Answered" : "Unanswered"}
                                  </span>
                                  {accuracyMeta && (
                                    <span
                                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${accuracyMeta.tone}`}
                                    >
                                      {accuracyMeta.label}
                                    </span>
                                  )}
                                </div>

                                <p className="text-xs leading-5 text-gray-700">
                                  {q.summary}
                                </p>

                                {responseSummary && (
                                  <div className="rounded-lg border border-[#edf1f5] bg-white p-2">
                                    <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                                      Agent response
                                    </p>
                                    <p className="mt-1 text-xs leading-5 text-gray-600">
                                      {responseSummary}
                                    </p>
                                  </div>
                                )}

                                {inaccuracySummary && (
                                  <div className="rounded-lg border border-red-100 bg-red-50 p-2">
                                    <p className="text-[10px] font-semibold uppercase tracking-wide text-red-600">
                                      Inaccuracy
                                    </p>
                                    <p className="mt-1 text-xs leading-5 text-red-700">
                                      {inaccuracySummary}
                                    </p>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </AnalysisSection>

                  {/* Sentiment Analysis */}
                  <AnalysisSection title="Sentiment Analysis" experimental>
                    <div className="pt-1 space-y-2">
                      <p className="text-xs text-gray-600">
                        {analysis.sentiment_analysis.sentiment_summary}
                      </p>
                      {(["opening", "middle", "closing"] as const).map(
                        (phase) => {
                          const p = analysis.sentiment_analysis.phases[phase];
                          const style = PHASE_STYLES[phase];
                          return (
                            <div
                              key={phase}
                              className="flex justify-between items-center text-xs"
                            >
                              <span
                                className={`capitalize font-medium ${style.text}`}
                              >
                                {phase}
                              </span>
                              <span className="text-gray-600">
                                {sentimentLabel(p.sentiment_score)}
                              </span>
                            </div>
                          );
                        },
                      )}
                      {analysis.sentiment_analysis.frustration_detected && (
                        <p className="text-xs text-red-500 mt-1">
                          ⚠ Frustration detected
                        </p>
                      )}
                    </div>
                  </AnalysisSection>
                </>
              )}

              <CallRemarks callId={callId} />
            </div>
          </div>
        )}
      </DrawerBody>
    </DrawerContent>
  );
}
