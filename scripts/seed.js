/**
 * Seed the CaterPro database with demo data.
 *
 * Usage (with the frontend running — Better Auth creates the accounts):
 *   npm run seed
 *
 * What it does (idempotent — safe to run again):
 *  1. Creates/keeps the admin, demo manager and demo customer accounts via Better Auth.
 *  2. Promotes the admin, makes the manager a Catering Manager + business profile.
 *  3. Upserts 5 catering categories.
 *  4. Seeds 9 packages with full menus (only once).
 *  5. Seeds demo bookings across every status, paid transactions and reviews (only once).
 */
import { connectDB, disconnectDB } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import { User } from "../src/models/User.js";
import { ManagerProfile } from "../src/models/ManagerProfile.js";
import { Category } from "../src/models/Category.js";
import { Package } from "../src/models/Package.js";
import { Booking } from "../src/models/Booking.js";
import { Transaction } from "../src/models/Transaction.js";
import { Review } from "../src/models/Review.js";
import { generateBookingCode, generateSlug, generateTransactionId } from "../src/utils/generators.js";

const WEB = env.betterAuthUrl;

const unsplash = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1100&q=80`;

const ACCOUNTS = {
  admin: {
    name: "CaterPro Admin",
    email: env.seed.adminEmail || "admin@caterpro.com",
    password: env.seed.adminPassword || "Admin@12345",
    phone: "01700000001",
  },
  manager: {
    name: "Tanvir Rahman",
    email: env.seed.demoManagerEmail || "manager@caterpro.com",
    password: env.seed.demoManagerPassword || "Manager@12345",
    phone: "01700000002",
  },
  customer: {
    name: "Ayesha Siddika",
    email: env.seed.demoCustomerEmail || "customer@caterpro.com",
    password: env.seed.demoCustomerPassword || "Customer@12345",
    phone: "01700000003",
  },
  reviewer1: { name: "Rafiq Hasan", email: "rafiq@caterpro.com", password: "Reviewer@12345", phone: "01700000004" },
  reviewer2: { name: "Nusrat Jahan", email: "nusrat@caterpro.com", password: "Reviewer@12345", phone: "01700000005" },
};

const CATEGORIES = [
  {
    name: "Wedding Catering",
    description: "Grand feasts for your big day — from kacchi biryani to festive desserts.",
    image: unsplash("photo-1519225421980-715cb0215aed"),
    icon: "Heart",
  },
  {
    name: "Corporate Catering",
    description: "Polished lunch boxes, buffets and refreshments for meetings and conferences.",
    image: unsplash("photo-1511578314322-379afb476865"),
    icon: "Briefcase",
  },
  {
    name: "Birthday Party Catering",
    description: "Fun, crowd-pleasing menus and sweet treats for every age.",
    image: unsplash("photo-1530103862676-de8c9debad1d"),
    icon: "Cake",
  },
  {
    name: "Outdoor Event Catering",
    description: "Live grills, picnic platters and easy-to-serve menus for open-air events.",
    image: unsplash("photo-1476224203421-9ac39bcb3327"),
    icon: "Trees",
  },
  {
    name: "Family Gathering Catering",
    description: "Homely, generous spreads for reunions, aqiqahs and get-togethers.",
    image: unsplash("photo-1504674900247-0877df9cc836"),
    icon: "Users",
  },
];

const item = (name, description, foodCategory, image) => ({ name, description, foodCategory, image });

const PACKAGES = [
  {
    name: "Royal Wedding Kacchi Feast",
    category: "wedding-catering",
    description:
      "Our signature wedding menu built around aromatic mutton kacchi biryani, tender chicken roast and borhani. Designed for large celebrations and served buffet-style with traditional desserts.",
    image: unsplash("photo-1563379091339-03b21ab4a4f8"),
    pricePerPerson: 850,
    minGuests: 100,
    isFeatured: true,
    additionalInfo: "Served buffet-style. Includes serving staff for events with 150+ guests. Booking confirmed subject to date availability.",
    menuItems: [
      item("Mutton Kacchi Biryani", "Slow-cooked aromatic basmati rice with tender mutton and potatoes.", "Main Course", unsplash("photo-1563379091339-03b21ab4a4f8")),
      item("Chicken Roast", "Whole-spiced roasted chicken leg piece in rich gravy.", "Main Course", unsplash("photo-1585937421612-70a008356fbe")),
      item("Borhani", "Traditional spiced yogurt drink with mint.", "Beverage", unsplash("photo-1544145945-f90425340c7e")),
      item("Jali Kabab", "Pan-fried minced beef kababs with aromatic spices.", "Appetizer", unsplash("photo-1529193591184-b1d58069ecdd")),
      item("Shahi Firni", "Creamy rice pudding topped with pistachios.", "Dessert", unsplash("photo-1551024506-0bccd828d307")),
      item("Salad & Borhani Platter", "Fresh garden salad with lemon wedges and green chilies.", "Appetizer", unsplash("photo-1512621776951-a57141f2eefd")),
    ],
  },
  {
    name: "Elegant Wedding Buffet Deluxe",
    category: "wedding-catering",
    description:
      "A complete polao-and-roast wedding buffet with fish fry, mixed vegetables and two desserts. Elegant enough for hotel-style receptions and generous enough for big families.",
    image: unsplash("photo-1519225421980-715cb0215aed"),
    pricePerPerson: 1200,
    minGuests: 150,
    isFeatured: true,
    additionalInfo: "Live serving counters available on request. Vegetarian-only version available for 10% less.",
    menuItems: [
      item("Chicken Polao", "Fragrant morog polao with ghee and whole spices.", "Main Course", unsplash("photo-1512058564366-18510be2db19")),
      item("Roast Chicken Curry", "Signature wedding-style roast chicken in creamy gravy.", "Main Course", unsplash("photo-1585937421612-70a008356fbe")),
      item("Rui Fish Fry", "Crispy fried river fish fillets with kasundi dip.", "Appetizer", unsplash("photo-1541014741259-de529411b96a")),
      item("Mixed Vegetable", "Seasonal vegetables cooked in mild spices.", "Main Course", unsplash("photo-1512621776951-a57141f2eefd")),
      item("Borhani", "Chilled spiced yogurt drink.", "Beverage", unsplash("photo-1513558161293-cdaf765ed2fd")),
      item("Shahi Tukda", "Royal bread pudding with rabri and nuts.", "Dessert", unsplash("photo-1565958011703-44f9829ba187")),
      item("Firni", "Traditional creamy rice pudding.", "Dessert", unsplash("photo-1551024506-0bccd828d307")),
    ],
  },
  {
    name: "Corporate Executive Lunch Box",
    category: "corporate-catering",
    description:
      "Neatly packed executive lunch boxes with polao, chicken curry, egg, salad and a sweet. Delivered on time to your office, training session or conference — individually portioned and hygienic.",
    image: unsplash("photo-1505373877841-8d25f7d46678"),
    pricePerPerson: 480,
    minGuests: 30,
    isFeatured: true,
    additionalInfo: "Disposable eco-friendly boxes included. Delivery within Dhaka city. Order at least 48 hours in advance.",
    menuItems: [
      item("Chicken Polao", "Lightly spiced polao rice.", "Main Course", unsplash("photo-1512058564366-18510be2db19")),
      item("Chicken Curry", "Boneless chicken curry in mild gravy.", "Main Course", unsplash("photo-1585937421612-70a008356fbe")),
      item("Boiled Egg", "One whole egg per box.", "Other", ""),
      item("Fresh Salad", "Cucumber, tomato and lettuce.", "Appetizer", unsplash("photo-1512621776951-a57141f2eefd")),
      item("Bottled Water", "500ml sealed water bottle.", "Beverage", ""),
      item("Mishti Doi", "Sweet yogurt cup.", "Dessert", unsplash("photo-1488477181946-6428a0291777")),
    ],
  },
  {
    name: "Corporate Conference Tea & Snacks",
    category: "corporate-catering",
    description:
      "Keep attendees refreshed through long meetings with assorted sandwiches, samosas, cookies and unlimited tea and coffee. Set up as a self-serve refreshment station at your venue.",
    image: unsplash("photo-1511578314322-379afb476865"),
    pricePerPerson: 320,
    minGuests: 40,
    additionalInfo: "Includes disposable cups, napkins and a serving table setup. Morning or afternoon slot.",
    menuItems: [
      item("Chicken Sandwich", "Soft triangle sandwich with chicken spread.", "Snacks", unsplash("photo-1528735602780-2552fd46c7af")),
      item("Vegetable Samosa", "Crispy samosas with spicy potato filling.", "Snacks", unsplash("photo-1601050690597-df0568f70950")),
      item("Butter Cookies", "Assorted butter cookies.", "Snacks", unsplash("photo-1499636136210-6f4ee915583e")),
      item("Masala Tea", "Hot milk tea served in flasks.", "Beverage", unsplash("photo-1544787219-7f47ccb76574")),
      item("Coffee", "Instant coffee with sugar and creamer.", "Beverage", unsplash("photo-1509042239860-f550ce710b93")),
    ],
  },
  {
    name: "Birthday Bash Menu",
    category: "birthday-party-catering",
    description:
      "A joyful party spread with chicken fried rice, crispy chicken strips, mozzarella sticks and a creamy birthday cake. Kids and adults both love it — perfect for home parties and rooftop celebrations.",
    image: unsplash("photo-1530103862676-de8c9debad1d"),
    pricePerPerson: 650,
    minGuests: 30,
    isFeatured: true,
    additionalInfo: "The cake flavour can be customised (vanilla, chocolate or red velvet) — mention it in your special instructions.",
    menuItems: [
      item("Chicken Fried Rice", "Wok-tossed rice with chicken and vegetables.", "Main Course", unsplash("photo-1603133872878-684f208fb84b")),
      item("Crispy Chicken Strips", "Golden fried chicken strips with mayo dip.", "Appetizer", unsplash("photo-1541014741259-de529411b96a")),
      item("Mozzarella Sticks", "Stretchy cheese sticks with tomato salsa.", "Appetizer", unsplash("photo-1531749668029-2db88e4276c7")),
      item("Coleslaw Salad", "Creamy coleslaw with fresh vegetables.", "Appetizer", unsplash("photo-1512621776951-a57141f2eefd")),
      item("Chocolate Birthday Cake", "Moist chocolate cake with ganache.", "Dessert", unsplash("photo-1578985545062-69928b1d9587")),
      item("Soft Drinks", "Chilled soft drinks served by the glass.", "Beverage", unsplash("photo-1513558161293-cdaf765ed2fd")),
    ],
  },
  {
    name: "Outdoor BBQ & Grill Platter",
    category: "outdoor-event-catering",
    description:
      "Live charcoal grill experience with chicken tikka, beef seekh kabab, grilled corn and butter naan. Our grill masters set up on-site and serve hot, smoky platters right off the fire.",
    image: unsplash("photo-1529193591184-b1d58069ecdd"),
    pricePerPerson: 950,
    minGuests: 50,
    additionalInfo: "Requires an open outdoor space with ventilation. Grill setup and chef included.",
    menuItems: [
      item("Chicken Tikka", "Charcoal-grilled yogurt-marinated chicken pieces.", "Main Course", unsplash("photo-1529193591184-b1d58069ecdd")),
      item("Beef Seekh Kabab", "Minced beef kababs grilled on skewers.", "Main Course", unsplash("photo-1544025162-d76694265947")),
      item("Grilled Corn", "Charred corn with lemon and chaat masala.", "Snacks", ""),
      item("Butter Naan", "Soft naan brushed with butter.", "Main Course", unsplash("photo-1565557623262-b51c2513a641")),
      item("Mint Chutney & Salad", "House mint chutney with onion salad.", "Appetizer", unsplash("photo-1512621776951-a57141f2eefd")),
      item("Lemon Mint Cooler", "Fresh lemons and mint over ice.", "Beverage", unsplash("photo-1513558161293-cdaf765ed2fd")),
    ],
  },
  {
    name: "Family Gathering Homely Feast",
    category: "family-gathering-catering",
    description:
      "Comforting home-style meals for family reunions and get-togethers — chicken curry, dal, seasonal vegetables, rice and mishti doi. Tastes like a Sunday lunch at home, without the cooking.",
    image: unsplash("photo-1504674900247-0877df9cc836"),
    pricePerPerson: 520,
    minGuests: 25,
    additionalInfo: "Vegetarian option available on request. Delivery in large food-grade containers.",
    menuItems: [
      item("Steamed Basmati Rice", "Fluffy long-grain rice.", "Main Course", ""),
      item("Deshi Chicken Curry", "Home-style chicken curry with potatoes.", "Main Course", unsplash("photo-1585937421612-70a008356fbe")),
      item("Yellow Dal", "Comforting lentil soup with ghee tempering.", "Main Course", unsplash("photo-1547592180-85f173990554")),
      item("Seasonal Mix Vegetable", "Fresh vegetables in light spices.", "Main Course", unsplash("photo-1512621776951-a57141f2eefd")),
      item("Mishti Doi", "Sweet yogurt in clay cups.", "Dessert", unsplash("photo-1488477181946-6428a0291777")),
      item("Lemon Water", "Fresh lemonade.", "Beverage", unsplash("photo-1513558161293-cdaf765ed2fd")),
    ],
  },
  {
    name: "Premium Wedding Grand Buffet",
    category: "wedding-catering",
    description:
      "An indulgent premium wedding experience: kacchi, roast, prawn, live pasta station and a dessert bar with jorda, firni and ice cream. Ideal for 300+ guest receptions and destination weddings.",
    image: unsplash("photo-1511795409834-ef04bbd61622"),
    pricePerPerson: 1800,
    minGuests: 200,
    additionalInfo: "Includes uniformed serving staff, premium crockery and 2 live counters. Menu tasting available before the event.",
    menuItems: [
      item("Mutton Kacchi Biryani", "Signature slow-cooked kacchi.", "Main Course", unsplash("photo-1563379091339-03b21ab4a4f8")),
      item("Special Chicken Roast", "Whole-leg roast chicken in rich gravy.", "Main Course", unsplash("photo-1585937421612-70a008356fbe")),
      item("Prawn Malai Curry", "Creamy coconut prawn curry.", "Main Course", unsplash("photo-1547592180-85f173990554")),
      item("Jorda", "Sweet saffron rice with nuts and raisins.", "Dessert", unsplash("photo-1551024506-0bccd828d307")),
      item("Shahi Firni", "Creamy rice pudding topped with pistachios.", "Dessert", unsplash("photo-1488477181946-6428a0291777")),
      item("Live Pasta Counter", "Pasta cooked to order with two sauces.", "Main Course", unsplash("photo-1473093295043-cdd812d0e601")),
      item("Fresh Juice Bar", "Mango, lemon and watermelon juices.", "Beverage", unsplash("photo-1544145945-f90425340c7e")),
    ],
  },
  {
    name: "Kids Birthday Fun Box",
    category: "birthday-party-catering",
    description:
      "Fun-sized party food for the little ones: mini burgers, chicken nuggets, french fries, fruit cups and chocolate cupcakes. Bright, bite-sized and easy for kids to enjoy at any birthday party.",
    image: unsplash("photo-1464349095431-e9a21285b5f3"),
    pricePerPerson: 380,
    minGuests: 20,
    additionalInfo: "Nut-free preparation. Please mention any allergies in your special instructions.",
    menuItems: [
      item("Mini Chicken Burger", "Sliders with chicken patty and cheese.", "Main Course", unsplash("photo-1568901346375-23c9450c58cd")),
      item("Chicken Nuggets", "Crunchy bite-sized nuggets.", "Snacks", unsplash("photo-1562967914-608f82629710")),
      item("French Fries", "Golden salted fries.", "Snacks", unsplash("photo-1573080496219-bb080dd4f877")),
      item("Fruit Cup", "Seasonal fruits cut into bite-sized pieces.", "Dessert", unsplash("photo-1490474418585-ba9bad8fd0ea")),
      item("Chocolate Cupcake", "Mini cupcakes with frosting.", "Dessert", unsplash("photo-1578985545062-69928b1d9587")),
      item("Mango Juice", "Chilled mango juice boxes.", "Beverage", unsplash("photo-1544145945-f90425340c7e")),
    ],
  },
];

const daysFromNow = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(12, 0, 0, 0);
  return date;
};

/** Register a user through Better Auth, or reuse the existing account. */
async function ensureUser(account) {
  try {
    const response = await fetch(`${WEB}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: WEB },
      body: JSON.stringify({
        name: account.name,
        email: account.email,
        password: account.password,
        phone: account.phone,
      }),
    });
    if (!response.ok && response.status !== 422) {
      const text = await response.text();
      console.warn(`[seed] sign-up for ${account.email} returned ${response.status}: ${text.slice(0, 150)}`);
    }
  } catch (error) {
    console.warn(`[seed] could not reach ${WEB} to sign up ${account.email}: ${error.message}`);
  }

  const user = await User.findOne({ email: account.email.toLowerCase() });
  if (!user) {
    throw new Error(
      `Could not create or find "${account.email}". Start the frontend (${WEB}) before running the seed, or register the account manually.`
    );
  }
  return user;
}

