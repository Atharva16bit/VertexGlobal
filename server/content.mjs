import { categories, business } from "../src/catalog.mjs";
const ids = categories.map((p) => p.id);

// Stable allowlist shared by the admin editor and the public build.
export const CONTENT_SCHEMA_VERSION = 1;
export const PAGE_FIELDS = Object.freeze(
  [
    {
      key: "home.title",
      group: "Homepage",
      label: "Hero heading",
      max: 100,
      default: "From Indian hands to yours.",
    },
    {
      key: "home.intro",
      group: "Homepage",
      label: "Hero description",
      max: 350,
      default:
        "Vertex Global connects buyers with Indian produce, food ingredients and textiles. Tell us what you need, and let’s discuss specifications, packaging and delivery.",
    },
    {
      key: "home.catalogueTitle",
      group: "Homepage",
      label: "Product section heading",
      max: 100,
      default: "Products for your next trade enquiry.",
    },
    {
      key: "home.catalogueIntro",
      group: "Homepage",
      label: "Product section introduction",
      max: 350,
      default:
        "Choose your products and share the quantity, specifications and destination. We will review your requirements with you.",
    },
    {
      key: "home.sectorTitle",
      group: "Homepage",
      label: "Sector section heading",
      max: 100,
      default: "Every product has its own requirements.",
    },
    {
      key: "home.sectorIntro",
      group: "Homepage",
      label: "Sector section introduction",
      max: 350,
      default:
        "Onions and textiles require different specifications. We help you define the details for each product.",
    },
    {
      key: "home.agriculture",
      group: "Homepage",
      label: "Agriculture summary",
      max: 350,
      default:
        "Variety, grade, moisture where relevant, packing, testing and destination requirements.",
    },
    {
      key: "home.textiles",
      group: "Homepage",
      label: "Textiles summary",
      max: 350,
      default:
        "Composition, width, GSM where relevant, colour, finish and sample approval.",
    },
    {
      key: "home.processTitle",
      group: "Homepage",
      label: "Trade process heading",
      max: 100,
      default: "From first enquiry to agreed next steps.",
    },
    {
      key: "home.processIntro",
      group: "Homepage",
      label: "Trade process introduction",
      max: 350,
      default:
        "Clear inputs help us have a useful conversation. Here’s how to begin.",
    },
    {
      key: "home.faqTitle",
      group: "Homepage",
      label: "FAQ heading",
      max: 100,
      default: "A little clarity before you enquire.",
    },
    {
      key: "products.title",
      group: "Products",
      label: "Page heading",
      max: 120,
      default: "Find what your business needs.",
    },
    {
      key: "products.intro",
      group: "Products",
      label: "Introduction",
      max: 500,
      default:
        "Explore fresh produce, cereals, ingredient powders and textiles. Build one enquiry around your requirements.",
    },
    {
      key: "quality.title",
      group: "Quality & trade",
      label: "Page heading",
      max: 120,
      default: "Clear specifications. Better trade decisions.",
    },
    {
      key: "quality.intro",
      group: "Quality & trade",
      label: "Introduction",
      max: 500,
      default:
        "Define your product, destination and documentation requirements before confirming an order.",
    },
    {
      key: "quality.checklistTitle",
      group: "Quality & trade",
      label: "Checklist heading",
      max: 120,
      default: "Two sectors. Different checklists.",
    },
    {
      key: "quality.checklistIntro",
      group: "Quality & trade",
      label: "Checklist introduction",
      max: 350,
      default:
        "Agree measurable requirements, relevant evidence and responsibilities for the particular product and destination.",
    },
    {
      key: "quality.docsTitle",
      group: "Quality & trade",
      label: "Documentation heading",
      max: 120,
      default: "Know what needs to be agreed.",
    },
    {
      key: "quality.docsIntro",
      group: "Quality & trade",
      label: "Documentation introduction",
      max: 500,
      default:
        "Applicable documents depend on the product, destination and agreed shipment. Define the requirement before commitment.",
    },
    {
      key: "quality.faqTitle",
      group: "Quality & trade",
      label: "FAQ heading",
      max: 120,
      default: "Your questions. Plain answers.",
    },
    {
      key: "about.title",
      group: "About",
      label: "Page heading",
      max: 120,
      default: "Built around your sourcing needs.",
    },
    {
      key: "about.intro",
      group: "About",
      label: "Introduction",
      max: 500,
      default:
        "A Pune-based import–export business bringing agricultural produce, food ingredients and textiles into one clear conversation.",
    },
    {
      key: "about.sourcingTitle",
      group: "About",
      label: "Sourcing heading",
      max: 120,
      default: "From agricultural produce to textiles.",
    },
    {
      key: "about.sourcingIntro",
      group: "About",
      label: "Business sourcing description",
      max: 600,
      default:
        "The business focuses on sourcing fresh produce, cereals, dehydrated vegetable and fruit powders, jaggery, millet flours, spices, textiles and hospitality linen. Share what you need, and the conversation starts with product fit, availability and agreed terms.",
    },
    {
      key: "about.approachTitle",
      group: "About",
      label: "Approach heading",
      max: 120,
      default: "Keep the essentials clear.",
    },
    {
      key: "contact.title",
      group: "Contact",
      label: "Page heading",
      max: 120,
      default: "Tell us what you are looking for.",
    },
    {
      key: "contact.intro",
      group: "Contact",
      label: "Introduction",
      max: 500,
      default:
        "Build a multi-product enquiry. Review your message, then choose to send it directly to Vertex Global.",
    },
    {
      key: "shared.footerIntro",
      group: "Shared website content",
      label: "Footer description",
      max: 240,
      default:
        "Indian produce, ingredients and textiles. Clear requirements. Direct conversations.",
    },
    {
      key: "shared.footerNote",
      group: "Shared website content",
      label: "Footer enquiry prompt",
      max: 160,
      default: "Share your product, quantity and destination.",
    },
    {
      key: "shared.ctaTitle",
      group: "Shared website content",
      label: "Default call-to-action heading",
      max: 120,
      default: "Your next trade conversation starts here.",
    },
    {
      key: "shared.ctaIntro",
      group: "Shared website content",
      label: "Call-to-action description",
      max: 250,
      default:
        "Product, quantity, destination. Bring your brief and we’ll discuss the details.",
    },
  ].map((field) => Object.freeze(field)),
);
const PAGE_KEYS = PAGE_FIELDS.map((field) => field.key);

