import nodemailer from "nodemailer";
import { env } from "../config/env.js";

/**
 * Email service (Nodemailer + SMTP).
 * - Completely optional: when SMTP env vars are missing, emails are skipped and
 *   the app keeps working (we only log a line).
 * - Never throws into request handlers: failures are logged, not propagated.
 */

let transporter = null;

export function isEmailConfigured() {
  return Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
}

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: { user: env.smtp.user, pass: env.smtp.pass },
    });
  }
  return transporter;
}

export async function sendEmail({ to, subject, html, attachments, replyTo }) {
  if (!to) return false;

  if (!isEmailConfigured()) {
    console.log(`[email] SMTP not configured — skipped "${subject}" to ${to}`);
    return false;
  }

  try {
    await getTransporter().sendMail({
      from: env.smtp.from,
      to,
      subject,
      html,
      attachments,
      replyTo,
    });
    return true;
  } catch (error) {
    console.error(`[email] Failed to send "${subject}" to ${to}:`, error.message);
    return false;
  }
}

export function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

const webUrl = () => env.frontendUrls[0] ?? "http://localhost:3000";

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatBDTEmail(amount) {
  return `BDT ${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(amount ?? 0)}`;
}

/** Shared branded HTML shell (inline styles so it renders well in every mail client). */
function layout({ heading, intro, rows = [], body = "", ctaLabel, ctaUrl, note = "" }) {
  const rowsHtml = rows.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;border-collapse:collapse;">
        ${rows
          .map(
            (row) => `<tr>
              <td style="padding:8px 0;border-bottom:1px solid #efe4d3;color:#7b6a5a;font-size:13px;width:45%;">${escapeHtml(row.label)}</td>
              <td style="padding:8px 0;border-bottom:1px solid #efe4d3;color:#231a14;font-size:13px;font-weight:600;text-align:right;">${escapeHtml(row.value)}</td>
            </tr>`
          )
          .join("")}
      </table>`
    : "";

  const ctaHtml = ctaLabel && ctaUrl
    ? `<p style="margin:22px 0 6px;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#231a14;color:#fbf6ee;text-decoration:none;font-weight:600;font-size:14px;padding:11px 20px;border-radius:10px;">${escapeHtml(ctaLabel)}</a></p>`
    : "";

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px 12px;background:#fbf6ee;font-family:Arial,Helvetica,sans-serif;color:#231a14;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;margin:0 auto;background:#fffdf9;border:1px solid #e8dccb;border-radius:16px;overflow:hidden;border-collapse:separate;">
      <tr>
        <td style="background:#231a14;padding:20px 26px;">
          <span style="color:#fbf6ee;font-size:20px;font-weight:700;letter-spacing:-0.2px;">Cater<span style="color:#e08a1e;">Pro</span></span>
          <span style="float:right;color:#c4b3a1;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;padding-top:7px;">Catering Platform</span>
        </td>
      </tr>
      <tr>
        <td style="padding:26px;">
          <h1 style="margin:0 0 10px;font-size:21px;line-height:1.3;color:#231a14;">${escapeHtml(heading)}</h1>
          <p style="margin:0;color:#4b3d32;font-size:14px;line-height:1.65;">${intro}</p>
          ${rowsHtml}
          ${body}
          ${ctaHtml}
          ${note ? `<p style="margin:18px 0 0;padding:12px 14px;background:#fbeedb;border-radius:10px;color:#7b6a5a;font-size:12px;line-height:1.6;">${note}</p>` : ""}
        </td>
      </tr>
      <tr>
        <td style="padding:16px 26px;background:#f6efe4;color:#8c7b6b;font-size:11px;line-height:1.6;">
          You are receiving this email because of activity on your CaterPro account.
          <br/>© ${new Date().getFullYear()} CaterPro — Catering Service Management Platform
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function bookingLink(booking, role) {
  return `${webUrl()}/dashboard/${role}/bookings/${booking._id}`;
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

export function bookingRequestEmail(booking) {
  const b = booking.toObject ? booking.toObject() : booking;
  return {
    subject: `New booking request ${b.bookingCode} — ${b.packageSnapshot.name}`,
    html: layout({
      heading: "You have a new booking request",
      intro: `<strong>${escapeHtml(b.customerSnapshot.name)}</strong> would like to book <strong>${escapeHtml(b.packageSnapshot.name)}</strong>. Review the event details and accept or reject the request from your dashboard.`,
      rows: [
        { label: "Booking code", value: b.bookingCode },
        { label: "Customer", value: b.customerSnapshot.name },
        { label: "Event type", value: b.eventType },
        { label: "Event date", value: formatDate(b.eventDate) },
        { label: "Location", value: b.eventLocation },
        { label: "Guests", value: String(b.guestCount) },
        { label: "Total amount", value: formatBDTEmail(b.totalAmount) },
      ],
      ctaLabel: "Review booking request",
      ctaUrl: bookingLink(b, "manager"),
      note: "No payment is collected at this stage. The customer pays the full amount only after you mark the event as Completed.",
    }),
  };
}

export function bookingAcceptedEmail(booking) {
  const b = booking.toObject ? booking.toObject() : booking;
  return {
    subject: `Your booking ${b.bookingCode} is confirmed!`,
    html: layout({
      heading: "Great news — your booking is confirmed",
      intro: `<strong>${escapeHtml(b.managerSnapshot.businessName)}</strong> has accepted your booking request for <strong>${escapeHtml(b.packageSnapshot.name)}</strong>. Your fixed-price quotation is attached as a PDF for your records.`,
      rows: [
        { label: "Booking code", value: b.bookingCode },
        { label: "Catering partner", value: b.managerSnapshot.businessName },
        { label: "Event date", value: formatDate(b.eventDate) },
        { label: "Location", value: b.eventLocation },
        { label: "Guests", value: String(b.guestCount) },
        { label: "Total amount (fixed)", value: formatBDTEmail(b.totalAmount) },
      ],
      ctaLabel: "Track your booking",
      ctaUrl: bookingLink(b, "customer"),
      note: "No advance payment is needed. Once the event is completed and the manager marks it as Completed, you can pay the full amount securely from your booking page.",
    }),
  };
}

export function bookingRejectedEmail(booking) {
  const b = booking.toObject ? booking.toObject() : booking;
  return {
    subject: `Update on your booking request ${b.bookingCode}`,
    html: layout({
      heading: "Your booking request was declined",
      intro: `<strong>${escapeHtml(b.managerSnapshot.businessName)}</strong> is unable to accept your booking request for <strong>${escapeHtml(b.packageSnapshot.name)}</strong> on ${escapeHtml(formatDate(b.eventDate))}. Don't worry — there are plenty of other great menus available.`,
      rows: [
        { label: "Booking code", value: b.bookingCode },
        { label: "Event date", value: formatDate(b.eventDate) },
        { label: "Reason", value: b.rejectionReason || "Not specified" },
      ],
      ctaLabel: "Browse other packages",
      ctaUrl: `${webUrl()}/packages`,
    }),
  };
}

