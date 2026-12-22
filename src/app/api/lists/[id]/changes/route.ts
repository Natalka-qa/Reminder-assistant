import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/dal";
import { ChecklistNotFoundError } from "@/features/checklists/checklist.errors";
import { checklistService } from "@/features/checklists/checklist.service";

// sprint-27-tasks.md S27-04 — an open shared list asks every so often
// whether it changed (GET → its version), and says what's been seen (POST).
// Two small queries, so asking costs little next to re-reading the page.

type Context = RouteContext<"/api/lists/[id]/changes">;

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

export async function GET(_request: Request, { params }: Context) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({}, { status: 401, ...NO_STORE });
  const changedAt = await checklistService.getChangedAt(
    user.id,
    (await params).id,
  );
  if (!changedAt) return NextResponse.json({}, { status: 404, ...NO_STORE });
  return NextResponse.json({ version: changedAt.toISOString() }, NO_STORE);
}

const seenSchema = z.object({ seen: z.iso.datetime() });

export async function POST(request: Request, { params }: Context) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({}, { status: 401 });
  const body = seenSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({}, { status: 400 });
  try {
    await checklistService.markSeen(
      user.id,
      (await params).id,
      new Date(body.data.seen),
    );
  } catch (error) {
    if (error instanceof ChecklistNotFoundError) {
      return NextResponse.json({}, { status: 404 });
    }
    throw error;
  }
  return new NextResponse(null, { status: 204 });
}
