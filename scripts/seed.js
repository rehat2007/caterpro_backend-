/**
 * Seed the CaterPro database with a rich, removable DEMO dataset so all three
 * dashboards (Customer, Catering Manager / "organization", Admin) are populated.
 *
 * Usage (the frontend must be running — accounts are created through Better Auth):
 *   npm run seed          # clears any previous demo data, then inserts a fresh demo dataset
 *   npm run seed:clear    # removes ONLY demo data (see scripts/demo-cleanup.js)
 *
 * How removal stays safe:
 *   - Demo accounts: users flagged `isDemo: true` (all listed in scripts/demo-config.js).
 *   - Categories / Packages / Bookings / Transactions / Reviews created here: `isDemo: true`.
 *   - Wishlists, notifications, manager profiles, partner requests, sessions and Better Auth
 *     accounts that belong to the demo users are deleted by user id.
 *   - Real accounts and anything they create are never touched.
 *
 * What gets created:
 *   7 demo accounts (1 admin, 2 catering managers, 4 customers)
 *   2 catering businesses, 5 categories, 13 packages with full menus
 *   12 completed & paid bookings across the last ~5 months (with 8 reviews)
 *   12 active/recent bookings covering every status (pending, confirmed, preparing,
 *      in progress, completed-unpaid "awaiting payment", rejected, cancelled)
 *   2 reported issues (1 open, 1 resolved), a pending partner application,
 *   wishlist items and in-app notifications for every demo account.
 */
import { connectDB, disconnectDB } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import { DEMO_ACCOUNTS } from "./demo-config.js";
import { clearDemoData } from "./demo-cleanup.js";
import { Booking } from "../src/models/Booking.js";
import { Category } from "../src/models/Category.js";
import { ManagerProfile } from "../src/models/ManagerProfile.js";
import { Notification } from "../src/models/Notification.js";
import { Package } from "../src/models/Package.js";
import { PartnerRequest } from "../src/models/PartnerRequest.js";
import { Review } from "../src/models/Review.js";
import { Transaction } from "../src/models/Transaction.js";
import { User } from "../src/models/User.js";
import { Wishlist } from "../src/models/Wishlist.js";
import { generateBookingCode, generateSlug, generateTransactionId } from "../src/utils/generators.js";

