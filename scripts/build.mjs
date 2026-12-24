import sharp from "sharp";
import { mkdir, readFile, writeFile, cp, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { validateContent, CONTENT_SCHEMA_VERSION } from "../server/content.mjs";
import {
  categories as originalCategories,
  business,
  tradeFaq,
} from "../src/catalog.mjs";
const { version: codeVersion } = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
);
let content = null;
if (process.env.CONTENT_FILE) {
  const raw = JSON.parse(await readFile(process.env.CONTENT_FILE, "utf8"));
  const media = raw.products
    .map((p) => p.image)
    .filter((v) => /^\/assets\/uploads\/[a-f0-9-]{36}\.webp$/.test(v));
  content = validateContent(raw, media);
}
const categories = originalCategories.map((p) => ({
  ...p,
  ...content?.products.find((item) => item.id === p.id),
}));
const suppliedOrigin = new URL(
  process.env.SITE_ORIGIN || "https://vertexglobals.in",
);
if (
  suppliedOrigin.protocol !== "https:" ||
  suppliedOrigin.username ||
  suppliedOrigin.password ||
  suppliedOrigin.pathname !== "/" ||
  suppliedOrigin.search ||
  suppliedOrigin.hash
)
  throw new Error(
    "SITE_ORIGIN must be a bare HTTPS origin, without credentials, path, query or fragment.",
  );
const origin = suppliedOrigin.origin;
const isPublic = process.env.PUBLIC_SITE === "true";
if (isPublic && !process.env.SITE_ORIGIN)
  throw new Error("Public builds require an explicit production SITE_ORIGIN.");
const out = process.env.BUILD_OUT
  ? pathToFileURL(path.resolve(process.env.BUILD_OUT) + path.sep)
  : new URL("../dist/", import.meta.url);
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(new URL("../public/", import.meta.url), out, { recursive: true });
// Responsive derivatives preserve the approved hero artwork and composition.
for (const width of [800, 960]) {
  await sharp(await readFile(new URL("../public/assets/handoff-editorial.webp", import.meta.url)))
    .resize({width, withoutEnlargement:true})
    .webp({quality:82})
    .toBuffer().then(bytes => writeFile(new URL("assets/handoff-editorial-"+width+".webp", out), bytes));
}

// Publish only images referenced by this release, not the entire private
// upload library. A missing selected file must fail the build.
const selectedUploads = [
  ...new Set(
    (content?.products || [])
      .map((p) => p.image)
      .filter((image) =>
        /^\/assets\/uploads\/[a-f0-9-]{36}\.webp$/.test(image),
      ),
  ),
];
await rm(new URL("assets/uploads/", out), { recursive: true, force: true });
if (selectedUploads.length) {
  if (!process.env.MEDIA_DIR)
    throw new Error("Selected uploaded images require MEDIA_DIR.");
  await mkdir(new URL("assets/uploads/", out), { recursive: true });
  for (const image of selectedUploads) {
    const name = path.basename(image);
    await cp(
      path.join(process.env.MEDIA_DIR, name),
      new URL("assets/uploads/" + name, out),
    );
  }
}
await mkdir(new URL("assets/vendor/", out), { recursive: true });
for (const file of ["gsap.min.js", "ScrollTrigger.min.js"])
  await cp(
    new URL("../node_modules/gsap/dist/" + file, import.meta.url),
    new URL("assets/vendor/" + file, out),
  );