async function main() {
  await connectDB();

  // ---------------------------------------------------------------- accounts
  const admin = await ensureUser(ACCOUNTS.admin);
  await User.updateOne({ _id: admin._id }, { $set: { role: "admin", isActive: true } });

  const manager = await ensureUser(ACCOUNTS.manager);
  await User.updateOne({ _id: manager._id }, { $set: { role: "manager", isActive: true } });

  const customer = await ensureUser(ACCOUNTS.customer);
  await User.updateOne({ _id: customer._id }, { $set: { role: "customer", isActive: true } });

  const reviewer1 = await ensureUser(ACCOUNTS.reviewer1);
  const reviewer2 = await ensureUser(ACCOUNTS.reviewer2);
  await User.updateMany(
    { _id: { $in: [reviewer1._id, reviewer2._id] } },
    { $set: { role: "customer", isActive: true } }
  );

  const profile = await ManagerProfile.findOneAndUpdate(
    { userId: manager._id },
    {
      $set: {
        businessName: "Royal Spice Caterers",
        description:
          "A family-run catering house in Dhaka serving weddings, corporate events and family celebrations since 2012. Known for our kacchi biryani, live grills and punctual service.",
        contactNumber: "01711223344",
        address: "House 42, Road 11, Banani, Dhaka 1213",
        businessImage: unsplash("photo-1414235077428-338989a2e8c0"),
      },
    },
    { upsert: true, returnDocument: "after" }
  );
  console.log("✔ Accounts ready (admin, manager, customers)");

  // -------------------------------------------------------------- categories
  const categoryBySlug = {};
  for (const category of CATEGORIES) {
    const slug = generateSlug(category.name);
    const doc = await Category.findOneAndUpdate(
      { slug },
      { $set: { name: category.name, slug, description: category.description, image: category.image, icon: category.icon } },
      { upsert: true, returnDocument: "after" }
    );
    categoryBySlug[slug] = doc;
  }
  console.log(`✔ Categories ready (${Object.keys(categoryBySlug).length})`);

  // ---------------------------------------------------------------- packages
  const createdPackages = [];
  for (const data of PACKAGES) {
    const existing = await Package.findOne({ managerId: manager._id, name: data.name });
    if (existing) {
      createdPackages.push(existing);
      continue;
    }
    const category = categoryBySlug[data.category];
    if (!category) continue;

    const pkg = await Package.create({
      managerId: manager._id,
      name: data.name,
      description: data.description,
      categoryId: category._id,
      image: data.image,
      gallery: [],
      pricePerPerson: data.pricePerPerson,
      minGuests: data.minGuests,
      menuItems: data.menuItems,
      additionalInfo: data.additionalInfo ?? "",
      isPublished: true,
      isHidden: false,
      isDeleted: false,
      isFeatured: Boolean(data.isFeatured),
    });
    createdPackages.push(pkg);
  }
  console.log(`✔ Packages ready (${createdPackages.length})`);

  // -------------------------------------------- bookings, payments & reviews
  {
    // Reset the demo participants' transactional data so every seed run is deterministic.
    const demoCustomerIds = [customer._id, reviewer1._id, reviewer2._id];
    await Promise.all([
      Booking.deleteMany({ customerId: { $in: demoCustomerIds } }),
      Transaction.deleteMany({ customerId: { $in: demoCustomerIds } }),
      Review.deleteMany({ customerId: { $in: demoCustomerIds } }),
    ]);
    await Package.updateMany({ managerId: manager._id }, { $set: { ratingAvg: 0, ratingCount: 0 } });

    const pkgByName = new Map(createdPackages.map((pkg) => [pkg.name, pkg]));
    const snap = (pkg) => ({
      managerId: manager._id,
      packageId: pkg._id,
      managerSnapshot: {
        businessName: profile.businessName,
        contactNumber: profile.contactNumber,
        address: profile.address,
      },
      packageSnapshot: {
        name: pkg.name,
        image: pkg.image,
        pricePerPerson: pkg.pricePerPerson,
        minGuests: pkg.minGuests,
        categoryName: CATEGORIES.find((c) => generateSlug(c.name) === PACKAGES.find((p) => p.name === pkg.name)?.category)?.name ?? "",
        menuItems: pkg.menuItems.map((m) => ({ name: m.name, description: m.description, foodCategory: m.foodCategory, image: m.image })),
        additionalInfo: pkg.additionalInfo ?? "",
      },
    });

    async function createBooking({ user, pkg, status, paymentStatus = "unpaid", eventType, eventDate, guestCount, createdDaysAgo = 1, history, rejectionReason = "", cancellationReason = "", issue }) {
      const totalAmount = pkg.pricePerPerson * guestCount;
      const created = daysFromNow(-createdDaysAgo);
      const booking = await Booking.create({
        bookingCode: generateBookingCode(),
        customerId: user._id,
        ...snap(pkg),
        customerSnapshot: { name: user.name, email: user.email, phone: user.phone ?? "" },
        eventType,
        eventDate,
        eventLocation: "Grand Ballroom, Pan Pacific Sonargaon, Dhaka",
        guestCount,
        specialInstructions: "",
        totalAmount,
        status,
        paymentStatus,
        rejectionReason,
        cancellationReason,
        statusHistory: history.map((entry) => ({ status: entry.status, at: daysFromNow(-entry.daysAgo), by: entry.by })),
        issue: issue ?? { isFlagged: false, status: "none" },
        paidAt: paymentStatus === "paid" ? daysFromNow(-(history[history.length - 1].daysAgo - 1)) : undefined,
        createdAt: created,
        updatedAt: created,
      });
      // Persist the intended createdAt/updatedAt (Mongoose timestamps otherwise reset them).
      await Booking.collection.updateOne({ _id: booking._id }, { $set: { createdAt: created, updatedAt: created } });
      return booking;
    }

    // 1) Pending request
    await createBooking({
      user: customer,
      pkg: pkgByName.get("Royal Wedding Kacchi Feast"),
      status: "pending",
      eventType: "Wedding",
      eventDate: daysFromNow(28),
      guestCount: 250,
      createdDaysAgo: 1,
      history: [{ status: "pending", daysAgo: 1, by: "customer" }],
    });

    // 2) Confirmed event (upcoming)
    await createBooking({
      user: customer,
      pkg: pkgByName.get("Corporate Executive Lunch Box"),
      status: "confirmed",
      eventType: "Corporate",
      eventDate: daysFromNow(14),
      guestCount: 60,
      createdDaysAgo: 4,
      history: [
        { status: "pending", daysAgo: 4, by: "customer" },
        { status: "confirmed", daysAgo: 3, by: "manager" },
      ],
    });

    // 3) Preparing event
    await createBooking({
      user: customer,
      pkg: pkgByName.get("Birthday Bash Menu"),
      status: "preparing",
      eventType: "Birthday",
      eventDate: daysFromNow(5),
      guestCount: 45,
      createdDaysAgo: 8,
      history: [
        { status: "pending", daysAgo: 8, by: "customer" },
        { status: "confirmed", daysAgo: 7, by: "manager" },
        { status: "preparing", daysAgo: 1, by: "manager" },
      ],
    });

    // 4) Event in progress today
    await createBooking({
      user: customer,
      pkg: pkgByName.get("Outdoor BBQ & Grill Platter"),
      status: "in_progress",
      eventType: "Outdoor",
      eventDate: daysFromNow(0),
      guestCount: 80,
      createdDaysAgo: 12,
      history: [
        { status: "pending", daysAgo: 12, by: "customer" },
        { status: "confirmed", daysAgo: 11, by: "manager" },
        { status: "preparing", daysAgo: 3, by: "manager" },
        { status: "in_progress", daysAgo: 0, by: "manager" },
      ],
    });

    // 5) Completed but UNPAID -> "Awaiting Payment"
    await createBooking({
      user: customer,
      pkg: pkgByName.get("Family Gathering Homely Feast"),
      status: "completed",
      eventType: "Family Gathering",
      eventDate: daysFromNow(-6),
      guestCount: 40,
      createdDaysAgo: 20,
      history: [
        { status: "pending", daysAgo: 20, by: "customer" },
        { status: "confirmed", daysAgo: 19, by: "manager" },
        { status: "preparing", daysAgo: 9, by: "manager" },
        { status: "in_progress", daysAgo: 6, by: "manager" },
        { status: "completed", daysAgo: 6, by: "manager" },
      ],
    });

    // 6) Completed + PAID + review (demo customer)
    const paidBooking1 = await createBooking({
      user: customer,
      pkg: pkgByName.get("Elegant Wedding Buffet Deluxe"),
      status: "completed",
      paymentStatus: "paid",
      eventType: "Wedding",
      eventDate: daysFromNow(-22),
      guestCount: 180,
      createdDaysAgo: 40,
      history: [
        { status: "pending", daysAgo: 40, by: "customer" },
        { status: "confirmed", daysAgo: 39, by: "manager" },
        { status: "preparing", daysAgo: 29, by: "manager" },
        { status: "in_progress", daysAgo: 22, by: "manager" },
        { status: "completed", daysAgo: 22, by: "manager" },
      ],
    });

    // 7) Completed + PAID + review (reviewer 1)
    const paidBooking2 = await createBooking({
      user: reviewer1,
      pkg: pkgByName.get("Premium Wedding Grand Buffet"),
      status: "completed",
      paymentStatus: "paid",
      eventType: "Wedding",
      eventDate: daysFromNow(-35),
      guestCount: 260,
      createdDaysAgo: 55,
      history: [
        { status: "pending", daysAgo: 55, by: "customer" },
        { status: "confirmed", daysAgo: 54, by: "manager" },
        { status: "preparing", daysAgo: 42, by: "manager" },
        { status: "in_progress", daysAgo: 35, by: "manager" },
        { status: "completed", daysAgo: 35, by: "manager" },
      ],
    });

    // 8) Completed + PAID + review (reviewer 2)
    const paidBooking3 = await createBooking({
      user: reviewer2,
      pkg: pkgByName.get("Kids Birthday Fun Box"),
      status: "completed",
      paymentStatus: "paid",
      eventType: "Birthday",
      eventDate: daysFromNow(-12),
      guestCount: 50,
      createdDaysAgo: 30,
      history: [
        { status: "pending", daysAgo: 30, by: "customer" },
        { status: "confirmed", daysAgo: 29, by: "manager" },
        { status: "preparing", daysAgo: 15, by: "manager" },
        { status: "in_progress", daysAgo: 12, by: "manager" },
        { status: "completed", daysAgo: 12, by: "manager" },
      ],
    });

    // 9) Rejected request
    await createBooking({
      user: customer,
      pkg: pkgByName.get("Corporate Conference Tea & Snacks"),
      status: "rejected",
      eventType: "Corporate",
      eventDate: daysFromNow(10),
      guestCount: 50,
      createdDaysAgo: 6,
      rejectionReason: "Sorry, our team is already fully booked for another event on that date.",
      history: [
        { status: "pending", daysAgo: 6, by: "customer" },
        { status: "rejected", daysAgo: 5, by: "manager" },
      ],
    });

    // 10) Cancelled request
    await createBooking({
      user: customer,
      pkg: pkgByName.get("Corporate Conference Tea & Snacks"),
      status: "cancelled",
      eventType: "Corporate",
      eventDate: daysFromNow(21),
      guestCount: 45,
      createdDaysAgo: 3,
      cancellationReason: "Cancelled by customer",
      history: [
        { status: "pending", daysAgo: 3, by: "customer" },
        { status: "cancelled", daysAgo: 2, by: "customer" },
      ],
    });

    // Paid transactions for the three paid bookings (two months of revenue for charts).
    for (const [booking, paidDaysAgo] of [
      [paidBooking1, 21],
      [paidBooking2, 34],
      [paidBooking3, 11],
    ]) {
      const rate = env.stripe.bdtPerUsd || 120;
      const chargedAmountUsd = Math.max(0.5, Math.round((booking.totalAmount / rate) * 100) / 100);
      const tx = await Transaction.create({
        transactionId: generateTransactionId(),
        bookingId: booking._id,
        bookingCode: booking.bookingCode,
        packageName: booking.packageSnapshot.name,
        customerName: booking.customerSnapshot.name,
        customerId: booking.customerId,
        managerId: booking.managerId,
        amountBDT: booking.totalAmount,
        currency: "usd",
        chargedAmountUsd,
        exchangeRate: rate,
        method: "stripe_checkout",
        status: "paid",
        stripePaymentIntentId: `pi_seed_${generateTransactionId().slice(-8)}`,
        paidAt: daysFromNow(-paidDaysAgo),
      });
      await Transaction.collection.updateOne({ _id: tx._id }, { $set: { createdAt: daysFromNow(-paidDaysAgo), updatedAt: daysFromNow(-paidDaysAgo) } });
    }

    // Reviews (testimonials on the home page come from rating >= 4 reviews)
    const REVIEWS = [
      { booking: paidBooking1, rating: 5, comment: "The polao and roast were absolutely delicious and the team served 180 guests without a single delay. Our relatives are still talking about the food!" },
      { booking: paidBooking2, rating: 5, comment: "Worth every taka. The live pasta counter and dessert bar made our reception feel truly premium. Highly recommended for big weddings." },
      { booking: paidBooking3, rating: 4, comment: "The kids loved the mini burgers and cupcakes, and everything arrived right on time. Great value for a birthday party." },
    ];
    for (const review of REVIEWS) {
      const b = review.booking;
      await Review.create({
        bookingId: b._id,
        customerId: b.customerId,
        managerId: b.managerId,
        packageId: b.packageId,
        customerName: b.customerSnapshot.name,
        customerImage: "",
        packageName: b.packageSnapshot.name,
        rating: review.rating,
        comment: review.comment,
      });
      // Recalculate package rating from reviews
      const packageId = b.packageId;
      const stats = await Review.aggregate([
        { $match: { packageId } },
        { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } },
      ]);
      if (stats[0]) {
        await Package.updateOne(
          { _id: packageId },
          { $set: { ratingAvg: Math.round(stats[0].avg * 10) / 10, ratingCount: stats[0].count } }
        );
      }
    }

    console.log("✔ Demo bookings, transactions and reviews created");
  }

  console.log("\n================ CaterPro demo logins ================");
  console.log(`Admin    : ${ACCOUNTS.admin.email} / ${ACCOUNTS.admin.password}`);
  console.log(`Manager  : ${ACCOUNTS.manager.email} / ${ACCOUNTS.manager.password}`);
  console.log(`Customer : ${ACCOUNTS.customer.email} / ${ACCOUNTS.customer.password}`);
  console.log("======================================================\n");

  await disconnectDB();
  process.exit(0);
}

main().catch(async (error) => {
  console.error("[seed] Failed:", error);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
