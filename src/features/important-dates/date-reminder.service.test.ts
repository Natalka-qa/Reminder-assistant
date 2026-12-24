import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendEmail } from "@/lib/email/send-email";
import { sendTelegramMessage } from "@/lib/telegram/send-telegram-message";
import { sendDueDateReminders } from "./date-reminder.service";
import { importantDateRepository } from "./important-date.repository";

vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/env", () => ({ env: { AUTH_URL: "https://app.example" } }));
vi.mock("@/lib/telegram/telegram.config", () => ({
  isTelegramEnabled: () => true,
}));
vi.mock("@/lib/telegram/send-telegram-message", () => ({
  sendTelegramMessage: vi.fn(),
}));
vi.mock("@/lib/email/send-email", () => ({ sendEmail: vi.fn() }));

const telegram = vi.mocked(sendTelegramMessage);
const email = vi.mocked(sendEmail);

// 09:00 in Madrid.
const NINE = new Date("2027-01-14T08:00:00Z");

function setUp(change: object = {}, user: object = {}) {
  vi.spyOn(importantDateRepository, "findForReminders").mockResolvedValue([
    {
      id: "olya",
      title: "Olya",
      kind: "BIRTHDAY",
      month: 1,
      day: 14,
      year: 1992,
      remindDaysBefore: null,
      remindedOn: null,
      remindFailures: 0,
      ...change,
      user: {
        email: "anna@example.com",
        timezone: "Europe/Madrid",
        emailRemindersEnabled: true,
        telegramChatId: "chat",
        ...user,
      },
    },
  ] as never);
  return {
    claim: vi
      .spyOn(importantDateRepository, "claimReminder")
      .mockResolvedValue(true),
    failed: vi
      .spyOn(importantDateRepository, "markReminderFailed")
      .mockResolvedValue(),
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
  telegram.mockReset();
  email.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("sendDueDateReminders", () => {
  it("sends on both channels once it's 09:00 there", async () => {
    const { claim, failed } = setUp();
    expect(await sendDueDateReminders(NINE)).toBe(1);
    expect(telegram).toHaveBeenCalledOnce();
    expect(email).toHaveBeenCalledOnce();
    expect(claim).toHaveBeenCalledWith("olya", "2027-01-14", {
      remindedOn: null,
      remindFailures: 0,
    });
    expect(failed).not.toHaveBeenCalled();
  });

  it("waits for 09:00 in the user's own zone", async () => {
    setUp({}, { timezone: "America/New_York" });
    expect(await sendDueDateReminders(NINE)).toBe(0);
    expect(telegram).not.toHaveBeenCalled();
  });

  it("sends nothing when another run took it", async () => {
    setUp().claim.mockResolvedValue(false);
    expect(await sendDueDateReminders(NINE)).toBe(0);
    expect(telegram).not.toHaveBeenCalled();
    expect(email).not.toHaveBeenCalled();
  });

  it("retries a failed email without a second Telegram message", async () => {
    const first = setUp();
    email.mockRejectedValue(new Error("down"));
    await sendDueDateReminders(NINE);
    expect(first.failed).toHaveBeenCalledWith("olya", "2027-01-14", 1);

    telegram.mockReset();
    setUp({ remindedOn: "2027-01-14", remindFailures: 1 });
    await sendDueDateReminders(NINE);
    expect(email).toHaveBeenCalledTimes(2);
    expect(telegram).not.toHaveBeenCalled();
  });

  it("with email off, Telegram is what's retried", async () => {
    const { failed } = setUp({}, { emailRemindersEnabled: false });
    telegram.mockRejectedValue(new Error("down"));
    expect(await sendDueDateReminders(NINE)).toBe(0);
    expect(email).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledWith("olya", "2027-01-14", 1);
  });

  it("with neither channel, does nothing", async () => {
    const { claim } = setUp(
      {},
      { emailRemindersEnabled: false, telegramChatId: null },
    );
    expect(await sendDueDateReminders(NINE)).toBe(0);
    expect(claim).not.toHaveBeenCalled();
  });
});
