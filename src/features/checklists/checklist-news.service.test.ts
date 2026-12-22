import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendTelegramMessage } from "@/lib/telegram/send-telegram-message";
import { checklistNewsRepository } from "./checklist-news.repository";
import { checklistNewsService } from "./checklist-news.service";

vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/telegram/telegram.config", () => ({
  isTelegramEnabled: () => true,
}));
vi.mock("@/lib/telegram/send-telegram-message", () => ({
  sendTelegramMessage: vi.fn(),
}));

const at = (minute: number) => new Date(Date.UTC(2026, 11, 22, 10, minute));
const send = vi.mocked(sendTelegramMessage);

function person(id: string, chat: string | null, settings = {}) {
  return {
    user: { id, name: id, email: `${id}@example.com`, telegramChatId: chat },
    archivedAt: null,
    seenAt: at(0),
    notify: true,
    notifiedAt: null,
    ...settings,
  };
}

function setUp(members: object[], owner = person("anna", "chat-anna")) {
  vi.spyOn(checklistNewsRepository, "findListeners").mockResolvedValue({
    id: "gifts",
    title: "Gifts",
    icon: "🎁",
    userId: "anna",
    ...owner,
    members,
  } as never);
  const by = { id: "boris", name: "Boris", email: "boris@example.com" };
  const items = vi
    .spyOn(checklistNewsRepository, "findItems")
    .mockResolvedValue([
      {
        text: "Candle",
        createdAt: at(5),
        addedById: "boris",
        addedBy: by,
        priceCents: null,
      },
    ] as never);
  const move = vi
    .spyOn(checklistNewsRepository, "moveNotifiedAt")
    .mockResolvedValue(true);
  return { items, move };
}

const tell = () => checklistNewsService.tell("boris", "gifts", at(6));

beforeEach(() => {
  vi.restoreAllMocks();
  send.mockReset();
});

describe("tell", () => {
  it("tells everyone with a chat but the one who did it", async () => {
    setUp([person("boris", "chat-boris"), person("vera", null)]);
    await tell();
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0].slice(0, 2)).toEqual([
      "chat-anna",
      "🎁 <b>Gifts</b>\nBoris added Candle",
    ]);
  });

  it("reads no items when nobody is due", async () => {
    const { items } = setUp(
      [person("boris", "chat-boris")],
      person("anna", "chat-anna", { notifiedAt: at(1) }),
    );
    await tell();
    expect(items).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("sends once when two changes come together", async () => {
    const { move } = setUp([person("boris", null)]);
    move.mockResolvedValue(false);
    await tell();
    expect(send).not.toHaveBeenCalled();
  });

  it("takes the message back when Telegram fails", async () => {
    const { move } = setUp([person("boris", null)]);
    vi.spyOn(console, "error").mockImplementation(() => {});
    send.mockRejectedValue(new Error("blocked"));
    await tell();
    expect(move.mock.calls.map((call) => call.slice(1, 4))).toEqual([
      ["anna", null, at(6)],
      ["anna", at(6), null],
    ]);
  });
});
