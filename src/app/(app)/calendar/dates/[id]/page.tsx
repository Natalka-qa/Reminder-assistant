import { notFound } from "next/navigation";
import { verifySession, getCurrentUser } from "@/lib/auth/dal";
import { updateImportantDateAction } from "@/features/important-dates/actions";
import { importantDateService } from "@/features/important-dates/important-date.service";
import { DeleteDateButton } from "@/components/important-dates/delete-date-button";
import { ImportantDateForm } from "@/components/important-dates/important-date-form";

// sprint-28-tasks.md S28-02.
export default async function ImportantDatePage({
  params,
}: PageProps<"/calendar/dates/[id]">) {
  await verifySession();
  const user = await getCurrentUser();
  if (!user) notFound();
  const { id } = await params;
  const date = await importantDateService.getOne(user.id, id);
  if (!date) notFound();

  return (
    <div className="flex max-w-[560px] flex-col gap-7">
      <h1 className="font-display text-[45px] leading-[1.04] font-light break-words">
        {date.title}
      </h1>
      <ImportantDateForm
        action={updateImportantDateAction.bind(null, date.id)}
        initial={{
          title: date.title,
          kind: date.kind,
          day: String(date.day),
          month: String(date.month),
          year: date.year === null ? "" : String(date.year),
          remindDaysBefore:
            date.remindDaysBefore === null ? "" : String(date.remindDaysBefore),
        }}
        submitLabel="Save changes"
      />
      <DeleteDateButton id={date.id} title={date.title} />
    </div>
  );
}
