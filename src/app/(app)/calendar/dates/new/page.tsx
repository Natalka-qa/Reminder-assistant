import { verifySession, getCurrentUser } from "@/lib/auth/dal";
import { zonedNow } from "@/lib/date";
import { createImportantDateAction } from "@/features/important-dates/actions";
import { ImportantDateForm } from "@/components/important-dates/important-date-form";

// sprint-28-tasks.md S28-02.
export default async function NewImportantDatePage() {
  await verifySession();
  const user = await getCurrentUser();
  const { month } = zonedNow(user?.timezone ?? "UTC");
  return (
    <div className="flex max-w-[560px] flex-col gap-7">
      <h1 className="font-display text-[45px] leading-[1] font-light">
        New date
      </h1>
      <ImportantDateForm
        action={createImportantDateAction}
        initial={{
          title: "",
          kind: "BIRTHDAY",
          day: "",
          month: String(month),
          year: "",
          remindDaysBefore: "",
        }}
        submitLabel="Add date"
      />
    </div>
  );
}
