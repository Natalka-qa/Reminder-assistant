import type { Metadata } from "next";
import { ContactEmail, LegalPage, LegalSection } from "../legal";

export const metadata: Metadata = { title: "Privacy Policy — Reminder" };

// Draft for the owner's review (sprint-11-tasks.md S11-12). Keep it in step
// with what the code actually stores and sends — every claim here is checked
// against the schema and the outbound calls, not aspirational.
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" lastUpdated="December 24, 2026">
      <p className="text-text-primary text-[15px] leading-[1.65]">
        Reminder is a personal scheduling assistant: you keep your tasks and
        reminders in it, and it reminds you about them. This page explains what
        we store, what we use it for and who else is involved. Questions:{" "}
        <ContactEmail />.
      </p>

      <LegalSection heading="What we store">
        <ul className="flex list-disc flex-col gap-2 pl-5">
          <li>
            <strong>Your account</strong> — your email address, and if you sign
            in with Google, your name and profile picture from your Google
            account.
          </li>
          <li>
            <strong>What you add</strong> — your tasks (title, description,
            date, time, duration, priority, flexibility, repeat rule), their
            history (done, skipped, snoozed), your reminder settings and time
            zone, your habits, your lists (their names and items), and the
            birthdays and other yearly dates you add (a name, the day, and the
            year if you give it).
          </li>
          <li>
            <strong>Shared lists</strong>, only if you share one or join one —
            who is on the list, who added, changed or ticked off each item and
            when, and the email address you invite. An invitation is kept until
            it&apos;s accepted, declined or cancelled, whether or not that
            address has an account.
          </li>
          <li>
            <strong>Your cycle</strong>, only if you turn it on — the first and
            last days of your periods, how you felt on a day if you mark it, the
            lengths and words you set for it, and which of its questions you
            have answered. See below.
          </li>
          <li>
            <strong>Reminders</strong> — when each reminder is due and whether
            it was sent.
          </li>
          <li>
            <strong>Telegram</strong>, only if you connect it — the ID of your
            chat with our bot, so reminders can be sent there.
          </li>
          <li>
            <strong>Pictures you send the bot</strong> — a ticket or a booking
            screenshot (or PDF) is read on our own server to suggest a task,
            then discarded: the file and its full text are never stored or sent
            to anyone else. We keep only the suggested task (its title, date,
            time, place, seat and booking code) until you add, edit or cancel
            it, and for 24 hours at most.
          </li>
          <li>
            <strong>Google Calendar</strong>, only if you connect it — the
            access tokens Google gives us for that connection. See below for
            what they allow.
          </li>
        </ul>
        <p>
          We use cookies only to keep you signed in. There are no analytics,
          advertising or tracking cookies.
        </p>
      </LegalSection>

      <LegalSection heading="Google Calendar">
        <p>
          If you connect Google Calendar on the Settings page, we ask Google for
          one permission: to see when you are busy in your primary calendar (the{" "}
          <code>calendar.freebusy</code> scope). That permission returns busy
          time ranges only — never event titles, descriptions, locations or
          attendees, which we never request.
        </p>
        <p>
          When you create or edit a task, we ask Google when you are busy around
          that time (a day either side), so we can warn you about an overlap
          before you save. We also ask when we suggest another day for a task.
          The busy times are used for that check and then discarded; they are
          not stored.
        </p>
        <p>
          Reminder&apos;s use and transfer of information received from Google
          APIs adheres to the{" "}
          <a
            href="https://developers.google.com/terms/api-services-user-data-policy"
            className="text-accent-text font-semibold"
          >
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements. Data from Google is not used
          for advertising, not sold, not shared with anyone else, and not used
          to train AI models.
        </p>
        <p>
          You can disconnect at any time with &quot;Disconnect&quot; on the
          Settings page — that revokes our access at Google and deletes the
          tokens — or from your Google account at{" "}
          <a
            href="https://myaccount.google.com/permissions"
            className="text-accent-text font-semibold"
          >
            myaccount.google.com/permissions
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection heading="How we use it">
        <p>
          Only to run Reminder for you: to show your schedule, warn you about
          overlapping tasks, and send your reminders. We don&apos;t sell your
          data, show ads, or build profiles of you.
        </p>
        <p>
          Settings and Home also show patterns from your own task history — for
          example, how many of your evening tasks get done. They&apos;re counted
          from that history each time you open the page, only for you, and
          aren&apos;t stored or shared.
        </p>
      </LegalSection>

      <LegalSection heading="Your cycle">
        <p>
          This is information about your health, so it is off until you turn it
          on in Settings → Cycle, and turning it on is your consent to us
          keeping it. We use it only for you: to show your periods and when the
          next one is likely, to point out what tends to repeat, and to ask
          before you plan something on those days. All of that is worked out on
          our own server. It isn&apos;t used for anything else, sold, or shared,
          and people on your shared lists never see it.
        </p>
        <p>
          The reminder two days ahead is off until you choose it. It says only
          to look at your calendar, and what our Telegram bot says about a day
          that may not suit doesn&apos;t name the reason.
        </p>
        <p>
          Turning Cycle off keeps what you marked. &quot;Delete all cycle
          data&quot; in the same place removes all of it from the app at once.
          What you see are estimates from the days you marked: not medical
          advice, and not a way to prevent pregnancy.
        </p>
      </LegalSection>

      <LegalSection heading="Lists you share">
        <p>
          Your lists are private until you invite someone. A person who joins
          sees that list — its items, notes, links, prices and dates, and who
          added, changed or ticked off each one — and can change its items. They
          don&apos;t see your tasks, habits or other lists.
        </p>
        <p>
          The person you invite sees your name and email address; the
          list&apos;s owner sees the name and email address of everyone who
          joins. Others on the list see your name. If someone on the list has
          connected Telegram, our bot tells them there who changed what; each
          person can turn that off for a list.
        </p>
        <p>
          The owner can remove a person, and anyone can leave. What they added
          stays on the list. If the owner deletes the list or their account, it
          is gone for everyone.
        </p>
      </LegalSection>

      <LegalSection heading="Links in lists">
        <p>
          When you add a link by itself to a list, our server opens that page
          once to read the product&apos;s name and price. The shop sees a
          request from our server, with nothing about you except the link
          itself.
        </p>
      </LegalSection>

      <LegalSection heading="Who else is involved">
        <p>
          These services process data on our behalf, only for the purpose given:
        </p>
        <ul className="flex list-disc flex-col gap-2 pl-5">
          <li>
            <strong>Vercel</strong> — hosts the app.
          </li>
          <li>
            <strong>Neon</strong> — hosts the database.
          </li>
          <li>
            <strong>Resend</strong> — delivers sign-in links and email reminders
            (your email address and the reminder text).
          </li>
          <li>
            <strong>Telegram</strong> — delivers reminders and news of shared
            lists to your chat, if you connected it.
          </li>
          <li>
            <strong>Google</strong> — sign-in with Google, and Google Calendar
            if you connected it.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="Keeping and deleting your data">
        <p>
          We keep your data for as long as you have an account. You can
          disconnect Google Calendar and Telegram yourself on the Settings page.
          To delete your account and everything in it, email <ContactEmail />{" "}
          from the address you sign in with; we delete it within 30 days.
        </p>
      </LegalSection>

      <LegalSection heading="Children">
        <p>Reminder is not directed at children under 13.</p>
      </LegalSection>

      <LegalSection heading="Changes">
        <p>
          If this policy changes, we update this page and the date at the top.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
