import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { checklistLinkService } from "@/features/checklists/checklist-link.service";
import { tellOthers } from "@/features/checklists/checklist-news.service";

// sprint-27-tasks.md S27-06 — after an item is added as a link alone, the
// page asks to look it up. Not a server action: those run one at a time,
// and a slow shop would hold up ticking the other items.
export async function POST(
  _request: Request,
  { params }: RouteContext<"/api/lists/items/[id]/link">,
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({}, { status: 401 });
  const filled = await checklistLinkService.fill(user.id, (await params).id);
  // S27-05 — told now, with the name from the page.
  if (filled) tellOthers(user.id, filled.checklistId);
  return NextResponse.json({ changed: filled?.changed ?? false });
}
