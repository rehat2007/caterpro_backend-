import PDFDocument from "pdfkit";

/**
 * Quotation PDF generator (PDFKit, standard Helvetica fonts).
 * NOTE: the ৳ glyph is not available in the built-in PDF fonts, so amounts are
 * written as "BDT 12,000" inside the document.
 */

const BRAND = {
  espresso: "#231A14",
  cream: "#FBF6EE",
  saffron: "#E08A1E",
  paprika: "#C8452B",
  muted: "#7B6A5A",
  border: "#E8DCCB",
  soft: "#FBEEDB",
  creamMuted: "#C4B3A1",
};

const STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  preparing: "Preparation",
  in_progress: "In Progress",
  completed: "Completed",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const FOOD_CATEGORY_ORDER = ["Appetizer", "Main Course", "Dessert", "Beverage", "Snacks", "Other"];

const MARGIN = 50;

function money(value) {
  return `BDT ${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value ?? 0)}`;
}

function longDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function drawSectionTitle(doc, text, y) {
  doc.font("Helvetica-Bold").fontSize(9).fillColor(BRAND.paprika);
  doc.text(text.toUpperCase(), MARGIN, y, { characterSpacing: 1.2 });
  doc.moveTo(MARGIN, y + 15).lineTo(doc.page.width - MARGIN, y + 15).lineWidth(0.7).strokeColor(BRAND.border).stroke();
  return y + 25;
}

/** Make sure `needed` points of vertical space exist, otherwise add a page. */
function ensureSpace(doc, y, needed) {
  const bottomLimit = doc.page.height - 80;
  if (y + needed > bottomLimit) {
    doc.addPage();
    return MARGIN + 10;
  }
  return y;
}