export function bookingCancelledEmail(booking) {
  const b = booking.toObject ? booking.toObject() : booking;
  return {
    subject: `Booking ${b.bookingCode} was cancelled`,
    html: layout({
      heading: "A booking request was cancelled",
      intro: `<strong>${escapeHtml(b.customerSnapshot.name)}</strong> cancelled their pending booking request for <strong>${escapeHtml(b.packageSnapshot.name)}</strong>. No further action is needed.`,
      rows: [
        { label: "Booking code", value: b.bookingCode },
        { label: "Event date", value: formatDate(b.eventDate) },
        { label: "Status", value: "Cancelled" },
      ],
      ctaLabel: "Open your bookings",
      ctaUrl: `${webUrl()}/dashboard/manager/bookings`,
    }),
  };
}

export function eventCompletedEmail(booking) {
  const b = booking.toObject ? booking.toObject() : booking;
  return {
    subject: `Your event is complete — payment for ${b.bookingCode} is now available`,
    html: layout({
      heading: "We hope you enjoyed your event!",
      intro: `<strong>${escapeHtml(b.managerSnapshot.businessName)}</strong> marked your booking for <strong>${escapeHtml(b.packageSnapshot.name)}</strong> as Completed. You can now pay the full amount securely from your booking page.`,
      rows: [
        { label: "Booking code", value: b.bookingCode },
        { label: "Amount due", value: formatBDTEmail(b.totalAmount) },
        { label: "Payment", value: "Full payment after service completion" },
      ],
      ctaLabel: "Pay now",
      ctaUrl: bookingLink(b, "customer"),
    }),
  };
}

