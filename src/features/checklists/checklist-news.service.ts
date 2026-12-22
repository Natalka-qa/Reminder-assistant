import "server-only";
import { after } from "next/server";
import { env } from "@/lib/env";
import {
  listNewsButtons,
  listNewsMessage,
} from "@/lib/telegram/checklist-messages";
import { sendTelegramMessage } from "@/lib/telegram/send-telegram-message";
import { isTelegramEnabled } from "@/lib/telegram/telegram.config";
import { newsChanges, newsSince } from "./checklist-news";
import { checklistNewsRepository } from "./checklist-news.repository";

// sprint-27-tasks.md S27-05 — tells the others on a shared list, in
// Telegram, what was added, changed or ticked off.

export const checklistNewsService = {
  /**
   * After `actorId` changed the list. The first change is told at once,
   * the ones in the next half hour with the first change after it — there
   * is no timer, and the dots in the app show them meanwhile.
   */
  async tell(actorId: string, checklistId: string, now = new Date()) {
    if (!isTelegramEnabled()) return;
    const list = await checklistNewsRepository.findListeners(checklistId);
    if (!list || list.members.length === 0) return;
    const { members, ...owner } = list;
    const due = [owner, ...members].flatMap((person) => {
      const { id, telegramChatId: chatId } = person.user;
      const since = newsSince(person, now);
      return id !== actorId && chatId && since
        ? [{ id, chatId, since, notifiedAt: person.notifiedAt }]
        : [];
    });
    if (due.length === 0) return;

    const items = await checklistNewsRepository.findItems(checklistId);
    await Promise.all(
      due.map(async ({ id, chatId, since, notifiedAt }) => {
        const changes = newsChanges(list, items, id, since);
        if (changes.length === 0) return;
        const move = checklistNewsRepository.moveNotifiedAt;
        if (!(await move(list, id, notifiedAt, now))) return;
        try {
          await sendTelegramMessage(
            chatId,
            listNewsMessage(list, changes),
            listNewsButtons(list.id, env.AUTH_URL),
            { html: true },
          );
        } catch (error) {
          console.error("[lists] news not sent to Telegram", error);
          // Not told — the next change may tell it.
          await move(list, id, now, notifiedAt);
        }
      }),
    );
  },

  /** The person's switch on the list's page; null — the bot isn't set up. */
  async getSetting(userId: string, notify: boolean) {
    if (!isTelegramEnabled()) return null;
    return {
      connected: await checklistNewsRepository.hasTelegram(userId),
      notify,
    };
  },
};

/** `tell` once the answer is out: Telegram's time isn't the actor's. */
export function tellOthers(actorId: string, checklistId: string) {
  after(() => checklistNewsService.tell(actorId, checklistId));
}