function renderQuotation(doc, b) {
  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - MARGIN * 2;
  const rightColX = pageWidth / 2 + 15;
  const rightColWidth = pageWidth - MARGIN - rightColX;

  // ------------------------------------------------------------------ Header band
  doc.rect(0, 0, pageWidth, 100).fill(BRAND.espresso);

  doc.font("Helvetica-Bold").fontSize(26);
  doc.fillColor(BRAND.cream).text("Cater", MARGIN, 30, { continued: true });
  doc.fillColor(BRAND.saffron).text("Pro");
  doc.font("Helvetica").fontSize(8.5).fillColor(BRAND.creamMuted);
  doc.text("CATERING SERVICE MANAGEMENT PLATFORM", MARGIN, 64, { characterSpacing: 1.4 });

  doc.font("Helvetica-Bold").fontSize(11).fillColor(BRAND.cream);
  doc.text("CATERING QUOTATION", MARGIN, 30, { width: contentWidth, align: "right", characterSpacing: 1.2 });
  doc.font("Helvetica").fontSize(8.5).fillColor(BRAND.creamMuted);
  doc.text(`Quotation No: ${b.bookingCode}`, MARGIN, 50, { width: contentWidth, align: "right" });
  doc.text(`Issued: ${longDate(new Date())}`, MARGIN, 64, { width: contentWidth, align: "right" });

  let y = 122;

  // ------------------------------------------------------------------ Status pill (right) + intro
  doc.font("Helvetica-Bold").fontSize(16).fillColor(BRAND.espresso);
  doc.text("Booking Quotation", MARGIN, y);
  doc.font("Helvetica").fontSize(9).fillColor(BRAND.muted);
  doc.text(
    "This quotation confirms the fixed-price catering package, menu and event details below.",
    MARGIN,
    y + 22,
    { width: contentWidth - 130 }
  );

  // Status badge
  const statusText = (STATUS_LABELS[b.status] ?? b.status).toUpperCase();
  const badgeWidth = doc.font("Helvetica-Bold").fontSize(8).widthOfString(statusText) + 22;
  const badgeX = pageWidth - MARGIN - badgeWidth;
  doc.roundedRect(badgeX, y + 2, badgeWidth, 20, 10).fill(BRAND.soft);
  doc.fillColor(BRAND.espresso).font("Helvetica-Bold").fontSize(8).text(statusText, badgeX, y + 8, { width: badgeWidth, align: "center", characterSpacing: 0.8 });

  y += 56;

  // ------------------------------------------------------------------ Customer + Manager blocks
  const leftColWidth = pageWidth / 2 - MARGIN - 15;

  doc.font("Helvetica-Bold").fontSize(8).fillColor(BRAND.paprika).text("PREPARED FOR", MARGIN, y, { characterSpacing: 1 });
  doc.font("Helvetica-Bold").fontSize(12).fillColor(BRAND.espresso).text(b.customerSnapshot?.name || "Customer", MARGIN, y + 16, { width: leftColWidth });
  doc.font("Helvetica").fontSize(9).fillColor(BRAND.muted);
  let leftY = doc.y + 3;
  if (b.customerSnapshot?.email) { doc.text(b.customerSnapshot.email, MARGIN, leftY, { width: leftColWidth }); leftY = doc.y + 1; }
  if (b.customerSnapshot?.phone) { doc.text(b.customerSnapshot.phone, MARGIN, leftY, { width: leftColWidth }); leftY = doc.y + 1; }

  doc.font("Helvetica-Bold").fontSize(8).fillColor(BRAND.paprika).text("PREPARED BY", rightColX, y, { characterSpacing: 1 });
  doc.font("Helvetica-Bold").fontSize(12).fillColor(BRAND.espresso).text(b.managerSnapshot?.businessName || "CaterPro Partner", rightColX, y + 16, { width: rightColWidth });
  doc.font("Helvetica").fontSize(9).fillColor(BRAND.muted);
  let rightY = doc.y + 3;
  if (b.managerSnapshot?.address) { doc.text(b.managerSnapshot.address, rightColX, rightY, { width: rightColWidth }); rightY = doc.y + 1; }
  if (b.managerSnapshot?.contactNumber) { doc.text(b.managerSnapshot.contactNumber, rightColX, rightY, { width: rightColWidth }); rightY = doc.y + 1; }

  y = Math.max(leftY, rightY) + 14;

  // ------------------------------------------------------------------ Event details
  y = ensureSpace(doc, y, 140);
  y = drawSectionTitle(doc, "Event Details", y);

  const eventRows = [
    ["Event type", b.eventType],
    ["Event date", longDate(b.eventDate)],
    ["Venue / location", b.eventLocation],
    ["Guest count", `${b.guestCount} guests`],
  ];
  if (b.specialInstructions) eventRows.push(["Special instructions", b.specialInstructions]);

  for (const [label, value] of eventRows) {
    y = ensureSpace(doc, y, 30);
    doc.font("Helvetica").fontSize(9).fillColor(BRAND.muted).text(label, MARGIN, y, { width: 110 });
    doc.font("Helvetica-Bold").fontSize(9.5).fillColor(BRAND.espresso).text(String(value ?? "—"), MARGIN + 115, y, { width: contentWidth - 115 });
    y = Math.max(doc.y, y + 12) + 6;
  }

  y += 8;

  // ------------------------------------------------------------------ Package & pricing table
  y = ensureSpace(doc, y, 120);
  y = drawSectionTitle(doc, "Package & Pricing", y);

  const tableTop = y;
  const colPackage = MARGIN;
  const colPrice = MARGIN + 250;
  const colGuests = MARGIN + 350;
  const colAmount = MARGIN + 405;

  // Header row
  doc.rect(MARGIN, tableTop, contentWidth, 24).fill(BRAND.soft);
  doc.font("Helvetica-Bold").fontSize(8).fillColor(BRAND.espresso);
  doc.text("PACKAGE", colPackage + 10, tableTop + 8, { width: 230, characterSpacing: 0.6 });
  doc.text("PRICE / PERSON", colPrice, tableTop + 8, { width: 90, align: "right", characterSpacing: 0.6 });
  doc.text("GUESTS", colGuests, tableTop + 8, { width: 45, align: "right", characterSpacing: 0.6 });
  doc.text("AMOUNT", colAmount, tableTop + 8, { width: contentWidth - 415, align: "right", characterSpacing: 0.6 });

  y = tableTop + 34;
  doc.font("Helvetica-Bold").fontSize(10).fillColor(BRAND.espresso);
  doc.text(b.packageSnapshot?.name || "Catering package", colPackage, y, { width: 235 });
  const packageNameBottom = doc.y;
  if (b.packageSnapshot?.categoryName) {
    doc.font("Helvetica").fontSize(8).fillColor(BRAND.muted).text(b.packageSnapshot.categoryName, colPackage, packageNameBottom + 2, { width: 235 });
  }

  doc.font("Helvetica").fontSize(10).fillColor(BRAND.espresso);
  doc.text(money(b.packageSnapshot?.pricePerPerson), colPrice, y, { width: 90, align: "right" });
  doc.text(String(b.guestCount), colGuests, y, { width: 45, align: "right" });
  doc.font("Helvetica-Bold").text(money(b.totalAmount), colAmount, y, { width: contentWidth - 415, align: "right" });

  y = Math.max(doc.y, y + 14) + 14;
  doc.moveTo(MARGIN, y).lineTo(pageWidth - MARGIN, y).lineWidth(0.7).strokeColor(BRAND.border).stroke();
  y += 14;

  // Totals box + payment note
  const boxWidth = 210;
  const boxX = pageWidth - MARGIN - boxWidth;
  doc.roundedRect(boxX, y, boxWidth, 52, 8).fill(BRAND.espresso);
  doc.font("Helvetica").fontSize(7.5).fillColor(BRAND.creamMuted).text("TOTAL PAYABLE (FULL AMOUNT)", boxX + 14, y + 11, { width: boxWidth - 28, characterSpacing: 0.6 });
  doc.font("Helvetica-Bold").fontSize(16).fillColor(BRAND.cream).text(money(b.totalAmount), boxX + 14, y + 24, { width: boxWidth - 28, align: "right" });

  doc.font("Helvetica").fontSize(8.5).fillColor(BRAND.muted).text(
    "Fixed-price package: price per person × guest count.\nNo advance payment and no partial payment.",
    MARGIN,
    y + 8,
    { width: boxWidth - 20, lineGap: 2 }
  );

  y += 72;

  // ------------------------------------------------------------------ Menu items grouped by food category
  y = ensureSpace(doc, y, 90);
  y = drawSectionTitle(doc, `Included Menu Items (${b.packageSnapshot?.menuItems?.length ?? 0})`, y);

  const menuItems = b.packageSnapshot?.menuItems ?? [];
  const grouped = FOOD_CATEGORY_ORDER.map((category) => ({
    category,
    items: menuItems.filter((item) => (item.foodCategory || "Other") === category),
  })).filter((group) => group.items.length > 0);

  // Include any unknown categories at the end just in case.
  const known = new Set(FOOD_CATEGORY_ORDER);
  const others = menuItems.filter((item) => !known.has(item.foodCategory || "Other"));
  if (others.length > 0) grouped.push({ category: "Other", items: others });

  for (const group of grouped) {
    y = ensureSpace(doc, y, 46);
    doc.font("Helvetica-Bold").fontSize(8).fillColor(BRAND.saffron).text(group.category.toUpperCase(), MARGIN, y, { characterSpacing: 0.9 });
    y += 14;

    for (const item of group.items) {
      const description = item.description ? ` — ${item.description}` : "";
      const text = `${item.name}${description}`;
      doc.font("Helvetica").fontSize(9);
      const height = doc.heightOfString(text, { width: contentWidth - 14 }) + 3;
      y = ensureSpace(doc, y, height + 4);
      doc.fillColor(BRAND.espresso).text("•", MARGIN + 2, y, { width: 10 });
      doc.fillColor(BRAND.espresso).text(item.name, MARGIN + 14, y, { width: contentWidth - 14, continued: Boolean(description) });
      if (description) {
        doc.fillColor(BRAND.muted).font("Helvetica").text(description, { width: contentWidth - 14 });
      }
      y = Math.max(doc.y, y + 10) + 3;
    }
    y += 6;
  }

  y += 4;

  // ------------------------------------------------------------------ Payment terms
  y = ensureSpace(doc, y, 120);
  y = drawSectionTitle(doc, "Payment Terms & Notes", y);

  const terms = [
    "The total booking amount is fixed and calculated from the package price per person × guest count.",
    "No advance or partial payment is required. Payment is collected only after the catering service is completed.",
    "Once the catering manager marks the event as Completed, the customer can pay the full amount securely online from the booking page.",
    "Online payments are processed through Stripe Checkout (test mode). The BDT total is converted to USD at checkout.",
    "This quotation is system-generated and remains valid for the booking reference and event details shown above.",
  ];

  for (const term of terms) {
    const height = doc.font("Helvetica").fontSize(8.5).heightOfString(term, { width: contentWidth - 14 }) + 3;
    y = ensureSpace(doc, y, height + 6);
    doc.fillColor(BRAND.saffron).font("Helvetica").fontSize(8.5).text("•", MARGIN + 2, y, { width: 10 });
    doc.fillColor(BRAND.muted).text(term, MARGIN + 14, y, { width: contentWidth - 14, lineGap: 1.5 });
    y = Math.max(doc.y, y + 10) + 4;
  }

  // ------------------------------------------------------------------ Footers on every page
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    doc.page.margins.bottom = 0; // allow drawing in the bottom margin
    const footerY = doc.page.height - 42;

    doc.moveTo(MARGIN, footerY - 8).lineTo(pageWidth - MARGIN, footerY - 8).lineWidth(0.7).strokeColor(BRAND.border).stroke();
    doc.font("Helvetica").fontSize(7.5).fillColor(BRAND.muted);
    doc.text(
      `CaterPro · Catering Quotation ${b.bookingCode} · Generated ${new Date().toLocaleString("en-GB")}`,
      MARGIN,
      footerY,
      { width: contentWidth - 90, lineBreak: false }
    );
    doc.text(`Page ${i + 1} of ${range.count}`, pageWidth - MARGIN - 80, footerY, { width: 80, align: "right", lineBreak: false });
  }
}

/** Generate the quotation PDF for a booking and resolve with a Buffer. */
export function generateQuotationBuffer(booking) {
  return new Promise((resolve, reject) => {
    try {
      const b = booking.toObject ? booking.toObject() : booking;
      const doc = new PDFDocument({
        size: "A4",
        margin: MARGIN,
        bufferPages: true,
        info: {
          Title: `CaterPro Catering Quotation ${b.bookingCode}`,
          Author: "CaterPro",
          Subject: `Quotation for booking ${b.bookingCode}`,
        },
      });

      const chunks = [];
      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      renderQuotation(doc, b);
      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}
