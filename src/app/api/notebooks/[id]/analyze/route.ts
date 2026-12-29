import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { generateCompletion } from "@/lib/ai/providers";
import { buildSystemPrompt } from "@/lib/ai/prompts";
import { buildUntrustedDocumentBlock, retrieveNotebookChunks } from "@/lib/rag/retrieve";
import { assertAndIncrementUsage } from "@/lib/usage";

const analyzeSchema = z.object({
  action: z.enum([
    "summary",
    "chapter_notes",
    "key_points",
    "exam_2mark",
    "exam_5mark",
    "exam_10mark",
    "exam_16mark",
    "important_questions",
    "revision_sheet",
    "timetable",
    "practice_exam",
    "compare_docs",
  ]),
  focusTopic: z.string().trim().max(240).optional(),
  daysAvailable: z.number().int().min(1).max(180).optional(),
});

const ACTION_PROMPTS: Record<z.infer<typeof analyzeSchema>["action"], string> = {
  summary:
    "Create a clear, structured summary of the uploaded sources with headings and exact source citations (filename, page number).",
  chapter_notes:
    "Organize detailed chapter-wise / section-wise study notes from the uploaded sources, citing filenames and page numbers.",
  key_points:
    "Extract the most important definitions, formulas, keywords, and core takeaways as concise bullet points with source citations.",
  exam_2mark:
    "Generate 10 concise 2-mark exam questions with crisp, exam-ready answers (2–4 lines each) based strictly on the sources. Clearly label verified source topics vs AI-predicted questions.",
  exam_5mark:
    "Generate 6 structured 5-mark exam questions with clear headings, bullet points, simple examples, and key terms to underline. Cite source pages.",
  exam_10mark:
    "Generate 3 comprehensive 10-mark exam answers with introduction, step-by-step explanation, real-life example, text diagram/table where useful, and conclusion.",
  exam_16mark:
    "Generate 2 full-length 16-mark university exam answers structured cleanly with headings, sub-headings, examples, comparisons, and memory tricks.",
  important_questions:
    "Analyze the uploaded syllabus / notes / past papers and prioritize likely important topics and questions. Clearly distinguish verified repeated patterns from AI predictions. Never claim any question is guaranteed to appear.",
  revision_sheet:
    "Create a crisp last-minute revision sheet with key definitions, comparison tables, formulas, keywords, and short memory tricks.",
  timetable:
    "Create a practical, realistic study timetable covering all major topics found in the uploaded material, including revision buffers and short breaks.",
  practice_exam:
    "Create a balanced practice exam paper with Section A (2-mark), Section B (5-mark), and Section C (10/16-mark) questions based on the sources, plus a brief answer key outline.",
  compare_docs:
    "Compare the uploaded documents highlighting overlaps, differences, unique sections, and any contradictions, citing exact filenames and pages.",
};

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id: notebookId } = await context.params;
    const body = analyzeSchema.parse(await req.json());

    const notebook = await prisma.notebook.findFirst({
      where: { id: notebookId, userId: user.id },
      include: { documents: { where: { status: "READY" }, select: { id: true, filename: true } } },
    });
    if (!notebook) throw new AppError("Notebook not found.", 404, "NOT_FOUND");
    if (notebook.documents.length === 0) {
      throw new AppError(
        "Upload at least one readable document before running analysis.",
        400,
        "NO_DOCUMENTS"
      );
    }

    await assertAndIncrementUsage(user.id, user.plan, "messagesCount", user.timezone);

    const queryText = body.focusTopic || notebook.subject || notebook.title || body.action;
    const retrieved = await retrieveNotebookChunks({
      userId: user.id,
      notebookId,
      query: queryText,
      topK: 10,
    });

    const systemPrompt = buildSystemPrompt({
      mode: body.action.startsWith("exam_") || body.action === "timetable" || body.action === "practice_exam" || body.action === "important_questions" ? "learn" : "notebook",
      userName: user.name,
      preferredLanguage: user.preferredLanguage,
      explanationLevel: user.explanationLevel,
      examPattern: notebook.examPattern,
      untrustedContextBlock: buildUntrustedDocumentBlock(retrieved.chunks),
    });

    let instruction = ACTION_PROMPTS[body.action];
    if (body.focusTopic) instruction += `\nFocus topic: ${body.focusTopic}`;
    if (body.daysAvailable && body.action === "timetable") {
      instruction += `\nDays available to study: ${body.daysAvailable}`;
    }

    const result = await generateCompletion({
      systemPrompt,
      messages: [{ role: "user", content: instruction }],
      maxTokens: 4096,
    });

    return NextResponse.json({
      content: result.text,
      provider: result.provider,
      model: result.model,
      retrievalMode: retrieved.mode,
      citations: retrieved.chunks.map((c) => ({
        title: c.filename,
        pageNumber: c.pageNumber,
        snippet: c.content.slice(0, 180),
        retrievalMode: c.retrievalMode,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

