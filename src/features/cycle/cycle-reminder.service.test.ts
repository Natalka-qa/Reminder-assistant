import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendEmail } from "@/lib/email/send-email";
import { sendTelegramMessage } from "@/lib/telegram/send-telegram-message";
import { cycleToRemind } from "./cycle-reminder";
import { sendDueCycleReminders } from "./cycle-reminder.service";
import { cycleRepository } from "./cycle.repository";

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

// The next one is expected on Jan 5.
const periods = ["2026-12-08", "2026-11-10", "2026-10-13", "2026-09-15"].map(
  (startedOn) => ({ id: startedOn, startedOn, endedOn: null }),
);
const defaults = { cycleDays: 28, periodDays: 5 };

describe("cycleToRemind", () => {
  it.each([
    ["2027-01-02", null],
    ["2027-01-03", "2026-12-08"],
    ["2027-01-04", "2026-12-08"],
    ["2027-01-05", null],
    ["2027-01-09", null],
  ])("on %s", (today, cycle) => {
    expect(cycleToRemind(periods, defaults, today)).toBe(cycle);
  });

  it("has nothing to go by without marks", () => {
    expect(cycleToRemind([], defaults, "2027-01-03")).toBeNull();
  });
});

describe("sendDueCycleReminders", () => {
  // 09:00 in Madrid, two days before.
  const NINE = new Date("2027-01-03T08:00:00Z");

  function setUp(change: object = {}, user: object = {}) {
    vi.spyOn(cycleRepository, "findForReminders").mockResolvedValue([
      {
        userId: "anna",
        ...defaults,
        remindedFor: "2026-11-10",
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
    ]);
    return {
      periods: vi
        .spyOn(cycleRepository, "findPeriods")
        .mockResolvedValue(periods),
      claim: vi.spyOn(cycleRepository, "claimReminder").mockResolvedValue(true),
      failed: vi
        .spyOn(cycleRepository, "markReminderFailed")
        .mockResolvedValue(),
    };
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    telegram.mockReset();
    email.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("sends once a cycle, and never says what it's about", async () => {
    const { claim, failed } = setUp();
    expect(await sendDueCycleReminders(NINE)).toBe(1);
    expect(claim).toHaveBeenCalledWith("anna", "2026-12-08", {
      remindedFor: "2026-11-10",
      remindFailures: 0,
    });
    expect(failed).not.toHaveBeenCalled();
    const said = JSON.stringify([telegram.mock.calls, email.mock.calls]);
    expect(said).toContain("A reminder from your calendar");
    expect(said).not.toMatch(/period|cycle|menstr/i);

    setUp({ remindedFor: "2026-12-08" });
    expect(await sendDueCycleReminders(NINE)).toBe(0);
  });

  it("waits for the morning without reading anything", async () => {
    const { periods: read } = setUp();
    expect(await sendDueCycleReminders(new Date("2027-01-03T03:00:00Z"))).toBe(
      0,
    );
    expect(read).not.toHaveBeenCalled();
  });

  it("sends nothing when another run took it", async () => {
    setUp().claim.mockResolvedValue(false);
    expect(await sendDueCycleReminders(NINE)).toBe(0);
    expect(telegram).not.toHaveBeenCalled();
  });

  it("has a failed email tried again", async () => {
    const { failed } = setUp();
    email.mockRejectedValue(new Error("down"));
    await sendDueCycleReminders(NINE);
    expect(failed).toHaveBeenCalledWith("anna", "2026-12-08", 1);
  });

  it("with neither channel, does nothing", async () => {
    const { claim } = setUp(
      {},
      { emailRemindersEnabled: false, telegramChatId: null },
    );
    expect(await sendDueCycleReminders(NINE)).toBe(0);
    expect(claim).not.toHaveBeenCalled();
  });
});