export const seedContent = () => ({
  revision: 0,
  pages: {},
  products: categories.map((p) => ({
    id: p.id,
    items: p.items,
    headline: p.headline,
    description: p.description,
    short: p.short,
    packing: p.packing,
    alt: p.alt,
    image: `/assets/${p.id}.webp`,
    specs: p.specs,
    faq: p.faq,
  })),
  seo: Object.fromEntries(
    [
      "/",
      "/products/",
      ...ids.map((id) => `/products/${id}/`),
      "/quality-trade/",
      "/about/",
      "/contact/",
      "/privacy/",
    ].map((route) => [route, { title: "", description: "" }]),
  ),
});
export function text(value, min, max, label) {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.length > max ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)
  )
    throw new Error(`Invalid ${label}`);
  return value.trim();
}
export function exact(value, allowed) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((k) => !allowed.includes(k))
  )
    throw new Error("Unexpected fields");
}
export function validateContent(input, media = []) {
  exact(input, ["revision", "products", "seo", "pages"]);
  if (
    !Number.isInteger(input.revision) ||
    input.revision < 0 ||
    !Array.isArray(input.products) ||
    input.products.length !== ids.length
  )
    throw new Error("Invalid content structure");
  const products = ids.map((id) => {
    const p = input.products.find((p) => p?.id === id);
    exact(p, [
      "id",
      "items",
      "headline",
      "description",
      "short",
      "packing",
      "alt",
      "image",
      "specs",
      "faq",
    ]);
    if (!Array.isArray(p.items) || p.items.length < 1 || p.items.length > 20)
      throw new Error("Invalid product list");
    const items = p.items.map((v) => text(v, 2, 100, "product name"));
    if (new Set(items.map((v) => v.toLowerCase())).size !== items.length)
      throw new Error("Duplicate product names");
    const result = { id, items };
    for (const [k, min, max] of [
      ["headline", 5, 160],
      ["description", 30, 500],
      ["short", 10, 220],
      ["packing", 10, 1000],
      ["alt", 5, 220],
    ])
      result[k] = text(p[k], min, max, k);
    if (p.image !== `/assets/${id}.webp` && !media.includes(p.image))
      throw new Error("Choose an uploaded image");
    result.image = p.image;
    for (const k of ["specs", "faq"]) {
      if (!Array.isArray(p[k]) || p[k].length < 2 || p[k].length > 8)
        throw new Error(`Invalid ${k}`);
      result[k] = p[k].map((pair) => {
        if (!Array.isArray(pair) || pair.length !== 2)
          throw new Error("Invalid content pair");
        return [text(pair[0], 2, 160, k), text(pair[1], 3, 800, k)];
      });
    }
    return result;
  });
  const routes = Object.keys(seedContent().seo);
  exact(input.seo, routes);
  const seo = {};
  for (const route of routes) {
    const p = input.seo[route];
    exact(p, ["title", "description"]);
    seo[route] = {
      title: text(p.title, 0, 70, "SEO title"),
      description: text(p.description, 0, 180, "SEO description"),
    };
    if (seo[route].title && seo[route].title.length < 12)
      throw new Error("SEO title too short");
    if (seo[route].description && seo[route].description.length < 30)
      throw new Error("SEO description too short");
  }
  const filled = Object.values(seo)
    .map((p) => p.title)
    .filter(Boolean);
  if (new Set(filled).size !== filled.length)
    throw new Error("Duplicate SEO titles");
  return {
    revision: input.revision,
    products,
    seo,
    pages: validatePageOverrides(
      Object.hasOwn(input, "pages") ? input.pages : {},
    ),
  };
}
// Missing pages in a v4.2.0 snapshot means use the original website copy.
// Empty override fields are omitted; unknown keys and non-text values fail.
export function validatePageOverrides(input) {
  exact(input, PAGE_KEYS);
  const pages = {};
  for (const field of PAGE_FIELDS) {
    if (!Object.hasOwn(input, field.key)) continue;
    const value = text(
      input[field.key],
      0,
      field.max,
      "page content: " + field.label,
    );
    if (value) pages[field.key] = value;
  }
  return pages;
}
export function validateEnquiry(input) {
  exact(input, [
    "name",
    "company",
    "email",
    "country",
    "destination",
    "timeline",
    "message",
    "items",
    "consent",
    "website",
    "idempotency",
  ]);
  if (input.website || input.consent !== true)
    throw new Error("Invalid submission");
  const result = {};
  for (const [k, min, max] of [
    ["name", 2, 100],
    ["company", 2, 150],
    ["email", 3, 150],
    ["country", 2, 100],
    ["destination", 0, 150],
    ["timeline", 0, 100],
    ["message", 0, 2000],
  ])
    result[k] = text(input[k], min, max, k);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email))
    throw new Error("Invalid email");
  if (
    !Array.isArray(input.items) ||
    input.items.length < 1 ||
    input.items.length > ids.length
  )
    throw new Error("Select products");
  const seen = new Set();
  result.items = input.items.map((p) => {
    exact(p, ["id", "quantity", "unit", "specification", "packaging"]);
    if (!ids.includes(p.id) || seen.has(p.id))
      throw new Error("Invalid category");
    seen.add(p.id);
    if (
      typeof p.quantity !== "string" ||
      p.quantity.length > 30 ||
      !/^\d+(?:\.\d{1,3})?$/.test(p.quantity) ||
      Number(p.quantity) <= 0 ||
      Number(p.quantity) > 1e9
    )
      throw new Error("Invalid quantity");
    const category = categories.find((c) => c.id === p.id);
    if (!category.units.includes(p.unit)) throw new Error("Invalid unit");
    return {
      id: p.id,
      quantity: p.quantity,
      unit: p.unit,
      specification: text(p.specification, 0, 500, "specification"),
      packaging: text(p.packaging, 0, 200, "packaging"),
    };
  });
  if (
    typeof input.idempotency !== "string" ||
    !/^[a-f0-9-]{36}$/.test(input.idempotency)
  )
    throw new Error("Invalid request identifier");
  return { ...result, idempotency: input.idempotency };
}
