import {cleanupFixture} from './test-fixture-cleanup.mjs';
import test from "node:test";
import {
  PAGE_FIELDS,
  seedContent,
  validateContent,
} from "../server/content.mjs";
import assert from "node:assert/strict";
import { createApplication } from "../server/app.mjs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import {
  hashPassword,
  newTotpSecret,
  totp,
  seal,
} from "../server/security.mjs";
import sharp from "sharp";
test("page overrides validate old snapshots and reject unknown or non-text values", () => {
  const old = seedContent();
  delete old.pages;
  assert.deepEqual(validateContent(old).pages, {});
  assert.equal(PAGE_FIELDS.length, new Set(PAGE_FIELDS.map((f) => f.key)).size);
  for (const pages of [
    { "unknown.field": "value" },
    { "home.title": null },
    { "home.title": "x".repeat(101) },
    null,
  ]) {
    assert.throws(() => validateContent({ ...old, pages }));
  }
  assert.deepEqual(
    validateContent({ ...old, pages: { "home.title": "  " } }).pages,
    {},
  );
});
test("CMS and admin endpoints: drafts, publication, rollback, media privacy and role boundaries", async () => {
  const root = await mkdtemp(join(tmpdir(), "vg-api-new-"));
  const key = randomBytes(32);
  const config = {
    dataDir: root,
    key,
    production: false,
    publicSite: false,
    siteOrigin: "https://vertexglobals.in",
    origin: "",
    cookieName: "vg_session",
    trustedProxies: [],
    databaseUrl: process.env.VG_CMS_TEST_DATABASE_URL,
  };
  if (
    config.databaseUrl &&
    !["127.0.0.1", "localhost"].includes(new URL(config.databaseUrl).hostname)
  )
    throw new Error("Local disposable database only");
  let app;
  try {
    app = await createApplication(config);
    await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
    config.origin = "http://127.0.0.1:" + app.server.address().port;
    const password = "Fixture-only-password-2026!",
      passwordHash = await hashPassword(password);
    const db = app.store.db;
    await app.store.set("dummyHash", passwordHash);
    async function request(route, auth, method = "GET", body, headers = {}) {
      const r = await fetch(config.origin + route, {
        method,
        headers: {
          ...(auth ? { Cookie: auth.cookie, "X-CSRF-Token": auth.csrf } : {}),
          ...(method !== "GET"
            ? { Origin: config.origin, "Content-Type": "application/json" }
            : {}),
          ...headers,
        },
        body:
          body === undefined
            ? undefined
            : Buffer.isBuffer(body)
              ? body
              : JSON.stringify(body),
      });
      const data = await r.json();
      return { status: r.status, data, cookie: r.headers.get("set-cookie") };
    }
    async function login(role) {
      const email = role + "@fixture.example",
        secret = newTotpSecret();
      await db
        .prepare(
          "INSERT INTO users(email,password_hash,role,totp_secret) VALUES(?,?,?,?)",
        )
        .run(email, passwordHash, role, seal(secret, key));
      const r = await request("/api/login", null, "POST", {
        email,
        password,
        code: totp(secret),
      });
      assert.equal(r.status, 200);
      return { cookie: r.cookie.split(";")[0], csrf: r.data.csrf };
    }
    const owner = await login("owner"),
      editor = await login("editor");
    // Explicitly simulate a pre-CMS stored draft. It must remain usable without
    // migration and its existing product descriptions must survive page editing.
    const legacy = seedContent();
    delete legacy.pages;
    legacy.products[0].short =
      "Legacy product copy that must survive the CMS upgrade.";
    await app.store.set("draft", legacy);
    const initial = await request("/api/admin/content", owner);
    assert.equal(initial.data.pageFields.length, PAGE_FIELDS.length);
    const baseline = await request("/api/admin/publish", owner, "POST", {
      revision: initial.data.content.revision,
    });
    assert.equal(baseline.status, 200);
    const pages = Object.fromEntries(
      PAGE_FIELDS.map((field, i) => [
        field.key,
        "CMS-FIELD-" + i + " <script>inert</script>",
      ]),
    );
    const draft = { ...initial.data.content, pages };
    assert.equal(
      (
        await request("/api/admin/content", editor, "PUT", {
          ...draft,
          pages: { ...pages, unexpected: "no" },
        })
      ).status,
      400,
    );
    const saved = await request("/api/admin/content", editor, "PUT", draft);
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.data.content.pages, pages);
    assert.equal(
      saved.data.content.products[0].short,
      legacy.products[0].short,
    );
    assert.equal(
      (await request("/api/admin/content", editor, "PUT", draft)).status,
      409,
    );
    assert.equal(
      (
        await request("/api/admin/publish", editor, "POST", {
          revision: saved.data.content.revision,
        })
      ).status,
      403,
    );
    assert.doesNotMatch(
      await (await fetch(config.origin + "/")).text(),
      /CMS-FIELD-/,
    );
    // Old clients that omit pages must not wipe the saved overrides.
    const legacyEdit = structuredClone(saved.data.content);
    delete legacyEdit.pages;
    const compatible = await request(
      "/api/admin/content",
      editor,
      "PUT",
      legacyEdit,
    );
    assert.equal(compatible.status, 200);
    assert.deepEqual(compatible.data.content.pages, pages);

    const id = "VG-ABCDEF0123456789";
    const payload = {
      name: "Test Buyer",
      company: "Test Company",
      email: "buyer@example.com",
      country: "India",
      destination: "",
      timeline: "",
      message: "Test",
      items: [
        {
          id: "onions",
          quantity: "1",
          unit: "Metric tonnes",
          specification: "Test",
          packaging: "Test",
          privateField: "PRIVATE",
        },
      ],
      idempotency: "INTERNAL-IDEMPOTENCY",
    };
    await db
      .prepare(
        "INSERT INTO enquiries(id,payload,created,idempotency,receipt_hash,receipt_expires) VALUES(?,?,?,?,?,?)",
      )
      .run(
        id,
        seal(JSON.stringify(payload), key),
        Date.now(),
        randomUUID(),
        "receipt-private",
        0,
      );
    await db
      .prepare(
        "INSERT INTO enquiry_mail_outbox(enquiry_id,status,next_attempt) VALUES(?,?,?)",
      )
      .run(id, "review", Date.now());
    for (const route of ["overview", "team", "integrations", "media"])
      assert.equal((await request("/api/admin/" + route)).status, 401, route);
    for (const route of ["team", "integrations"])
      assert.equal(
        (await request("/api/admin/" + route, editor)).status,
        403,
        route,
      );
    const summary = await request("/api/admin/overview", owner);
    assert.equal(summary.status, 200);
    assert.deepEqual(summary.data.enquiries, {
      total: 1,
      new: 1,
      contacted: 0,
      closed: 0,
      last30Days: 1,
    });
    const es = await request("/api/admin/overview", editor);
    assert.equal(es.status, 200);
    assert.equal("enquiries" in es.data, false);
    const team = await request("/api/admin/team", owner);
        "/api/admin/customers",
    assert.equal(team.status, 200);
    assert.equal(team.data.accounts.length, 2);
    assert.deepEqual(Object.keys(team.data.accounts[0]).sort(), [
      "active",
      "email",
      "id",
      "role",
      "self",
    ]);
    assert.equal(team.data.accounts[0].self, true);
    const integrations = await request("/api/admin/integrations", owner);
    assert.equal(integrations.status, 200);
    assert.equal(integrations.data.email.configured, false);
    assert.equal(integrations.data.email.notifications.review, 1);
    assert.equal(
      integrations.data.database.engine,
      config.databaseUrl ? "postgres" : "sqlite",
    );
    assert.equal("apiKey" in integrations.data.email, false);
    const detail = await request("/api/admin/enquiries/" + id, owner);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.details.email, payload.email);
    assert.equal("idempotency" in detail.data.details, false);
    assert.equal("privateField" in detail.data.details.items[0], false);
    const update = await request("/api/admin/enquiries/" + id, owner, "PUT", {
      status: "contacted",
    });
    assert.equal(update.status, 200);
    assert.equal(
      (await request("/api/admin/overview", owner)).data.enquiries.contacted,
      1,
    );
    const photo = await sharp({
      create: { width: 250, height: 250, channels: 3, background: "#886644" },
    })
      .png()
      .toBuffer();
    const upload = await request("/api/admin/media", editor, "POST", photo, {
      "Content-Type": "image/png",
    });
    assert.equal(upload.status, 201);
    const photos = await request("/api/admin/media", editor);
    assert.equal(photos.status, 200);
    assert.equal(photos.data.media[0].path, upload.data.path);
    assert.ok(photos.data.media[0].sizeBytes > 0);
    const unselected = await request(
      "/api/admin/media",
      editor,
      "POST",
      photo,
      { "Content-Type": "image/png" },
    );
    assert.equal(unselected.status, 201);
    const withImage = structuredClone(compatible.data.content);
    withImage.products[0].image = upload.data.path;
    const finalDraft = await request(
      "/api/admin/content",
      editor,
      "PUT",
      withImage,
    );
    assert.equal(finalDraft.status, 200);
    assert.equal((await fetch(config.origin + upload.data.path)).status, 404);
    const published = await request("/api/admin/publish", owner, "POST", {
      revision: finalDraft.data.content.revision,
    });
    assert.equal(published.status, 200);
    const routes = {
      Homepage: "/",
      Products: "/products/",
      "Quality & trade": "/quality-trade/",
      About: "/about/",
      Contact: "/contact/",
      "Shared website content": "/",
    };
    const htmlByRoute = new Map();
    for (const route of new Set(Object.values(routes)))
      htmlByRoute.set(route, await (await fetch(config.origin + route)).text());
    for (const [i, field] of PAGE_FIELDS.entries()) {
      const html = htmlByRoute.get(routes[field.group]);
      assert.ok(
        html.includes("CMS-FIELD-" + i + " &lt;script&gt;inert&lt;/script&gt;"),
        field.key,
      );
      assert.ok(!html.includes("<script>inert</script>"), field.key);
    }
    assert.equal((await fetch(config.origin + upload.data.path)).status, 200);
    assert.equal(
      (await fetch(config.origin + unselected.data.path)).status,
      404,
    );
    assert.equal(
      (await fetch(config.origin + unselected.data.preview)).status,
      401,
    );
    const preview = await fetch(config.origin + unselected.data.preview, {
      headers: { Cookie: editor.cookie },
    });
    assert.equal(preview.status, 200);
    const restore = await request("/api/admin/rollback", owner, "POST", {
      id: baseline.data.release,
    });
    assert.equal(restore.status, 200);
    assert.doesNotMatch(
      await (await fetch(config.origin + "/")).text(),
      /CMS-FIELD-/,
    );
    assert.deepEqual(
      (await request("/api/admin/content", owner)).data.content.pages,
      {},
    );
    assert.equal((await fetch(config.origin + upload.data.path)).status, 404);
    const editorId = team.data.accounts.find((a) => a.role === "editor").id,
      ownerId = team.data.accounts.find((a) => a.role === "owner").id;
    const revoke = "/api/admin/team/" + editorId + "/revoke-sessions";
    assert.equal((await request(revoke, editor, "POST", {})).status, 403);
    assert.equal(
      (await request(revoke, { cookie: owner.cookie }, "POST", {})).status,
      403,
    );
    assert.equal(
      (
        await request(
          "/api/admin/team/" + ownerId + "/revoke-sessions",
          owner,
          "POST",
          {},
        )
      ).status,
      403,
    );
    assert.equal(
      (await request(revoke, owner, "POST", { role: "owner" })).status,
      400,
    );
    assert.equal((await request(revoke, owner, "POST", {})).status, 200);
    assert.equal((await request("/api/admin/content", editor)).status, 401);
    const audit = await request("/api/admin/audit", owner);
    assert.ok(
      audit.data.events.some((e) => e.event === "editor_sessions_revoked"),
    );
    assert.equal(
      (await request("/api/admin/backup", owner, "POST", { unexpected: true }))
        .status,
      400,
    );
    const backup = await request("/api/admin/backup", owner, "POST", {});
    assert.equal(backup.status, 201);
    assert.ok(
      (await request("/api/admin/integrations", owner)).data.backup
        .lastCreatedAt > 0,
    );
    console.log(
      "New API tests passed on " +
        app.store.engine +
        ": owner/editor isolation, aggregate counts, team session revocation, media inventory, field allowlists, transactional status, integration metadata, backup validation.",
    );
  } finally {
    if (app) await new Promise((resolve) => app.server.close(resolve));
    await cleanupFixture(root);
  }
});