// A changed stylesheet must never reuse the old browser cache key.
const styleBytes = await readFile(new URL("../src/styles.css", import.meta.url));
const styleVersion = codeVersion + "-" + createHash("sha256").update(styleBytes).digest("hex").slice(0, 12);
await writeFile(new URL("assets/styles.css", out), styleBytes);
await writeFile(
  new URL("assets/site.js", out),
  "window.vertexCatalog=" +
    JSON.stringify(
      categories.map(({ id, name, units, items }) => ({
        id,
        name,
        units,
        items,
      })),
    ) +
    ";\n" +
    (await readFile(
      new URL("../src/enquiry-security.js", import.meta.url),
      "utf8",
    )) +
    "\n" +
    (await readFile(new URL("../src/site.js", import.meta.url), "utf8")) +
    "\n" +
    (await readFile(
      new URL("../src/enquiry-submit.js", import.meta.url),
      "utf8",
    )),
);
await writeFile(
  new URL("assets/catalog.json", out),
  JSON.stringify(
    categories.map(({ id, name, units, items }) => ({
      id,
      name,
      units,
      items,
    })),
  ),
);
const e = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
// Preserve the bundled layout when no override exists. All database overrides
// are validated plain text and escaped before entering public HTML.
const pageCopy = (key, bundledMarkup) => {
  const value = content?.pages?.[key];
  return value ? e(value) : bundledMarkup;
};
const icon = (name) => {
  const paths = {
    account: "M20 21v-2a7 7 0 0 0-14 0v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
    bag: "M6 7h12l1 14H5L6 7Zm3 0V5a3 3 0 0 1 6 0v2",
    menu: "M4 7h16M4 12h16M4 17h16",
    check: "m5 12 4 4L19 6",
    close: "m6 6 12 12M6 18 18 6",
    globe:
      "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z",
    document: "M7 3h7l4 4v14H6V3Zm6 0v5h5M9 12h6M9 16h6",
    phone: "M5 3h4l2 5-3 2a14 14 0 0 0 6 6l2-3 5 2v4c-1 5-19-6-18-14l2-2Z",
    search: "M16 16 21 21M18 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
    box: "m3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 5 9-5M12 12v9",
    leaf: "M5 19C0 6 11 2 21 3c0 11-3 17-13 14M4 21 17 8",
    fabric: "M4 4h16v16H4V4Zm4 0v16m4-16v16m4-16v16M4 8h16M4 12h16M4 16h16",
    chevron: "m8 10 4 4 4-4",
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(
    paths[name] || paths.box
  )
    .split("~")
    .map((d) => `<path d="${d}"/>`)
    .join("")}</svg>`;
};
const btn = (text, href, secondary = false) =>
  `<a class="button${secondary ? " secondary" : ""}" href="${href}">${text}</a>`;
const logo = `<img src="/assets/logo.svg" width="45" height="42" alt=""><span>VERTEX <b>GLOBAL</b><small>IMPORT & EXPORT</small></span>`;
const links = [
  ["/", "Home"],
  ["/products/", "Products"],
  ["/quality-trade/", "Quality & Trade"],
  ["/about/", "About"],
  ["/contact/", "Contact"],
];
function header(path) {
  return `<div class="topbar"><div class="container"><span>${icon("globe")} PUNE, INDIA · IMPORT & EXPORT</span><a href="tel:${business.tel}">Speak with us: ${business.phone}</a></div></div><header class="header"><div class="container nav-wrap"><a href="/" class="brand" aria-label="Vertex Global Import &amp; Export — home">${logo}</a><button class="menu-button" id="menu-toggle" aria-expanded="false" aria-controls="navigation" aria-label="Toggle navigation menu">${icon("menu")}<span>Menu</span></button><nav class="navigation" id="navigation" aria-label="Primary navigation">${links.map(([href, label]) => `<a href="${href}"${path === href || (href === "/products/" && path.startsWith("/products/")) ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav><a class="enquiry-nav" href="/contact/" aria-label="Enquiry 0 — review categories">${icon("bag")}<span class="enquiry-label">Enquiry</span><span data-enquiry-count class="count">0</span></a>${btn("Request a quote", "/contact/")}<a class="account-nav" href="/account/" aria-label="My account">${icon("account")}</a></div></header>`;
}
const footer = () =>
  `<footer class="footer trade-footer"><div class="container"><div class="footer-main"><section class="footer-intro" aria-label="Vertex Global"><a href="/" class="brand" aria-label="Vertex Global Import &amp; Export — home">${logo}</a><p>${pageCopy("shared.footerIntro", "Indian produce, ingredients and textiles.<br>Clear requirements. Direct conversations.")}</p><span class="footer-location">Pune, Maharashtra · India</span></section><nav class="footer-explore" aria-labelledby="footer-explore-title"><h2 id="footer-explore-title">Explore</h2><ul>${links
    .slice(1)
    .map(([url, label]) => `<li><a href="${url}">${label}</a></li>`)
    .join(
      "",
    )}</ul></nav><nav class="footer-catalogue" aria-labelledby="footer-catalogue-title"><h2 id="footer-catalogue-title">Our products</h2><ul>${categories.map((p) => `<li><a href="/products/${p.id}/">${e(p.name)}</a></li>`).join("")}</ul></nav><section class="footer-contact" aria-labelledby="footer-contact-title"><h2 id="footer-contact-title">Let’s talk trade</h2><p class="footer-person">Puja Sable</p><a class="footer-phone" href="tel:${business.tel}">${business.phone}</a><p class="footer-email"><a href="mailto:sales@vertexglobals.in">sales@vertexglobals.in</a></p><p class="footer-contact-note">${pageCopy("shared.footerNote", "Share your product, quantity<br>and destination.")}</p><div class="footer-contact-actions"><a class="footer-enquire" href="/contact/">Send an enquiry</a><a class="footer-whatsapp" href="https://wa.me/${business.wa}" target="_blank" rel="noopener noreferrer">WhatsApp<span class="sr-only"> (opens a new tab)</span></a></div></section></div><div class="footer-legal"><span>© ${new Date().getUTCFullYear()} Vertex Global</span><a href="/privacy/">Privacy & website terms</a><span>Specifications and terms confirmed by quotation.</span></div></div></footer>`;

const breadcrumb = (items) =>
  `<nav class="breadcrumb container" aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li>${items.map(([url, name], i) => `<li>${i === items.length - 1 ? `<span aria-current="page">${name}</span>` : `<a href="${url}">${name}</a>`}</li>`).join("")}</ol></nav>`;
const intro = (label, title, desc) =>
  `<section class="page-intro"><div class="container"><p class="eyebrow">${label}</p><h1>${title}</h1><p class="lead">${desc}</p></div></section>`;
const cta = (
  heading = pageCopy(
    "shared.ctaTitle",
    "Your next trade conversation starts here.",
  ),
) =>
  `<section class="cta-section"><div class="container cta-inner"><div><p class="eyebrow">LET’S DEFINE YOUR REQUIREMENT</p><h2>${heading}</h2><p>${pageCopy("shared.ctaIntro", "Product, quantity, destination. Bring your brief and we’ll discuss the details.")}</p></div>${btn("Request a quote", "/contact/")}</div></section>`;
const faq = (items) =>
  `<div class="faq-list">${items.map(([q, a]) => `<details><summary>${e(q)}<span aria-hidden="true">+</span></summary><p>${e(a)}</p></details>`).join("")}</div>`;
function card(p, small = false) {
  return `<article class="product-card" data-category="${p.id}" data-sector="${p.sector.toLowerCase()}" data-search="${e((p.name + " " + p.short + " " + p.items.join(" ") + " " + p.uses.join(" ")).toLowerCase())}"><a href="/products/${p.id}/" class="product-photo"><img src="${p.image || "/assets/" + p.id + ".webp"}" width="720" height="540" alt="${e(p.alt)}" loading="lazy" decoding="async"><span class="photo-tag">${p.sector}</span></a><div class="product-copy"><p class="eyebrow">${p.eyebrow}</p><h3><a href="/products/${p.id}/">${p.name}</a></h3><p>${e(p.short)}</p><ul class="product-list-summary">${p.items.map((item) => `<li>${e(item)}</li>`).join("")}</ul><div class="card-actions"><a class="text-link" href="/products/${p.id}/">View details</a><button type="button" class="add-button" data-enhancement hidden data-add="${p.id}" aria-label="Add to enquiry: ${p.name}">${icon("bag")}<span>Add to enquiry</span></button></div></div></article>`;
}
function tradeProcess() {
  return `<ol class="process-grid">${[
    [
      "Share your brief",
      "Product, quantity, specifications and destination.",
      "document",
    ],
    [
      "Review the details",
      "Discuss availability, packing and documentation.",
      "search",
    ],
    [
      "Agree the offer",
      "Confirm specifications and commercial terms in writing.",
      "check",
    ],
    [
      "Plan the next steps",
      "Agree fulfilment responsibilities and timing.",
      "box",
    ],
  ]
    .map(
      ([h, p, i]) =>
        `<li class="reveal"><div class="icon-square">${icon(i)}</div><h3>${h}</h3><p>${p}</p></li>`,
    )
    .join("")}</ol>`;
}
const savedHeroTitle = content?.pages?.["home.title"];
const heroTitle = !savedHeroTitle || savedHeroTitle === "From Indian hands to yours."
  ? "From Indian<br>hands to<br><em>yours.</em>" : e(savedHeroTitle);
const home = `<section class="handoff-hero" data-handoff-hero data-hero-state="static"><div class="container handoff-grid"><div class="handoff-copy"><h1>${heroTitle}</h1><p class="lead">${pageCopy("home.intro", "Vertex Global connects buyers with Indian produce, food ingredients and textiles. Tell us what you need, and let’s discuss specifications, packaging and delivery.")}</p><div class="button-row">${btn("Explore Products", "/products/")}${btn("Send Trade Enquiry", "/contact/", true)}</div></div><div class="handoff-art"><div class="handoff-art-mask"><img class="handoff-art-image" src="/assets/handoff-editorial.webp" srcset="/assets/handoff-editorial-small.webp 640w, /assets/handoff-editorial-800.webp 800w, /assets/handoff-editorial-960.webp 960w, /assets/handoff-editorial.webp 1254w" sizes="(max-width:720px) 100vw, (max-width:900px) 58vw, 690px" width="1254" height="1254" alt="Two hands pass a continuous indigo fabric ribbon holding red onions, fresh pomegranates, whole spices and golden jaggery; the cloth represents textiles." fetchpriority="high" loading="eager" decoding="async"></div></div></div></section><section class="section container"><div class="section-heading"><div><p class="eyebrow">OUR PRODUCT CATEGORIES</p><h2>${pageCopy("home.catalogueTitle", "Products for your<br>next trade enquiry.")}</h2></div><div><p>${pageCopy("home.catalogueIntro", "Choose your products and share the quantity, specifications and destination. We will review your requirements with you.")}</p><a href="/products/" class="text-link">Explore all products</a></div></div><div class="product-grid home-products">${categories.map((p) => card(p)).join("")}</div><p class="image-disclaimer">Product images are illustrative. Final supply, specifications and packaging are confirmed in the offer.</p></section><section class="sector-section"><div class="container sector-grid"><div class="sector-heading reveal"><p class="eyebrow">DETAILS MAKE THE DIFFERENCE</p><h2>${pageCopy("home.sectorTitle", "Every product has<br>its own requirements.")}</h2><p>${pageCopy("home.sectorIntro", "Onions and textiles require different specifications. We help you define the details for each product.")}</p></div><article class="sector-card reveal"><div class="icon-square">${icon("leaf")}</div><h3>Agricultural products</h3><p>${pageCopy("home.agriculture", "Variety, grade, moisture where relevant, packing, testing and destination requirements.")}</p><a href="/products/?sector=agriculture" class="text-link">Explore agriculture</a></article><article class="sector-card reveal"><div class="icon-square">${icon("fabric")}</div><h3>Textiles</h3><p>${pageCopy("home.textiles", "Composition, width, GSM where relevant, colour, finish and sample approval.")}</p><a href="/products/textiles/" class="text-link">Explore textiles</a></article></div></section><section class="section container"><div class="section-heading"><div><p class="eyebrow">A STRAIGHTFORWARD APPROACH</p><h2>${pageCopy("home.processTitle", "From first enquiry<br>to agreed next steps.")}</h2></div><p>${pageCopy("home.processIntro", "Clear inputs help us have a useful conversation. Here’s how to begin.")}</p></div>${tradeProcess()}</section><section class="section compact container"><div class="two-col"><div><p class="eyebrow">BUYER QUESTIONS</p><h2>${pageCopy("home.faqTitle", "A little clarity<br>before you enquire.")}</h2><a class="text-link" href="/quality-trade/">Read the trade guide</a></div>${faq(tradeFaq.slice(0, 3))}</div></section>${cta()}`;
const products = `${breadcrumb([["/products/", "Products"]])}${intro("PRODUCT EXPLORER", pageCopy("products.title", "Find what your<br>business needs."), pageCopy("products.intro", "Explore fresh produce, cereals, ingredient powders and textiles. Build one enquiry around your requirements."))}<section class="section container"><div class="catalog-toolbar" data-enhancement hidden><div class="search-field"><label for="product-search">Search products</label><div>${icon("search")}<input id="product-search" type="search" placeholder="Try basmati, moringa, guava or towels" autocomplete="off" aria-controls="product-grid"></div></div><fieldset class="filter-field"><legend>Filter by category</legend><div class="filter-group">${[["all", "All products"], ...categories.map((p) => [p.id, p.name])].map(([id, name]) => `<button type="button" class="filter-button" data-filter="${id}" aria-pressed="${id === "all"}">${name}</button>`).join("")}</div></fieldset></div><div class="catalog-status" data-enhancement hidden><p id="result-count" role="status">${categories.length} categories</p><button class="text-button" id="reset-filters" type="button">Reset filters</button></div><div class="product-grid" id="product-grid">${categories.map((p) => card(p)).join("")}</div><div id="no-results" class="empty-state" hidden><h2>No matching category.</h2><p>Try a product name, clear your search or reset the filters.</p><button class="button secondary" data-reset type="button">Show all products</button></div><div class="note"><strong>Define your requirement.</strong><p>This is a sourcing catalogue, not live inventory. Grade, minimum quantity, price, certification requirements and delivery terms are confirmed after reviewing your brief.</p></div></section>${cta("More than one category? Build one enquiry.")}`;
function detail(p) {
  return `${breadcrumb([
    ["/products/", "Products"],
    ["/products/" + p.id + "/", p.name],
  ])}<section class="section product-detail container"><div class="detail-image"><img src="${p.image || "/assets/" + p.id + ".webp"}" width="900" height="800" alt="${e(p.alt)}" fetchpriority="high"><span class="photo-tag">${p.sector}</span><p class="image-disclaimer">Illustrative category photograph.</p></div><div class="detail-copy"><p class="eyebrow">${p.eyebrow}</p><h1>${p.name}</h1><p class="detail-subtitle">${e(p.headline)}</p><p class="lead">${e(p.description)}</p><div class="application-tags">${p.uses.map((u) => `<span>${u}</span>`).join("")}</div><div class="button-row"><button type="button" class="button" data-enhancement hidden data-add="${p.id}">${icon("bag")}<span>Add ${p.name.toLowerCase()} to enquiry</span></button>${btn("Discuss requirements", "/contact/?product=" + p.id, true)}</div><p class="small-text">Your enquiry list is saved in this browser. Nothing is ordered or sent when you add a category.</p></div></section><section class="section compact container"><div class="detail-tabs" data-enhancement hidden role="tablist" aria-label="${p.name} information">${[
    ["overview", "Overview"],
    ["specifications", "Specifications"],
    ["packaging", "Packaging"],
  ]
    .map(
      ([id, name], i) =>
        `<button role="tab" type="button" id="tab-${id}" aria-controls="panel-${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${id}">${name}</button>`,
    )
    .join(
      "",
    )}</div><section class="detail-panel" id="panel-overview" aria-labelledby="heading-overview"><h2 id="heading-overview">Products in this category</h2><div class="listed-products">${p.items.map((item) => `<article><h3>${e(item)}</h3><a class="text-link" href="/contact/?product=${p.id}&amp;item=${encodeURIComponent(item)}">Enquire about ${e(item.toLowerCase())}</a></article>`).join("")}</div><h2>About this category</h2><p>${e(p.description)}</p><p>Use the specification checklist to share your preferred grade and application. Availability and final commercial details are confirmed in a written quotation.</p><div class="note"><strong>Useful first details</strong><p>${e(p.specs[0][1])} Include your quantity, destination and required timeline.</p></div></section><section class="detail-panel" id="panel-specifications" aria-labelledby="heading-specifications"><h2 id="heading-specifications">What to include in your specification</h2><div class="table-wrap"><table><caption class="sr-only">${p.name} buyer specification checklist</caption><thead><tr><th scope="col">Requirement</th><th scope="col">Details to share</th></tr></thead><tbody>${p.specs.map(([k, v]) => `<tr><th scope="row">${e(k)}</th><td>${e(v)}</td></tr>`).join("")}</tbody></table></div></section><section class="detail-panel" id="panel-packaging" aria-labelledby="heading-packaging"><h2 id="heading-packaging">Plan the packaging</h2><p>${e(p.packing)}</p><p>Include any destination-specific labels, handling requirements and sample approval steps. Packing options are subject to feasibility and agreement.</p></section></section><section class="section container"><div class="two-col"><div><p class="eyebrow">BEFORE YOU ENQUIRE</p><h2>${p.name}: common questions.</h2></div>${faq(p.faq)}</div></section><section class="section related container"><div class="section-heading"><div><p class="eyebrow">KEEP EXPLORING</p><h2>Other categories.</h2></div><a href="/products/" class="text-link">View all categories</a></div><div class="product-grid">${categories
    .filter((x) => x.id !== p.id)
    .slice(0, 3)
    .map((x) => card(x, true))
    .join("")}</div></section>${cta()}`;
}
const quality = `${breadcrumb([["/quality-trade/", "Quality & Trade"]])}${intro("A BUYER’S GUIDE", pageCopy("quality.title", "Clear specifications.<br>Better trade decisions."), pageCopy("quality.intro", "Define your product, destination and documentation requirements before confirming an order."))}<section class="section container"><div class="section-heading"><div><p class="eyebrow">START WITH THE RIGHT QUESTIONS</p><h2>${pageCopy("quality.checklistTitle", "Two sectors.<br>Different checklists.")}</h2></div><p>${pageCopy("quality.checklistIntro", "Agree measurable requirements, relevant evidence and responsibilities for the particular product and destination.")}</p></div><div class="two-col quality-cards"><article class="quality-card reveal"><div class="icon-square">${icon("leaf")}</div><h3>Agricultural products</h3><ul class="check-list"><li>Product identity, variety and requested form</li><li>Grade, dimensions and acceptable defects</li><li>Moisture and other limits, where relevant</li><li>Relevant testing and inspection needs</li><li>Packing, storage and destination labelling</li></ul><a href="/products/?sector=agriculture" class="text-link">Explore agricultural products</a></article><article class="quality-card reveal"><div class="icon-square">${icon("fabric")}</div><h3>Textiles</h3><ul class="check-list"><li>Product type, fibre composition and construction</li><li>Weight, width and dimensions where relevant</li><li>Colour, finish and performance requirements</li><li>Sample, swatch or lab-dip approval</li><li>Roll or unit packing and destination labelling</li></ul><a href="/products/textiles/" class="text-link">Explore textile requirements</a></article></div></section><section class="trade-docs"><div class="container two-col"><div><p class="eyebrow">DOCUMENTATION & TERMS</p><h2>${pageCopy("quality.docsTitle", "Know what needs<br>to be agreed.")}</h2><p>${pageCopy("quality.docsIntro", "Applicable documents depend on the product, destination and agreed shipment. Define the requirement before commitment.")}</p></div><div class="document-list"><article><h3>Commercial documents</h3><p>Discuss the invoice, packing list, origin documents and destination-specific documentation as applicable.</p></article><article><h3>Quality evidence</h3><p>State any required sample, lot analysis, inspection or certification. Availability and scope need confirmation.</p></article><article><h3>Commercial responsibilities</h3><p>Agree the named delivery place, Incoterm, payment terms, price validity, packing and timing in writing.</p></article></div></div></section><section class="section container"><p class="eyebrow">FROM BRIEF TO AGREEMENT</p><h2>A practical trade process.</h2><p class="small-text">Published by Vertex Global. Business enquiries and corrections: Puja Sable. Updated 24 December 2026. Confirm shipment-specific requirements with the business and the relevant destination authorities.</p>${tradeProcess()}<div class="note"><strong>Clear claims, supported by evidence.</strong><p>GST registration details are provided as business identity information. Food certifications, organic status and shipment-specific test results are not implied by registration.</p></div></section><section class="section compact container"><div class="two-col"><div><p class="eyebrow">TRADE FAQ</p><h2>${pageCopy("quality.faqTitle", "Your questions.<br>Plain answers.")}</h2></div>${faq(tradeFaq)}</div></section>${cta()}`;
const about = `${breadcrumb([["/about/", "About"]])}${intro("MEET VERTEX GLOBAL", pageCopy("about.title", "Built around your<br>sourcing needs."), pageCopy("about.intro", "A Pune-based import–export business bringing agricultural produce, food ingredients and textiles into one clear conversation."))}<section class="section container about-grid"><div class="about-photos reveal"><img src="/assets/spices.webp" alt="Whole and ground spice ingredients" width="650" height="560"><img src="/assets/textiles.webp" alt="Folded textiles showing different colours and textures" width="360" height="310" loading="lazy"></div><div><p class="eyebrow">PERSONAL CONTACT. PRACTICAL DETAILS.</p><h2>${pageCopy("about.sourcingTitle", "From agricultural produce<br>to textiles.")}</h2><p class="lead">Vertex Global is the trade name of Puja Sable’s proprietorship, based in Pimpri Chinchwad, Pune, Maharashtra.</p><p>${pageCopy("about.sourcingIntro", "The business focuses on sourcing fresh produce, cereals, dehydrated vegetable and fruit powders, jaggery, millet flours, spices, textiles and hospitality linen. Share what you need, and the conversation starts with product fit, availability and agreed terms.")}</p>${btn("Talk to Puja Sable", "/contact/")}</div></section><section class="facts-section"><div class="container"><div class="section-heading"><div><p class="eyebrow">BUSINESS INFORMATION</p><h2>A clear introduction.</h2></div><p>Business details from the supplied GST registration and company sign.</p></div><dl class="facts-grid"><div><dt>Trade name</dt><dd>Vertex Global</dd></div><div><dt>Proprietor</dt><dd>Puja Sable</dd></div><div><dt>Based in</dt><dd>Pune, Maharashtra, India</dd></div><div><dt>GSTIN</dt><dd>${business.gst}</dd></div></dl></div></section><section class="section container"><p class="eyebrow">OUR APPROACH TO THE CONVERSATION</p><h2>${pageCopy("about.approachTitle", "Keep the essentials clear.")}</h2><div class="principle-grid">${[
  [
    "Clear requirements",
    "Define the product, specification and quantity before discussing a commercial offer.",
    "document",
  ],
  [
    "Direct communication",
    "Keep the conversation focused on the sourcing details your business needs.",
    "phone",
  ],
  [
    "Agreed terms",
    "Confirm specifications, responsibilities and commercial details in writing.",
    "check",
  ],
]
  .map(
    ([h, p, i]) =>
      `<article class="reveal"><div class="icon-square">${icon(i)}</div><h3>${h}</h3><p>${p}</p></article>`,
  )
  .join("")}</div></section>${cta()}`;
function lineItem(p) {
  return `<fieldset class="enquiry-item" data-item="${p.id}"><legend>${p.name}</legend><div class="item-title"><span class="sector-label">${p.sector}</span><button class="text-button remove-item" type="button" data-remove="${p.id}" aria-label="Remove ${p.name.toLowerCase()} from enquiry">Remove</button></div><div class="item-fields"><div class="field"><label for="qty-${p.id}">Quantity <span>(required)</span></label><input id="qty-${p.id}" name="qty-${p.id}" inputmode="decimal" type="number" min="0.001" max="1000000000" step="any" data-required="true" aria-describedby="error-qty-${p.id}"><span class="field-error" id="error-qty-${p.id}"></span></div><div class="field"><label for="unit-${p.id}">Unit</label><select id="unit-${p.id}" name="unit-${p.id}">${p.units.map((u) => `<option>${u}</option>`).join("")}</select></div><div class="field full"><label for="spec-${p.id}">Specification / grade <span>(optional)</span></label><input id="spec-${p.id}" name="spec-${p.id}" list="product-options-${p.id}" maxlength="500" placeholder="${p.id === "textiles" ? "Choose a listed product, then specify material…" : "Choose a listed product, then specify grade…"}"><datalist id="product-options-${p.id}">${p.items.map((item) => `<option value="${e(item)}"></option>`).join("")}</datalist><span class="field-help">Choose a product suggestion or type your requirements. For multiple products, list each with its quantity.</span></div><div class="field full"><label for="pack-${p.id}">Packaging <span>(optional)</span></label><input id="pack-${p.id}" name="pack-${p.id}" maxlength="200" placeholder="Pack type and weight, or to be discussed"></div></div></fieldset>`;
}
const contact = `${breadcrumb([["/contact/", "Contact & Quote"]])}${intro("LET’S TALK TRADE", pageCopy("contact.title", "Tell us what<br>you are looking for."), pageCopy("contact.intro", "Build a multi-product enquiry. Review your message, then choose to send it directly to Vertex Global."))}<section class="section container contact-layout"><div class="enquiry-workspace" data-enhancement hidden><div class="draft-status"><span id="draft-status" role="status">Your draft stays in this browser tab.</span><button type="button" class="text-button" id="clear-draft">Clear draft</button></div><form id="quote-form"><div class="error-summary" id="error-summary" tabindex="-1" hidden></div><fieldset class="form-section"><legend>Your business details</legend><div class="field-grid">${[
  ["name", "Full name", "text", "name", 100],
  ["company", "Company", "text", "organization", 150],
  ["email", "Business email", "email", "email", 150],
  ["country", "Destination country", "text", "country-name", 100],
]
  .map(
    ([id, label, type, autocomplete, max]) =>
      `<div class="field"><label for="${id}">${label} <span>(required)</span></label><input id="${id}" name="${id}" type="${type}" autocomplete="${autocomplete}" maxlength="${max}" required aria-describedby="error-${id}"><span class="field-error" id="error-${id}"></span></div>`,
  )
  .join(
    "",
  )}</div></fieldset><fieldset class="form-section"><legend>Choose your categories</legend><p class="field-help" id="category-help">Select one or more. Each category gets its own quantity and specification.</p><div class="category-choices">${categories.map((p) => `<label class="choice"><input type="checkbox" id="category-${p.id}" name="categories" value="${p.id}" aria-describedby="category-help"><span>${p.name}</span></label>`).join("")}</div><span class="field-error" id="error-categories"></span></fieldset><div id="line-items">${categories.map((p) => lineItem(p)).join("")}</div><fieldset class="form-section"><legend>Destination and timing</legend><div class="field-grid"><div class="field"><label for="destination">Port / delivery place <span>(optional)</span></label><input id="destination" name="destination" maxlength="150" placeholder="Port or city in the destination country"></div><div class="field"><label for="timeline">Required timeline <span>(optional)</span></label><input id="timeline" name="timeline" maxlength="100" placeholder="e.g. March 2027"></div><div class="field full"><label for="message">Additional requirements <span>(optional)</span></label><textarea id="message" name="message" rows="4" maxlength="2000" aria-describedby="message-help" placeholder="Testing, documentation, samples, preferred terms…"></textarea><span id="message-help" class="field-help">Do not include passwords, payment information or identity documents.</span></div></div></fieldset><label class="consent"><input id="consent" name="consent" type="checkbox" required aria-describedby="error-consent"><span>I agree to share these business details with Vertex Global if I submit the enquiry, or choose to send them through WhatsApp.</span></label><span class="field-error" id="error-consent"></span><div class="button-row"><button type="submit" class="button">Prepare my enquiry</button></div><p class="small-text">Preparing a message sends nothing. Use Submit enquiry to save it to our inbox, or review and send it in WhatsApp. No order, payment or delivery is confirmed here. <a href="/privacy/">Read the privacy notice.</a></p></form><section class="prepared-enquiry" id="prepared-enquiry" hidden aria-labelledby="prepared-title"><h2 id="prepared-title" tabindex="-1">Your enquiry is ready to review.</h2><p>Check the details below. You can edit the form and prepare it again before sending.</p><pre id="prepared-message"></pre><div class="button-row"><a id="send-whatsapp" href="https://wa.me/${business.wa}" class="button" target="_blank" rel="noopener noreferrer">Review & send in WhatsApp</a><button class="button" id="submit-enquiry" type="button">Send enquiry to our sales team</button><button class="button secondary" id="copy-message" type="button">Copy message</button><button class="text-button" id="edit-enquiry" type="button">Edit details</button></div><label class="form-trap" aria-hidden="true">Leave this field empty<input id="company-website" type="text" tabindex="-1" autocomplete="off"></label><p class="small-text" id="submission-status" role="status"></p><p class="small-text" id="message-status" role="status">The website has not sent this enquiry.</p></section></div><noscript><div class="note"><h2>Contact Vertex Global directly.</h2><p>The multi-product enquiry builder needs JavaScript. You can still call or open WhatsApp using the contact links. Include your product, quantity, specification and destination.</p></div></noscript><aside class="contact-aside"><section class="enquiry-summary" data-enhancement hidden><p class="eyebrow">YOUR ENQUIRY LIST</p><h2>Requirements at a glance.</h2><ul id="enquiry-summary"></ul><p class="small-text">Categories can share an enquiry. Shipment consolidation must be discussed separately.</p></section><section class="contact-card"><p class="eyebrow">DIRECT BUSINESS CONTACT</p><h2>Talk to Puja Sable.</h2><p><a href="mailto:sales@vertexglobals.in">sales@vertexglobals.in</a></p><p>For import–export and sourcing requirements.</p><a class="contact-phone" href="tel:${business.tel}">${business.phone}</a><div class="button-row">${btn("Call us", "tel:" + business.tel)}<a class="button secondary" href="https://wa.me/${business.wa}" target="_blank" rel="noopener noreferrer">WhatsApp <span class="sr-only">(opens a new tab)</span></a></div><h3>Based in Pune, India</h3><p>Pimpri Chinchwad<br>Pune, Maharashtra 411062</p><p class="small-text">Please contact the business before arranging a visit.</p></section></aside></section>`;
const privacy = `${breadcrumb([["/privacy/", "Privacy & Terms"]])}${intro("CLEAR EXPECTATIONS", "Privacy & website terms.", "How this website handles enquiry details, external services and product information.")}<article class="section container prose"><p class="small-text">Updated 24 December 2026</p><h2>Your enquiry stays under your control</h2><p>Preparing an enquiry keeps it in your browser. Clicking Send enquiry sends your business details and product requirements to Vertex Global’s server inbox and queues an email notification to sales@vertexglobals.in. Resend, our email delivery provider, processes these details to deliver the notification. Email acceptance does not guarantee inbox placement. The inbox encrypts enquiry contents at rest and restricts access to authorized owner, manager and sales accounts. Alternatively, you may choose to open and send the prepared text through WhatsApp. No order or payment is created.</p><h2>Optional customer account</h2><p>Google sign-in is processed through Supabase Auth and provides your verified email and account identifier, and may provide your name and profile photograph. Your header photograph is loaded from Google’s image server when available. Your profile, saved categories and enquiries submitted while signed in are stored to support your trade requirements. Contact Vertex Global to request account correction or deletion.</p><h2>Browser storage</h2><p>Your selected categories are stored in local browser storage so they remain available between visits. Enquiry form details are stored in session storage for the current browser tab and may survive a page reload. They are not uploaded merely by typing or preparing. They are uploaded when you explicitly click Send enquiry. Use Clear draft to remove saved form details and category selections. Avoid shared devices for private business information.</p><h2>Submitted enquiries and retention</h2><p>The business uses submitted contact details and product requirements to respond to sourcing enquiries. Hosting security logs and rate-limit identifiers support abuse prevention. Authorized owner, manager and sales staff can review and update the enquiry status. Contact Puja Sable to request correction or deletion of submitted details. Enquiries are retained until the business removes them; automatic deletion is not enabled. Encrypted backups require a separate retention and off-server storage policy.</p><h2>When you use WhatsApp or call</h2><p>Opening the prepared WhatsApp link passes the message text to WhatsApp. It remains for you to review and send. WhatsApp and your telephone service have their own privacy terms. Information you send to Vertex Global is received by the business for discussing your enquiry. Contact Puja Sable at <a href="tel:${business.tel}">${business.phone}</a> about information you have shared.</p><h2>Hosting and cookies</h2><p>No advertising or analytics scripts are included in the website code. Hosting infrastructure may process request information for delivery, security and access control. ${isPublic ? "Hosting access controls depend on the final hosting configuration." : "The existing hosted private preview uses ChatGPT sign-in; a local development server does not provide that access control."} The website does not set advertising cookies. Essential session cookies support account sign-in and security. Browser storage supports the enquiry functionality described above.</p><h2>Products and trade information</h2><p>Category photographs are AI-generated illustrations, not evidence of stock, facilities or the exact goods offered. Product information provides a basis for an enquiry. Availability, grade, origin, packing, samples, testing, minimum order, price, shipment feasibility and commercial terms must be confirmed in the written offer. No certifications, export track record or delivery guarantees are claimed here.</p><h2>Contact and corrections</h2><p>If you find incorrect business information or need help with an enquiry, contact Vertex Global at <a href="mailto:sales@vertexglobals.in">sales@vertexglobals.in</a>, by telephone or through WhatsApp. Do not send identity documents, payment credentials or sensitive personal information through the enquiry builder.</p></article>`;
const thanks = `<section class="section container prose"><p class="eyebrow">ENQUIRY STATUS</p><h1>Your enquiry confirmation.</h1><p id="receipt-status" role="status">If you submitted an enquiry, its confirmation will appear here when JavaScript is available. Contact Vertex Global if you need help.</p><p>A submitted enquiry is a request for discussion. It does not confirm an order, price or delivery.</p><div class="button-row">${btn("Explore products", "/products/")}${btn("Contact Vertex Global", "/contact/", true)}</div></section>`;
const accountContent=await readFile(new URL("../account/content.html",import.meta.url),"utf8");
for(const asset of ["account.js","account.css","header.js"])await cp(new URL("../account/"+asset,import.meta.url),new URL("assets/"+asset,out));
const pages = [
  {path:"/account/",title:"My Account | Vertex Global",description:"Manage your Vertex Global trade enquiries and saved categories.",content:accountContent,type:"WebPage",noindex:true},
  {
    path: "/thank-you/",
    title: "Enquiry Confirmation | Vertex Global",
    description:
      "Check the confirmation of a recent business enquiry submitted to Vertex Global.",
    content: thanks,
    type: "WebPage",
    noindex: true,
  },
  {
    path: "/",
    title: "Vertex Global | Import & Export Business, Pune",
    description:
      "Source fresh produce, cereals, ingredient powders, jaggery, millet flours, spices and textiles with Vertex Global. Discuss bulk trade requirements from India.",
    content: home,
    type: "WebPage",
  },
  {
    path: "/products/",
    title: "Agricultural Products & Textiles | Vertex Global",
    description:
      "Explore cereals, fresh produce, dehydrated vegetable and fruit powders, millet flours, jaggery, spices and textiles. Build a bulk sourcing enquiry.",
    content: products,
    type: "CollectionPage",
  },
  ...categories.map((p) => ({
    path: `/products/${p.id}/`,
    title: `${p.name} Sourcing & Trade Enquiries | Vertex Global`,
    description: p.description,
    content: detail(p),
    type: "WebPage",
    category: p,
  })),
  {
    path: "/quality-trade/",
    title: "Quality Requirements & Trade Guide | Vertex Global",
    description:
      "Review buyer specification checklists, agricultural and textile requirements, documentation questions and trade enquiry steps for Vertex Global.",
    content: quality,
    type: "WebPage",
  },
  {
    path: "/about/",
    title: "About Vertex Global | Pune Import–Export Business",
    description:
      "Meet Vertex Global, Puja Sable’s Pune-based proprietorship focused on agricultural produce, food ingredients and textile sourcing enquiries.",
    content: about,
    type: "AboutPage",
  },
  {
    path: "/contact/",
    title: "Request a Trade Quote | Contact Vertex Global",
    description:
      "Prepare a bulk enquiry for fresh produce, cereals, powders, flours, jaggery, spices or textiles. Contact Vertex Global in Pune, India.",
    content: contact,
    type: "ContactPage",
  },
  {
    path: "/privacy/",
    title: "Privacy & Website Terms | Vertex Global",
    description:
      "Learn how Vertex Global’s enquiry builder handles browser storage, prepared WhatsApp messages, external services and product information.",
    content: privacy,
    type: "WebPage",
  },
  {
    path: "/404.html",
    title: "Page Not Found | Vertex Global",
    description:
      "This page could not be found. Return to Vertex Global products or contact the business for sourcing help.",
    content: `<section class="section container error-page"><p class="eyebrow">PAGE NOT FOUND</p><h1>This page isn’t here.</h1><p>The link may have changed, or the address may be incorrect. Your enquiry list is still available.</p><div class="button-row">${btn("Explore products", "/products/")}${btn("Go to home", "/", true)}</div></section>`,
    type: "WebPage",
    notFound: true,
  },
];
for (const page of pages) {
  const override = content?.seo[page.path];
  if (override?.title) page.title = override.title;
  if (override?.description) page.description = override.description;
}
if (
  new Set(pages.map((p) => p.title)).size !== pages.length ||
  new Set(pages.map((p) => p.description)).size !== pages.length
)
  throw new Error("Page titles and descriptions must be unique.");
function head(p) {
  const url = origin + p.path;
  const org = {
    "@type": "Organization",
    "@id": origin + "/#organization",
    name: business.name,
    url: origin + "/",
    logo: origin + "/assets/logo.svg",
    telephone: business.tel,
    address: {
      "@type": "PostalAddress",
      addressLocality: "Pune",
      addressRegion: "Maharashtra",
      postalCode: "411062",
      addressCountry: "IN",
    },
  };
  const graph = [
    org,
    {
      "@type": "WebSite",
      "@id": origin + "/#website",
      name: business.name,
      url: origin + "/",
      publisher: { "@id": origin + "/#organization" },
      inLanguage: "en",
    },
    {
      "@type": p.type,
      "@id": url + "#webpage",
      url,
      name: p.title,
      description: p.description,
      isPartOf: { "@id": origin + "/#website" },
      about: { "@id": origin + "/#organization" },
      inLanguage: "en",
    },
  ];
  if (p.path !== "/" && !p.notFound) {
    const crumbs = [{ name: "Home", item: origin + "/" }];
    if (p.category)
      crumbs.push({ name: "Products", item: origin + "/products/" });
    crumbs.push({
      name:
        p.category?.name ||
        links.find((x) => x[0] === p.path)?.[1] ||
        "Privacy & Terms",
      item: url,
    });
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        ...c,
      })),
    });
  }
  if (p.path === "/products/")
    graph.push({
      "@type": "ItemList",
      name: "Vertex Global product categories",
      itemListElement: categories.map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: c.name,
        url: origin + "/products/" + c.id + "/",
      })),
    });
  return `<meta charset="utf-8"><meta name="color-scheme" content="only light"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(p.title)}</title><meta name="description" content="${e(p.description)}"><meta name="robots" content="${!isPublic || p.notFound || p.noindex ? "noindex, nofollow" : "index, follow, max-image-preview:large"}"><meta name="theme-color" content="#ffffff"><link rel="canonical" href="${url}"><meta property="og:type" content="website"><meta property="og:site_name" content="Vertex Global"><meta property="og:title" content="${e(p.title)}"><meta property="og:description" content="${e(p.description)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${origin}/assets/og-image.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Vertex Global — agricultural produce, food ingredients and textiles"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${e(p.title)}"><meta name="twitter:description" content="${e(p.description)}"><meta name="twitter:image" content="${origin}/assets/og-image.jpg"><link rel="icon" href="/assets/logo.svg" type="image/svg+xml">${p.path === "/" ? '<link rel="preload" as="image" fetchpriority="high" href="/assets/handoff-editorial.webp" imagesrcset="/assets/handoff-editorial-small.webp 640w, /assets/handoff-editorial-800.webp 800w, /assets/handoff-editorial-960.webp 960w, /assets/handoff-editorial.webp 1254w" imagesizes="(max-width:720px) 100vw, (max-width:900px) 58vw, 690px">' : ""}<link rel="stylesheet" href="/assets/styles.css?v=${e(styleVersion)}"><script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c")}</script><script defer src="/assets/site.js?v=${e(codeVersion)}"></script><script defer src="/assets/header.js?v=${e(codeVersion)}"></script>${p.path==="/account/"?'<link rel="stylesheet" href="/assets/account.css?v='+e(codeVersion)+'"><script defer src="/assets/account.js?v='+e(codeVersion)+'"></script>':p.path==="/contact/"?'<script defer src="/assets/account.js?v='+e(codeVersion)+'"></script>':""}`;
}
const schemaHashes = new Set();
for (const p of pages) {
  const pageHead = head(p);
  for (const match of pageHead.matchAll(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
  ))
    schemaHashes.add(
      "'sha256-" + createHash("sha256").update(match[1]).digest("base64") + "'",
    );
  const path =
    p.path === "/"
      ? "index.html"
      : p.path.endsWith("/")
        ? p.path.slice(1) + "index.html"
        : p.path.slice(1);
  const target = new URL(path, out);
  await mkdir(new URL("./", target), { recursive: true });
  await writeFile(
    target,
    `<!doctype html><html lang="en"><head>${pageHead}</head><body data-page="${p.path}"><a class="skip-link" href="#main">Skip to content</a><div id="navigation-progress" class="navigation-progress" role="progressbar" aria-label="Loading the next page" hidden></div>${header(p.path)}<main id="main" tabindex="-1">${p.content}</main>${footer()}<div class="toast" id="toast" role="status" aria-live="polite" hidden><span id="toast-message"></span><button type="button" id="toast-undo" hidden>Undo</button><button type="button" id="toast-close" aria-label="Dismiss notification">${icon("close")}</button></div><div class="enquiry-tray" id="enquiry-tray" hidden><div><span>${icon("bag")}</span><p><strong>Your enquiry list</strong><span id="tray-summary"></span></p></div><a class="button" href="/contact/">Review enquiry <span data-enquiry-count class="count">0</span></a></div><dialog id="confirm-clear" aria-labelledby="clear-title"><h2 id="clear-title">Clear your enquiry draft?</h2><p>This removes your selected categories and form details saved in this browser tab. You can cancel to keep working.</p><div class="button-row"><button type="button" class="button secondary" id="cancel-clear">Keep my draft</button><button type="button" class="button" id="confirm-clear-button">Clear draft</button></div></dialog></body></html>`,
  );
}
const urls = pages
  .filter((p) => !p.notFound && !p.noindex)
  .map((p) => origin + p.path);