export function paymentSuccessCustomerEmail(transaction, booking) {
  const b = booking.toObject ? booking.toObject() : booking;
  return {
    subject: `Payment received for booking ${b.bookingCode} — thank you!`,
    html: layout({
      heading: "Payment received — thank you!",
      intro: `We've received your full payment for <strong>${escapeHtml(b.packageSnapshot.name)}</strong>. This email is your receipt. Please don't forget to leave a review for the catering service.`,
      rows: [
        { label: "Transaction ID", value: transaction.transactionId },
        { label: "Booking code", value: b.bookingCode },
        { label: "Amount paid", value: formatBDTEmail(transaction.amountBDT) },
        { label: "Charged via Stripe", value: `$${Number(transaction.chargedAmountUsd ?? 0).toFixed(2)} USD` },
        { label: "Payment status", value: "Paid" },
      ],
      ctaLabel: "View booking & write a review",
      ctaUrl: bookingLink(b, "customer"),
    }),
  };
}

export function paymentSuccessManagerEmail(transaction, booking) {
  const b = booking.toObject ? booking.toObject() : booking;
  return {
    subject: `Payment received for booking ${b.bookingCode}`,
    html: layout({
      heading: "The customer has paid",
      intro: `<strong>${escapeHtml(b.customerSnapshot.name)}</strong> completed the payment for <strong>${escapeHtml(b.packageSnapshot.name)}</strong> (${escapeHtml(b.bookingCode)}). The amount is now part of your received revenue.`,
      rows: [
        { label: "Transaction ID", value: transaction.transactionId },
        { label: "Customer", value: b.customerSnapshot.name },
        { label: "Amount received", value: formatBDTEmail(transaction.amountBDT) },
      ],
      ctaLabel: "View payments",
      ctaUrl: `${webUrl()}/dashboard/manager/payments`,
    }),
  };
}

export function partnerApprovedEmail(user, profile) {
  return {
    subject: "Welcome aboard — your Catering Partner account is approved!",
    html: layout({
      heading: "You're now a Catering Partner",
      intro: `Hi <strong>${escapeHtml(user.name)}</strong>, your application for <strong>${escapeHtml(profile.businessName)}</strong> has been approved. Your account has been upgraded to a Catering Manager account.`,
      rows: [
        { label: "Business name", value: profile.businessName },
        { label: "Account role", value: "Catering Manager" },
      ],
      body: `<p style="margin:0;color:#4b3d32;font-size:14px;line-height:1.65;">Next steps: sign out and sign back in if your dashboard doesn't switch automatically, complete your business profile, then publish your first catering package.</p>`,
      ctaLabel: "Open Manager Dashboard",
      ctaUrl: `${webUrl()}/dashboard/manager`,
    }),
  };
}

export function partnerRejectedEmail(user, request, note) {
  return {
    subject: "Update on your Catering Partner application",
    html: layout({
      heading: "Your partner application wasn't approved",
      intro: `Hi <strong>${escapeHtml(user.name)}</strong>, thank you for applying to become a Catering Partner with <strong>${escapeHtml(request.businessName)}</strong>. After reviewing your application, our team is unable to approve it at this time.`,
      rows: note ? [{ label: "Note from our team", value: note }] : [],
      body: `<p style="margin:0;color:#4b3d32;font-size:14px;line-height:1.65;">You're welcome to update your details and apply again in the future.</p>`,
      ctaLabel: "Visit CaterPro",
      ctaUrl: webUrl(),
    }),
  };
}

export function bookingRequestConfirmationEmail(booking) {
  const b = booking.toObject ? booking.toObject() : booking;
  return {
    subject: `We received your booking request ${b.bookingCode}`,
    html: layout({
      heading: "Your booking request has been sent",
      intro: `Thanks <strong>${escapeHtml(b.customerSnapshot.name)}</strong>! Your request for <strong>${escapeHtml(b.packageSnapshot.name)}</strong> was sent to ${escapeHtml(b.managerSnapshot.businessName)}. You'll be notified as soon as they respond.`,
      rows: [
        { label: "Booking code", value: b.bookingCode },
        { label: "Event date", value: formatDate(b.eventDate) },
        { label: "Guests", value: String(b.guestCount) },
        { label: "Total amount (fixed)", value: formatBDTEmail(b.totalAmount) },
      ],
      ctaLabel: "View your booking",
      ctaUrl: bookingLink(b, "customer"),
      note: "No payment is required yet. You can cancel this request while it is still pending.",
    }),
  };
}