// VM smoke test for the UI routing and request serialization. This deliberately
// does not claim to be a real browser or a visual layout test.
test("expanded admin navigation and page save wire to the matching APIs", async () => {
  const { default: vm } = await import("node:vm");
  const { readFile } = await import("node:fs/promises");
  const script = await readFile(
    new URL("../admin/admin.js", import.meta.url),
    "utf8",
  );
  const html = await readFile(
    new URL("../admin/index.html", import.meta.url),
    "utf8",
  );
  const tick = () => new Promise((resolve) => setImmediate(resolve));
  const views = [...html.matchAll(/data-view="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(views.length, 14);
  assert.equal(new Set(views).size, 14);
  const ownerViews = [
    "customers",
    "enquiries",
    "analytics",
    "publish",
    "team",
    "integrations",
    "audit",
    "backups",
  ];
  function el(props = {}) {
    return {
      hidden: false,
      value: "",
      innerHTML: "",
      textContent: "",
      dataset: {},
      type: "button",
      disabled: false,
      attributes: new Map(),
      setAttribute(k, v) {
        this.attributes.set(k, v);
      },
      removeAttribute(k) {
        this.attributes.delete(k);
      },
      hasAttribute(k) {
        return this.attributes.has(k);
      },
      getAttribute(k) {
        return this.attributes.get(k);
      },
      reset() {},
      focus() {},
      replaceChildren() {
        this.innerHTML = "";
      },
      scrollIntoView() {},
      ...props,
    };
  }
  async function boot(role) {
    const nodes = new Map(
      [
        "workspace",
        "login-form",
        "login-screen",
        "admin-shell",
        "account-label",
        "mode-label",
        "notice",
        "error",
        "enquiry-count",
        "enquiry-rows",
        "enquiry-filter",
        "enquiry-search",
        "enquiry-detail",
        "enquiry-status",
      ].map((id) => ["#" + id, el({ id })]),
    );
    nodes.get("#admin-shell").hidden = true;
    const nav = views.map((view) => el({ dataset: { view } }));
    const owner = nav.filter((n) => ownerViews.includes(n.dataset.view));
    const handlers = {},
      requests = [];
    let content = seedContent();
    const stats = {
      draftRevision: 0,
      productCategories: 9,
      mediaCount: 0,
      activeRelease: null,
      public: false,
      publishing: false,
      ...(role === "owner"
        ? {
            enquiries: {
              total: 0,
              new: 0,
              contacted: 0,
              closed: 0,
              last30Days: 0,
            },
          }
        : {}),
    };
    const config = {
      database: { engine: "postgres", remote: true },
      email: {
        configured: false,
        notifications: { pending: 0, accepted: 0, review: 0 },
      },
      website: { public: false },
      backup: { lastCreatedAt: null },
    };
    const doc = {
      querySelector: (s) => nodes.get(s),
      querySelectorAll: (s) => (s === "[data-owner]" ? owner : nav),
      addEventListener: (name, fn) => (handlers[name] = fn),
      body: el(),
      activeElement: null,
    };
    async function fetch(path, options) {
      requests.push({ path, options });
      let data;
      if (path === "/api/session")
        data = {
          user: { email: "fixture@example.com", role },
          csrf: "FIXTURE-CSRF",
        };
      else if (path === "/api/admin/content") {
        if (options.method === "PUT") {
          content = JSON.parse(options.body);
          content.revision++;
          data = { content };
        } else
          data = {
            content,
            pageFields: PAGE_FIELDS,
            categories: content.products.map((p) => ({ id: p.id, name: p.id })),
            media: [],
            public: false,
          };
      } else if (path === "/api/admin/overview") data = stats;
      else if (path === "/api/admin/enquiries") data = { enquiries: [] };
      else if (path === "/api/admin/media") data = { media: [] };
      else if (path === "/api/admin/releases")
        data = { releases: [], active: null };
      else if (path === "/api/admin/team") data = { accounts: [] };
      else if (path === "/api/admin/customers") data = { customers: [], hasMore: false };
      else if (path === "/api/admin/audit") data = { events: [] };
      else if (path === "/api/admin/integrations") data = config;
      else throw new Error("Unexpected mocked API: " + path);
      return { ok: true, status: 200, json: async () => structuredClone(data) };
    }
    vm.runInNewContext(script, {
      document: doc,
      fetch,
      structuredClone,
      confirm: () => true,
      addEventListener() {},
      setTimeout: () => 0,
      clearTimeout() {},
    });
    await tick();
    await tick();
    assert.match(nodes.get("#workspace").innerHTML, /<h1>Overview/);
    assert.equal(
      owner.every((n) => n.hidden),
      role !== "owner",
    );
    const click = async (view) => {
      handlers.click({
        target: { closest: () => nav.find((n) => n.dataset.view === view) },
        preventDefault() {},
      });
      await tick();
      await tick();
    };
    return { nodes, requests, handlers, click };
  }
  const owner = await boot("owner");
  for (const view of views) {
    await owner.click(view);
    assert.match(owner.nodes.get("#workspace").innerHTML, /<h1>/, view);
    assert.equal(owner.nodes.get("#error").hidden, true, view);
  }
  await owner.click("pages");
  const form = {
    id: "page-form",
    reportValidity: () => true,
    elements: {
      namedItem: (key) => ({
        value: key === "home.title" ? "New page title" : "",
      }),
    },
  };
  owner.handlers.submit({
    target: form,
    submitter: el({ type: "submit" }),
    preventDefault() {},
  });
  await tick();
  await tick();
  const save = owner.requests.find(
    (r) => r.path === "/api/admin/content" && r.options.method === "PUT",
  );
  assert.ok(save);
  assert.equal(
    JSON.parse(save.options.body).pages["home.title"],
    "New page title",
  );
  assert.equal(save.options.headers["X-CSRF-Token"], "FIXTURE-CSRF");
  const editor = await boot("editor");
  for (const view of ownerViews) {
    await editor.click(view);
    assert.match(
      editor.nodes.get("#error").textContent,
      /Owner access required/,
    );
  }
  assert.equal(
    editor.requests.some((r) =>
      [
        "/api/admin/team",
        "/api/admin/customers",
        "/api/admin/integrations",
        "/api/admin/enquiries",
      ].includes(r.path),
    ),
    false,
  );
});