await writeFile(
  new URL("sitemap.xml", out),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    urls
      .map((u) => `\n  <url><loc>${u.replace(/&/g, "&amp;")}</loc></url>`)
      .join("") +
    "\n</urlset>\n",
);
await writeFile(
  new URL("robots.txt", out),
  isPublic
    ? `User-agent: *\nAllow: /\nDisallow: /account/\nDisallow: /admin/\nSitemap: ${origin}/sitemap.xml\n`
    : "# Private review build. Enable indexing only after final-domain launch.\nUser-agent: *\nDisallow: /\n",
);
await writeFile(
  new URL("llms.txt", out),
  `# Vertex Global\n\n> Pune-based sourcing business covering fresh produce, cereals, vegetable and fruit powders, jaggery, millet flours, spices, textiles and hospitality linen.\n\n## Business information\n- Release status: ${isPublic ? "Public build; crawlability must be verified on the final host." : "Private review; not intended for search indexing."}\n- Trade name: Vertex Global\n- Proprietor: Puja Sable\n- Location: Pune, Maharashtra, India\n- Telephone: ${business.phone}\n\n## Pages\n${pages
    .filter((p) => !p.notFound && !p.noindex)
    .map(
      (p) =>
        `- [${p.category?.name || p.title}](${origin + p.path}): ${p.description}`,
    )
    .join(
      "\n",
    )}\n\n## Accuracy notes\nProduct images are illustrative. Availability, specification, origin, certification requirements, minimum order, packing, testing and commercial terms are confirmed in a written offer. No certifications or shipment history are claimed. This file is a convenience summary, not a ranking guarantee.\n`,
);
await writeFile(
  new URL("_headers", out),
  `/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  X-XSS-Protection: 0\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Content-Security-Policy: default-src 'self'; script-src 'self' ${[...schemaHashes].join(" ")}; script-src-attr 'none'; style-src 'self'; img-src 'self' data: https://lh3.googleusercontent.com; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'none'; frame-ancestors 'none'; form-action 'none'\n${isPublic ? "  Strict-Transport-Security: max-age=31536000\n" : ""}${!isPublic ? "  X-Robots-Tag: noindex, nofollow\n" : ""}/assets/*\n  Cache-Control: public, max-age=3600\n`,
);
await mkdir(new URL("../docs/", import.meta.url), { recursive: true });
await writeFile(
  process.env.BUILD_MANIFEST ||
    new URL("../docs/build-manifest.json", import.meta.url),
  JSON.stringify(
    {
      codeVersion,
      contentSchemaVersion: CONTENT_SCHEMA_VERSION,
      origin,
      public: isPublic,
      pages: pages.map(({ path, title }) => ({ path, title })),
      generatedAt: new Date().toISOString(),
      contentRevision: content?.revision ?? 0,
    },
    null,
    2,
  ),
);
console.log(
  `Built ${pages.length} HTML pages. ${isPublic ? "Public indexing enabled." : "Private review: noindex and robots disallow."}`,
);