const WEB = env.betterAuthUrl;
const unsplash = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1100&q=80`;
const item = (name, description, foodCategory, image) => ({ name, description, foodCategory, image });

// ---------------------------------------------------------------------------
// Demo content
// ---------------------------------------------------------------------------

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

const MANAGER_PROFILES = {
  manager: {
    businessName: "Royal Spice Caterers",
    description:
      "A family-run catering house in Dhaka serving weddings, corporate events and family celebrations since 2012. Known for our kacchi biryani, live grills and punctual service.",
    contactNumber: "01711223344",
    address: "House 42, Road 11, Banani, Dhaka 1213",
    businessImage: unsplash("photo-1414235077428-338989a2e8c0"),
  },
  manager2: {
    businessName: "Shahi Dawat Catering",
    description:
      "Boutique catering for corporate lunches, mehendi nights and family dawats across Dhaka. A small team, home-style recipes and on-time delivery.",
    contactNumber: "01812345678",
    address: "House 7, Road 27, Dhanmondi, Dhaka 1209",
    businessImage: unsplash("photo-1555244162-803834f70033"),
  },
};

const PACKAGES = [
  // ------------------------------ Royal Spice Caterers (manager) ------------------------------
  {
    owner: "manager",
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
    owner: "manager",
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
    owner: "manager",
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
    owner: "manager",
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
    owner: "manager",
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
    owner: "manager",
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
    owner: "manager",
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
    owner: "manager",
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
    owner: "manager",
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

  // ------------------------------ Shahi Dawat Catering (manager2) ------------------------------
  {
    owner: "manager2",
    name: "Executive Meeting Lunch Platter",
    category: "corporate-catering",
    description:
      "A polished individual lunch platter for board meetings and training days: grilled chicken sandwich, chicken fried rice, garden salad, fresh juice and a chocolate brownie.",
    image: unsplash("photo-1505373877841-8d25f7d46678"),
    pricePerPerson: 620,
    minGuests: 20,
    isFeatured: true,
    additionalInfo: "Delivered in sealed lunch boxes with disposable cutlery. Order at least 24 hours ahead.",
    menuItems: [
      item("Grilled Chicken Sandwich", "Toasted sandwich with grilled chicken and lettuce.", "Snacks", unsplash("photo-1528735602780-2552fd46c7af")),
      item("Chicken Fried Rice", "Wok-tossed rice with chicken and spring onion.", "Main Course", unsplash("photo-1603133872878-684f208fb84b")),
      item("Garden Salad", "Fresh greens with cherry tomatoes and cucumber.", "Appetizer", unsplash("photo-1512621776951-a57141f2eefd")),
      item("Fresh Orange Juice", "Chilled 250ml juice bottle.", "Beverage", unsplash("photo-1513558161293-cdaf765ed2fd")),
      item("Chocolate Brownie", "Fudgy brownie square with walnuts.", "Dessert", unsplash("photo-1578985545062-69928b1d9587")),
    ],
  },
  {
    owner: "manager2",
    name: "Mehendi Night Snacks & Sweets",
    category: "wedding-catering",
    description:
      "A lively street-food style spread for mehendi nights and holud ceremonies — live fuchka and chotpoti counters, chicken samosas, borhani and rosogolla.",
    image: unsplash("photo-1601050690597-df0568f70950"),
    pricePerPerson: 420,
    minGuests: 40,
    isFeatured: true,
    additionalInfo: "Includes two live counters (fuchka and chotpoti) with serving staff. Setup takes 45 minutes.",
    menuItems: [
      item("Live Fuchka Counter", "Crisp puris filled to order with tangy tamarind water.", "Snacks", unsplash("photo-1601050690597-df0568f70950")),
      item("Chotpoti", "Spiced chickpeas with grated egg, onion and tamarind.", "Snacks", unsplash("photo-1541014741259-de529411b96a")),
      item("Chicken Samosa", "Crispy samosas with spiced chicken filling.", "Snacks", unsplash("photo-1529193591184-b1d58069ecdd")),
      item("Borhani", "Chilled spiced yogurt drink served in glasses.", "Beverage", unsplash("photo-1544145945-f90425340c7e")),
      item("Rosogolla", "Soft spongy sweets in light syrup.", "Dessert", unsplash("photo-1551024506-0bccd828d307")),
    ],
  },
  {
    owner: "manager2",
    name: "Aqiqah & Family Feast",
    category: "family-gathering-catering",
    description:
      "A warm, generous spread for aqiqah ceremonies and family dawats: mutton kacchi, chicken roast, borhani, salad and shahi firni.",
    image: unsplash("photo-1585937421612-70a008356fbe"),
    pricePerPerson: 580,
    minGuests: 30,
    additionalInfo: "Delivery in large food-grade containers, or buffet setup for 80+ guests.",
    menuItems: [
      item("Mutton Kacchi Biryani", "Aromatic basmati rice with tender mutton.", "Main Course", unsplash("photo-1563379091339-03b21ab4a4f8")),
      item("Chicken Roast", "Homestyle roast chicken in rich gravy.", "Main Course", unsplash("photo-1585937421612-70a008356fbe")),
      item("Borhani", "Traditional spiced yogurt drink.", "Beverage", unsplash("photo-1544145945-f90425340c7e")),
      item("Fresh Salad", "Cucumber, tomato and onion rings.", "Appetizer", unsplash("photo-1512621776951-a57141f2eefd")),
      item("Shahi Firni", "Creamy rice pudding with pistachio.", "Dessert", unsplash("photo-1551024506-0bccd828d307")),
    ],
  },
  {
    owner: "manager2",
    name: "Kids Party Cupcake & Snack Box",
    category: "birthday-party-catering",
    description:
      "A cheerful party box for children's birthdays: mini pizza slices, chicken popcorn, fruit skewers, chocolate cupcakes and mango juice.",
    image: unsplash("photo-1578985545062-69928b1d9587"),
    pricePerPerson: 350,
    minGuests: 25,
    additionalInfo: "Nut-free kitchen. Balloon and table setup available on request.",
    menuItems: [
      item("Mini Pizza Slices", "Bite-sized cheese and chicken pizza slices.", "Snacks", unsplash("photo-1568901346375-23c9450c58cd")),
      item("Chicken Popcorn", "Crispy golden popcorn chicken.", "Snacks", unsplash("photo-1562967914-608f82629710")),
      item("Fruit Skewers", "Seasonal fruit skewers with a yogurt dip.", "Dessert", unsplash("photo-1490474418585-ba9bad8fd0ea")),
      item("Chocolate Cupcakes", "Two mini cupcakes with buttercream.", "Dessert", unsplash("photo-1578985545062-69928b1d9587")),
      item("Mango Juice", "Chilled mango juice box.", "Beverage", unsplash("photo-1544145945-f90425340c7e")),
    ],
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const daysFromNow = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(12, 0, 0, 0);
  return date;
};

/** Overwrite timestamps (Mongoose timestamps would otherwise reset them to "now"). */
async function setTimestamps(Model, id, createdAt, updatedAt = createdAt) {
  await Model.collection.updateOne({ _id: id }, { $set: { createdAt, updatedAt } });
}

/** Register a demo account through Better Auth (so the password is hashed properly), then tag it as demo. */
async function ensureDemoUser(account) {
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

  user.role = account.role;
  user.isActive = true;
  user.isDemo = true;
  await user.save();
  return user;
}

// ---------------------------------------------------------------------------
// Seed
// ---------------------------------------------------------------------------

async function main() {
  await connectDB();

  // 1) Remove any previous demo run first, so re-running `npm run seed` is always clean.
  console.log("Clearing previous demo data (if any)...");
  const removed = await clearDemoData({ log: (line) => console.log(line) });
  if (removed.users > 0 || removed.packages > 0) console.log("✔ Previous demo data cleared");

  // 2) Demo accounts (Better Auth + roles + isDemo flag)
  const users = {};
  for (const [key, account] of Object.entries(DEMO_ACCOUNTS)) {
    users[key] = await ensureDemoUser(account);
  }
  console.log(`✔ Accounts ready (${Object.keys(users).length}: 1 admin, 2 managers, 4 customers)`);

  // 3) Business profiles for the two demo managers
  const profiles = {};
  profiles.manager = await ManagerProfile.create({ userId: users.manager._id, ...MANAGER_PROFILES.manager });
  profiles.manager2 = await ManagerProfile.create({ userId: users.manager2._id, ...MANAGER_PROFILES.manager2 });

  // 4) Categories
  const categoryBySlug = {};
  for (const category of CATEGORIES) {
    const slug = generateSlug(category.name);
    categoryBySlug[slug] = await Category.create({
      name: category.name,
      slug,
      description: category.description,
      image: category.image,
      icon: category.icon,
      isDemo: true,
    });
  }
  console.log(`✔ Categories ready (${CATEGORIES.length})`);

  // 5) Packages (with their nested menu items)
  const pkgByName = new Map();
  const pkgOwner = new Map();
  const categoryNameByPackage = new Map(
    PACKAGES.map((p) => [p.name, CATEGORIES.find((c) => generateSlug(c.name) === p.category)?.name ?? ""])
  );

  for (const data of PACKAGES) {
    const ownerKey = data.owner ?? "manager";
    const category = categoryBySlug[data.category];
    if (!category) throw new Error(`Seed data error: unknown category "${data.category}"`);

    const pkg = await Package.create({
      managerId: users[ownerKey]._id,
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
      isDemo: true,
    });
    pkgByName.set(data.name, pkg);
    pkgOwner.set(data.name, ownerKey);
  }
  console.log(`✔ Packages ready (${PACKAGES.length}: 9 Royal Spice · 4 Shahi Dawat)`);

  // 6) Bookings -------------------------------------------------------------
  let bookingCount = 0;
  let transactionCount = 0;
  let reviewCount = 0;

  async function createBooking(opts) {
    const {
      customerKey,
      pkgName,
      status,
      paymentStatus = "unpaid",
      eventType,
      eventDate,
      guestCount,
      createdDaysAgo = 1,
      history = [],
      rejectionReason = "",
      cancellationReason = "",
      paidAt,
      issue,
      eventLocation = "Grand Ballroom, Pan Pacific Sonargaon, Dhaka",
      specialInstructions = "",
    } = opts;

    const pkg = pkgByName.get(pkgName);
    if (!pkg) throw new Error(`Seed data error: unknown package "${pkgName}"`);
    const ownerKey = pkgOwner.get(pkgName);
    const profile = profiles[ownerKey];
    const customer = users[customerKey];
    const totalAmount = pkg.pricePerPerson * guestCount;
    const created = daysFromNow(-createdDaysAgo);

    const data = {
      bookingCode: generateBookingCode(),
      customerId: customer._id,
      managerId: pkg.managerId,
      packageId: pkg._id,
      customerSnapshot: { name: customer.name, email: customer.email, phone: customer.phone ?? "" },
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
        categoryName: categoryNameByPackage.get(pkg.name) ?? "",
        menuItems: pkg.menuItems.map((m) => ({
          name: m.name,
          description: m.description,
          foodCategory: m.foodCategory,
          image: m.image,
        })),
        additionalInfo: pkg.additionalInfo ?? "",
      },
      eventType,
      eventDate,
      eventLocation,
      guestCount,
      specialInstructions,
      totalAmount,
      status,
      paymentStatus,
      rejectionReason,
      cancellationReason,
      statusHistory: history.map((entry) => ({ status: entry.status, at: daysFromNow(-entry.daysAgo), by: entry.by })),
      issue: issue ?? { isFlagged: false, status: "none" },
      paidAt: paidAt ?? undefined,
      isDemo: true,
    };

    // Retry a few times in case the random booking code collides.
    let booking = null;
    for (let attempt = 0; attempt < 4 && !booking; attempt++) {
      try {
        booking = await Booking.create(data);
      } catch (error) {
        if (error?.code === 11000 && attempt < 3) {
          data.bookingCode = generateBookingCode();
          continue;
        }
        throw error;
      }
    }

    const updatedAt = history.length ? daysFromNow(-Math.min(...history.map((e) => e.daysAgo))) : created;
    await setTimestamps(Booking, booking._id, created, updatedAt);
    bookingCount++;
    return booking;
  }

  /** Completed + paid booking with its Transaction (and optional review). */
  async function createPaidOrder(opts) {
    const { customerKey, pkgName, guestCount, eventType, eventDaysAgo, createdDaysAgo, paidDaysAgo, review, issue, eventLocation } = opts;
    const pkg = pkgByName.get(pkgName);
    const paidAt = daysFromNow(-paidDaysAgo);

    const booking = await createBooking({
      customerKey,
      pkgName,
      status: "completed",
      paymentStatus: "paid",
      eventType,
      eventDate: daysFromNow(-eventDaysAgo),
      guestCount,
      createdDaysAgo,
      paidAt,
      issue,
      eventLocation,
      history: [
        { status: "pending", daysAgo: createdDaysAgo, by: "customer" },
        { status: "confirmed", daysAgo: createdDaysAgo - 1, by: "manager" },
        { status: "preparing", daysAgo: Math.min(createdDaysAgo - 2, eventDaysAgo + 7), by: "manager" },
        { status: "in_progress", daysAgo: eventDaysAgo, by: "manager" },
        { status: "completed", daysAgo: eventDaysAgo, by: "manager" },
      ],
    });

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
      stripePaymentIntentId: `pi_demo_${generateTransactionId().slice(-8)}`,
      paidAt,
      isDemo: true,
    });
    await setTimestamps(Transaction, tx._id, paidAt, paidAt);
    transactionCount++;

    if (review) {
      const reviewCreatedAt = daysFromNow(-Math.max(1, paidDaysAgo - 2));
      const reviewDoc = await Review.create({
        bookingId: booking._id,
        customerId: booking.customerId,
        managerId: booking.managerId,
        packageId: booking.packageId,
        customerName: booking.customerSnapshot.name,
        customerImage: "",
        packageName: booking.packageSnapshot.name,
        rating: review.rating,
        comment: review.comment,
        isDemo: true,
      });
      await setTimestamps(Review, reviewDoc._id, reviewCreatedAt, reviewCreatedAt);
      reviewCount++;
    }

    return booking;
  }

  // ---- 6a) Completed & paid bookings spread across the last ~5 months (revenue charts) ----
  // Royal Spice Caterers
  const paidM1_1 = await createPaidOrder({
    customerKey: "customer", pkgName: "Elegant Wedding Buffet Deluxe", guestCount: 180, eventType: "Wedding",
    eventDaysAgo: 152, createdDaysAgo: 170, paidDaysAgo: 149,
    eventLocation: "Grand Ballroom, Pan Pacific Sonargaon, Dhaka",
    review: { rating: 5, comment: "The polao and roast were absolutely delicious and the team served 180 guests without a single delay. Our relatives are still talking about the food!" },
  });
  const paidM1_2 = await createPaidOrder({
    customerKey: "rafiq", pkgName: "Premium Wedding Grand Buffet", guestCount: 260, eventType: "Wedding",
    eventDaysAgo: 121, createdDaysAgo: 140, paidDaysAgo: 117,
    eventLocation: "Radisson Blu Water Garden, Dhaka",
    review: { rating: 5, comment: "Worth every taka. The live pasta counter and dessert bar made our reception feel truly premium. Highly recommended for big weddings." },
  });
  const paidM1_3 = await createPaidOrder({
    customerKey: "nusrat", pkgName: "Kids Birthday Fun Box", guestCount: 50, eventType: "Birthday",
    eventDaysAgo: 78, createdDaysAgo: 96, paidDaysAgo: 75,
    eventLocation: "Community Center, Dhanmondi, Dhaka",
    review: { rating: 4, comment: "The kids loved the mini burgers and cupcakes, and everything arrived right on time. Great value for a birthday party." },
  });
  const paidM1_4 = await createPaidOrder({
    customerKey: "customer", pkgName: "Royal Wedding Kacchi Feast", guestCount: 220, eventType: "Wedding",
    eventDaysAgo: 47, createdDaysAgo: 66, paidDaysAgo: 44,
    eventLocation: "Army Golf Club, Dhaka Cantonment",
    review: { rating: 5, comment: "The kacchi was aromatic and the mutton melted in our mouths. Guests are still calling us to ask who catered the wedding!" },
  });
  const paidM1_5 = await createPaidOrder({
    customerKey: "rafiq", pkgName: "Corporate Executive Lunch Box", guestCount: 60, eventType: "Corporate",
    eventDaysAgo: 24, createdDaysAgo: 40, paidDaysAgo: 21,
    eventLocation: "Gulshan Tower, Gulshan 2, Dhaka",
  });
  const paidM1_6 = await createPaidOrder({
    customerKey: "nusrat", pkgName: "Outdoor BBQ & Grill Platter", guestCount: 80, eventType: "Outdoor",
    eventDaysAgo: 12, createdDaysAgo: 28, paidDaysAgo: 9,
    eventLocation: "Rooftop Garden, Banani, Dhaka",
    review: { rating: 5, comment: "The live grill was the highlight of our rooftop party. Hot seekh kababs and butter naan kept coming all evening." },
  });

  // Shahi Dawat Catering
  const paidM2_1 = await createPaidOrder({
    customerKey: "customer", pkgName: "Aqiqah & Family Feast", guestCount: 45, eventType: "Family Gathering",
    eventDaysAgo: 135, createdDaysAgo: 152, paidDaysAgo: 132,
    eventLocation: "Family Residence, Uttara, Dhaka",
    review: { rating: 4, comment: "Generous portions and a homely taste — the mutton kacchi was the star of our aqiqah gathering." },
  });
  const paidM2_2 = await createPaidOrder({
    customerKey: "nusrat", pkgName: "Mehendi Night Snacks & Sweets", guestCount: 120, eventType: "Wedding",
    eventDaysAgo: 90, createdDaysAgo: 108, paidDaysAgo: 87,
    eventLocation: "Lakeshore Hotel, Gulshan, Dhaka",
    review: { rating: 5, comment: "The live fuchka counter was a hit at our mehendi night! Everything was fresh and the staff were so friendly." },
  });
  const paidM2_3 = await createPaidOrder({
    customerKey: "rafiq", pkgName: "Executive Meeting Lunch Platter", guestCount: 35, eventType: "Corporate",
    eventDaysAgo: 57, createdDaysAgo: 74, paidDaysAgo: 55,
    eventLocation: "Boardroom, Banani, Dhaka",
    review: { rating: 4, comment: "Neat packing, on-time delivery and the brownie was a nice touch. Our team was happy with the lunch." },
  });
  const paidM2_4 = await createPaidOrder({
    customerKey: "customer", pkgName: "Aqiqah & Family Feast", guestCount: 60, eventType: "Family Gathering",
    eventDaysAgo: 33, createdDaysAgo: 50, paidDaysAgo: 30,
    eventLocation: "Community Hall, Mirpur, Dhaka",
    issue: {
      isFlagged: true,
      reason: "The dessert counter ran out before half the guests were served, and the kacchi arrived cold.",
      reportedBy: users.customer._id,
      reportedAt: daysFromNow(-29),
      status: "open",
      resolutionNote: "",
    },
  });
  const paidM2_5 = await createPaidOrder({
    customerKey: "rafiq", pkgName: "Mehendi Night Snacks & Sweets", guestCount: 90, eventType: "Wedding",
    eventDaysAgo: 15, createdDaysAgo: 31, paidDaysAgo: 12,
    eventLocation: "Gulshan Club, Dhaka",
    issue: {
      isFlagged: true,
      reason: "The borhani was served warm and two snack counters ran late.",
      reportedBy: users.rafiq._id,
      reportedAt: daysFromNow(-13),
      status: "resolved",
      resolutionNote: "Manager apologised and added complimentary dessert boxes to the customer's next event. Rafiq confirmed the issue is resolved.",
      resolvedBy: users.admin._id,
      resolvedAt: daysFromNow(-9),
    },
  });
  const paidM2_6 = await createPaidOrder({
    customerKey: "nusrat", pkgName: "Kids Party Cupcake & Snack Box", guestCount: 40, eventType: "Birthday",
    eventDaysAgo: 6, createdDaysAgo: 22, paidDaysAgo: 4,
    eventLocation: "Playground, Baridhara, Dhaka",
  });

  // ---- 6b) Bookings in every active / recent status ----
  // Royal Spice Caterers
  const m1Pending = await createBooking({
    customerKey: "customer", pkgName: "Royal Wedding Kacchi Feast", status: "pending",
    eventType: "Wedding", eventDate: daysFromNow(28), guestCount: 250, createdDaysAgo: 1,
    specialInstructions: "Please include a separate vegetarian corner for about 20 guests.",
    history: [{ status: "pending", daysAgo: 1, by: "customer" }],
  });
  const m1Confirmed = await createBooking({
    customerKey: "customer", pkgName: "Corporate Executive Lunch Box", status: "confirmed",
    eventType: "Corporate", eventDate: daysFromNow(14), guestCount: 60, createdDaysAgo: 4,
    eventLocation: "Executive Floor, Gulshan Tower, Dhaka",
    history: [
      { status: "pending", daysAgo: 4, by: "customer" },
      { status: "confirmed", daysAgo: 3, by: "manager" },
    ],
  });
  const m1Preparing = await createBooking({
    customerKey: "customer", pkgName: "Birthday Bash Menu", status: "preparing",
    eventType: "Birthday", eventDate: daysFromNow(5), guestCount: 45, createdDaysAgo: 8,
    eventLocation: "Family Residence, Dhanmondi, Dhaka",
    specialInstructions: "Chocolate cake with 'Happy Birthday Ammu' written on top.",
    history: [
      { status: "pending", daysAgo: 8, by: "customer" },
      { status: "confirmed", daysAgo: 7, by: "manager" },
      { status: "preparing", daysAgo: 1, by: "manager" },
    ],
  });
  const m1InProgress = await createBooking({
    customerKey: "customer", pkgName: "Outdoor BBQ & Grill Platter", status: "in_progress",
    eventType: "Outdoor", eventDate: daysFromNow(0), guestCount: 80, createdDaysAgo: 12,
    eventLocation: "Lakeshore Rooftop, Gulshan, Dhaka",
    history: [
      { status: "pending", daysAgo: 12, by: "customer" },
      { status: "confirmed", daysAgo: 11, by: "manager" },
      { status: "preparing", daysAgo: 3, by: "manager" },
      { status: "in_progress", daysAgo: 0, by: "manager" },
    ],
  });
  const m1Awaiting = await createBooking({
    customerKey: "customer", pkgName: "Family Gathering Homely Feast", status: "completed",
    eventType: "Family Gathering", eventDate: daysFromNow(-6), guestCount: 40, createdDaysAgo: 20,
    eventLocation: "Family Residence, Mohammadpur, Dhaka",
    history: [
      { status: "pending", daysAgo: 20, by: "customer" },
      { status: "confirmed", daysAgo: 19, by: "manager" },
      { status: "preparing", daysAgo: 10, by: "manager" },
      { status: "in_progress", daysAgo: 6, by: "manager" },
      { status: "completed", daysAgo: 6, by: "manager" },
    ],
  });
  await createBooking({
    customerKey: "customer", pkgName: "Corporate Conference Tea & Snacks", status: "rejected",
    eventType: "Corporate", eventDate: daysFromNow(10), guestCount: 50, createdDaysAgo: 6,
    rejectionReason: "Sorry, our team is already fully booked for another event on that date.",
    history: [
      { status: "pending", daysAgo: 6, by: "customer" },
      { status: "rejected", daysAgo: 5, by: "manager" },
    ],
  });
  await createBooking({
    customerKey: "customer", pkgName: "Corporate Conference Tea & Snacks", status: "cancelled",
    eventType: "Corporate", eventDate: daysFromNow(21), guestCount: 45, createdDaysAgo: 3,
    cancellationReason: "Cancelled by customer",
    history: [
      { status: "pending", daysAgo: 3, by: "customer" },
      { status: "cancelled", daysAgo: 2, by: "customer" },
    ],
  });

  // Shahi Dawat Catering
  const m2Pending = await createBooking({
    customerKey: "rafiq", pkgName: "Mehendi Night Snacks & Sweets", status: "pending",
    eventType: "Wedding", eventDate: daysFromNow(21), guestCount: 100, createdDaysAgo: 2,
    eventLocation: "Community Center, Uttara, Dhaka",
    history: [{ status: "pending", daysAgo: 2, by: "customer" }],
  });
  const m2Confirmed = await createBooking({
    customerKey: "nusrat", pkgName: "Executive Meeting Lunch Platter", status: "confirmed",
    eventType: "Corporate", eventDate: daysFromNow(12), guestCount: 30, createdDaysAgo: 5,
    eventLocation: "Training Room, Dhanmondi, Dhaka",
    history: [
      { status: "pending", daysAgo: 5, by: "customer" },
      { status: "confirmed", daysAgo: 4, by: "manager" },
    ],
  });
  const m2Preparing = await createBooking({
    customerKey: "customer", pkgName: "Aqiqah & Family Feast", status: "preparing",
    eventType: "Family Gathering", eventDate: daysFromNow(4), guestCount: 50, createdDaysAgo: 9,
    eventLocation: "Family Residence, Uttara, Dhaka",
    history: [
      { status: "pending", daysAgo: 9, by: "customer" },
      { status: "confirmed", daysAgo: 8, by: "manager" },
      { status: "preparing", daysAgo: 2, by: "manager" },
    ],
  });
  const m2InProgress = await createBooking({
    customerKey: "rafiq", pkgName: "Kids Party Cupcake & Snack Box", status: "in_progress",
    eventType: "Birthday", eventDate: daysFromNow(0), guestCount: 45, createdDaysAgo: 11,
    eventLocation: "School Hall, Dhanmondi, Dhaka",
    history: [
      { status: "pending", daysAgo: 11, by: "customer" },
      { status: "confirmed", daysAgo: 10, by: "manager" },
      { status: "preparing", daysAgo: 3, by: "manager" },
      { status: "in_progress", daysAgo: 0, by: "manager" },
    ],
  });
  const m2Awaiting = await createBooking({
    customerKey: "nusrat", pkgName: "Mehendi Night Snacks & Sweets", status: "completed",
    eventType: "Wedding", eventDate: daysFromNow(-3), guestCount: 60, createdDaysAgo: 16,
    eventLocation: "Banquet Hall, Gulshan, Dhaka",
    history: [
      { status: "pending", daysAgo: 16, by: "customer" },
      { status: "confirmed", daysAgo: 15, by: "manager" },
      { status: "preparing", daysAgo: 8, by: "manager" },
      { status: "in_progress", daysAgo: 3, by: "manager" },
      { status: "completed", daysAgo: 3, by: "manager" },
    ],
  });

  console.log(`✔ Bookings ready (${bookingCount}: ${transactionCount} paid/transactions, ${reviewCount} reviews)`);

  // 7) Recalculate package ratings from the seeded reviews (aggregation pipeline)
  const ratingStats = await Review.aggregate([
    { $match: { isDemo: true } },
    { $group: { _id: "$packageId", avg: { $avg: "$rating" }, count: { $sum: 1 } } },
  ]);
  for (const row of ratingStats) {
    await Package.updateOne(
      { _id: row._id },
      { $set: { ratingAvg: Math.round(row.avg * 10) / 10, ratingCount: row.count } }
    );
  }

  // 8) Wishlist for the main demo customer (Saved Packages page)
  for (const name of ["Premium Wedding Grand Buffet", "Mehendi Night Snacks & Sweets", "Birthday Bash Menu"]) {
    await Wishlist.create({ userId: users.customer._id, packageId: pkgByName.get(name)._id });
  }

  // 9) Pending partner application (Admin → Managers → Partner Requests tab)
  const partnerRequest = await PartnerRequest.create({
    userId: users.karim._id,
    businessName: "Karim's Kitchen",
    description:
      "Home-style bhuna khichuri, roast and borhani for small weddings and family dawats in Uttara. Five years of experience cooking for 200+ guest events.",
    contactNumber: "01912345678",
    address: "House 18, Sector 7, Uttara, Dhaka 1230",
    status: "pending",
  });
  await setTimestamps(PartnerRequest, partnerRequest._id, daysFromNow(-1));

  // 10) In-app notifications (so the bell shows realistic content for every role)
  const NOTIFICATIONS = [
    // Demo customer (Ayesha)
    { userId: users.customer._id, type: "booking_accepted", title: "Booking confirmed", message: "Shahi Dawat Catering accepted your booking for “Aqiqah & Family Feast”.", link: `/dashboard/customer/bookings/${m2Preparing._id}`, isRead: true, daysAgo: 8 },
    { userId: users.customer._id, type: "event_status", title: "Event update: Preparing", message: "Booking for “Aqiqah & Family Feast” is being prepared by Shahi Dawat Catering.", link: `/dashboard/customer/bookings/${m2Preparing._id}`, isRead: true, daysAgo: 2 },
    { userId: users.customer._id, type: "event_completed", title: "Event completed — payment now available", message: `Your booking ${m1Awaiting.bookingCode} is complete. You can now pay the full amount from your booking page.`, link: `/dashboard/customer/bookings/${m1Awaiting._id}`, isRead: false, daysAgo: 6 },
    { userId: users.customer._id, type: "payment_success", title: "Payment successful", message: `We received your payment of ${paidM2_4.totalAmount.toLocaleString("en-US")} BDT for booking ${paidM2_4.bookingCode}. Thank you!`, link: `/dashboard/customer/bookings/${paidM2_4._id}`, isRead: true, daysAgo: 30 },
    { userId: users.customer._id, type: "booking_rejected", title: "Booking request declined", message: "Royal Spice Caterers couldn't accept your request for “Corporate Conference Tea & Snacks”.", link: `/dashboard/customer/bookings`, isRead: true, daysAgo: 5 },
    // Manager 1 (Tanvir — Royal Spice Caterers)
    { userId: users.manager._id, type: "booking_request", title: "New booking request", message: "Ayesha Siddika requested “Royal Wedding Kacchi Feast” for 250 guests.", link: "/dashboard/manager/bookings", isRead: false, daysAgo: 1 },
    { userId: users.manager._id, type: "payment_received", title: "Payment received", message: `Nusrat Jahan paid ${paidM1_6.totalAmount.toLocaleString("en-US")} BDT for booking ${paidM1_6.bookingCode}.`, link: "/dashboard/manager/payments", isRead: false, daysAgo: 9 },
    { userId: users.manager._id, type: "review_received", title: "New review received", message: "Nusrat Jahan rated “Outdoor BBQ & Grill Platter” 5/5.", link: "/dashboard/manager", isRead: true, daysAgo: 7 },
    { userId: users.manager._id, type: "booking_cancelled", title: "Booking request cancelled", message: "Ayesha Siddika cancelled her pending request for “Corporate Conference Tea & Snacks”.", link: "/dashboard/manager/bookings", isRead: true, daysAgo: 2 },
    // Manager 2 (Farzana — Shahi Dawat Catering)
    { userId: users.manager2._id, type: "booking_request", title: "New booking request", message: "Rafiq Hasan requested “Mehendi Night Snacks & Sweets” for 100 guests.", link: "/dashboard/manager/bookings", isRead: false, daysAgo: 2 },
    { userId: users.manager2._id, type: "payment_received", title: "Payment received", message: `Nusrat Jahan paid ${paidM2_6.totalAmount.toLocaleString("en-US")} BDT for booking ${paidM2_6.bookingCode}.`, link: "/dashboard/manager/payments", isRead: false, daysAgo: 4 },
    { userId: users.manager2._id, type: "review_received", title: "New review received", message: "Rafiq Hasan rated “Executive Meeting Lunch Platter” 4/5.", link: "/dashboard/manager", isRead: true, daysAgo: 53 },
    // Admin
    { userId: users.admin._id, type: "issue_reported", title: "Booking issue reported", message: `Ayesha Siddika reported an issue on booking ${paidM2_4.bookingCode}: “The dessert counter ran out before half the guests were served…”.`, link: "/dashboard/admin/bookings?flagged=true", isRead: false, daysAgo: 29 },
    { userId: users.admin._id, type: "partner_request", title: "New Catering Partner application", message: "Karim Uddin (karim@caterpro.com) applied with “Karim's Kitchen”.", link: "/dashboard/admin/managers?tab=requests", isRead: false, daysAgo: 1 },
  ];
  for (const n of NOTIFICATIONS) {
    const doc = await Notification.create({
      userId: n.userId,
      type: n.type,
      title: n.title,
      message: n.message,
      link: n.link,
      isRead: Boolean(n.isRead),
    });
    await setTimestamps(Notification, doc._id, daysFromNow(-n.daysAgo));
  }

  // 11) Summary -------------------------------------------------------------
  const demoBookings = await Booking.countDocuments({ isDemo: true });
  const demoPaid = await Transaction.countDocuments({ isDemo: true, status: "paid" });

  console.log("\n================ CaterPro demo data ready ================");
  console.log(`Admin                 : ${DEMO_ACCOUNTS.admin.email} / ${DEMO_ACCOUNTS.admin.password}`);
  console.log(`Manager (Royal Spice) : ${DEMO_ACCOUNTS.manager.email} / ${DEMO_ACCOUNTS.manager.password}`);
  console.log(`Manager (Shahi Dawat) : ${DEMO_ACCOUNTS.manager2.email} / ${DEMO_ACCOUNTS.manager2.password}`);
  console.log(`Customer              : ${DEMO_ACCOUNTS.customer.email} / ${DEMO_ACCOUNTS.customer.password}`);
  console.log(`Other demo customers  : ${DEMO_ACCOUNTS.rafiq.email}, ${DEMO_ACCOUNTS.nusrat.email}, ${DEMO_ACCOUNTS.karim.email} / ${DEMO_ACCOUNTS.rafiq.password}`);
  console.log("----------------------------------------------------------");
  console.log(`Accounts: 7 · Categories: ${CATEGORIES.length} · Packages: ${PACKAGES.length} · Bookings: ${bookingCount} · Paid transactions: ${demoPaid} · Reviews: ${reviewCount}`);
  console.log(`Open links: 1 pending partner request · 1 open issue + 1 resolved issue · ${NOTIFICATIONS.length} notifications`);
  console.log("Remove ALL demo data anytime with:  npm run seed:clear   (add -- --keep-admin to keep admin accounts)");
  console.log("==========================================================\n");
  void demoBookings;

  await disconnectDB();
  process.exit(0);
}

main().catch(async (error) => {
  console.error("[seed] Failed:", error);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
