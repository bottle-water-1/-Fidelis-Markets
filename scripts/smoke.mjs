#!/usr/bin/env node
/**
 * Full HTTP smoke test for the client portal and staff back office.
 * Requires a running server (npm run dev / npm start) and a seeded database.
 *
 *   node scripts/smoke.mjs
 *   SMOKE_BASE_URL=http://localhost:3001 node scripts/smoke.mjs
 *
 * The suite registers, mutates and soft-deletes accounts, so it refuses to run
 * against a non-local origin unless SMOKE_ALLOW_REMOTE=1 is set explicitly.
 */

import path from "node:path";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(path.join(process.cwd(), file));
  } catch {
    /* optional */
  }
}

const BASE = (process.env.SMOKE_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
if (!LOCAL_ORIGIN.test(BASE) && process.env.SMOKE_ALLOW_REMOTE !== "1") {
  console.error("");
  console.error(`  Refusing to run the destructive smoke suite against ${BASE}.`);
  console.error("  Point SMOKE_BASE_URL at a local server, or set SMOKE_ALLOW_REMOTE=1");
  console.error("  only when the target database holds disposable test data.");
  console.error("");
  process.exit(1);
}
const USER_EMAIL = process.env.SEED_USER_EMAIL ?? "godswill@fidelismarkets.demo";
const USER_PASSWORD = process.env.SEED_USER_PASSWORD ?? "Password123!";
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@fidelismarkets.demo";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "Admin123!Demo";

const results = [];
let cookieJar = {};

function jarFrom(response) {
  const raw =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [response.headers.get("set-cookie")].filter(Boolean);
  const jar = {};
  for (const line of raw) {
    const [pair] = line.split(";");
    const idx = pair.indexOf("=");
    if (idx > 0) jar[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
  }
  return jar;
}

function cookieHeader(jar = cookieJar) {
  return Object.entries(jar)
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}=${value}`)
    .join("; ");
}

async function request(pathname, options = {}) {
  const headers = { ...(options.headers ?? {}) };
  const jar = options.jar ?? cookieJar;
  const cookies = cookieHeader(jar);
  if (cookies && !headers.Cookie) headers.Cookie = cookies;
  const response = await fetch(`${BASE}${pathname}`, {
    redirect: "manual",
    ...options,
    headers,
  });
  return response;
}

function check(name, condition, detail = "") {
  results.push({ name, ok: Boolean(condition), detail });
  const icon = condition ? "PASS" : "FAIL";
  console.log(`  [${icon}] ${name}${detail && !condition ? ` — ${detail}` : ""}`);
}

/** Registers a disposable client with its own forwarded IP so rate limits stay isolated. */
async function registerSmokeUser(label) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `smoke-${label}-${suffix}@fidelismarkets.demo`;
  const password = "Password123!";
  const forwardedFor = `198.51.100.${Math.floor(Math.random() * 200) + 10}`;
  const response = await request("/api/auth/register", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": forwardedFor,
    },
    body: JSON.stringify({
      firstName: "Smoke",
      lastName: "Control",
      email,
      password,
      country: "USA",
      acceptTerms: true,
    }),
    jar: {},
  });
  const body = await response.json().catch(() => ({}));
  return { response, body, email, password, forwardedFor };
}

/** Submits and approves KYC for a disposable client so purchase APIs can run. */
async function approveSmokeKyc(userId, jar, adminJar) {
  const form = new FormData();
  form.set("firstName", "Smoke");
  form.set("lastName", "Control");
  form.set("email", `smoke-kyc-${userId}@fidelismarkets.demo`);
  form.set("phone", "+12025550123");
  form.set("dob", "1990-01-01");
  form.set("addressLine1", "1 Test Street");
  form.set("city", "New York");
  form.set("country", "USA");
  form.set("nationality", "USA");
  form.set("documentType", "passport");
  form.set("confirmAccuracy", "true");
  form.set(
    "documentFront",
    new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "passport.png", {
      type: "image/png",
    }),
  );

  const submitted = await request("/api/kyc", { method: "POST", body: form, jar });
  const queue = await request("/api/admin/kyc?limit=100", { jar: adminJar });
  const queueBody = await queue.json().catch(() => ({}));
  const application = (queueBody.applications ?? []).find((item) => item.userId === userId);
  if (!application) return { submitted, decision: null };

  const decision = await request(`/api/admin/kyc/${application.id}/decision`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision: "approved" }),
    jar: adminJar,
  });
  return { submitted, decision };
}

async function main() {
  console.log("");
  console.log(`  Fidelis Markets smoke test → ${BASE}`);
  console.log("  ------------------------------------------------------------");

  // Health & marketing
  const health = await request("/api/health");
  const healthBody = await health.json().catch(() => ({}));
  check("GET /api/health returns ok", health.status === 200 && healthBody.ok === true, `status ${health.status}`);

  const ready = await request("/api/health?probe=ready");
  const readyBody = await ready.json().catch(() => ({}));
  check(
    "GET /api/health?probe=ready checks dependencies",
    ready.status === 200 &&
      Array.isArray(readyBody.checks) &&
      ["database", "ledger", "migrations"].every((name) => readyBody.checks.some((c) => c.name === name)),
    `status ${ready.status} ${JSON.stringify(readyBody.checks ?? []).slice(0, 140)}`,
  );

  const home = await request("/");
  const homeHtml = await home.text();
  check(
    "GET / renders marketing site",
    home.status === 200 && homeHtml.includes("Fidelis Markets"),
    `status ${home.status}`,
  );

  const legal = await request("/legal/terms");
  const legalHtml = await legal.text();
  check(
    "GET /legal/terms is public",
    legal.status === 200 && legalHtml.includes("Terms of Service"),
    `status ${legal.status}`,
  );

  const landingPages = [
    ["/about", "Our approach"],
    ["/products", "Market coverage"],
    ["/plans", "Published plans"],
    ["/faq", "Frequently asked questions"],
    ["/contact", "Contact support"],
  ];
  const bannedCopy = [
    "Practice in demo",
    "No real funds",
    "Simulated trading",
    "Risk Disclosure",
    "does not constitute",
    "All systems operational",
  ];
  for (const [path, marker] of landingPages) {
    const res = await request(path);
    const html = await res.text();
    const found = bannedCopy.filter((phrase) => html.includes(phrase));
    check(
      `GET ${path} is a dedicated public page`,
      res.status === 200 && html.includes(marker),
      `status ${res.status}; marker ${marker}`,
    );
    check(
      `GET ${path} has no demo or disclaimer copy`,
      found.length === 0,
      `found: ${found.join(", ")}`,
    );
  }

  const loginPage = await request("/login");
  const loginHtml = await loginPage.text();
  check(
    "Login page links to password recovery",
    loginPage.status === 200 &&
      loginHtml.includes('href="/forgot-password"') &&
      loginHtml.includes("Forgot password?") &&
      !loginHtml.includes("Password reset ships in Phase 1"),
    `status ${loginPage.status}`,
  );

  const registerPage = await request("/register");
  const registerHtml = await registerPage.text();
  check(
    "Signup country is required with a USA placeholder",
    registerPage.status === 200 &&
      registerHtml.includes('placeholder="USA"') &&
      registerHtml.includes("Country") &&
      !registerHtml.includes("Country (optional)") &&
      !registerHtml.includes('placeholder="Nigeria"'),
    `status ${registerPage.status}`,
  );

  for (const [path, marker] of [
    ["/forgot-password", "Reset your password"],
    ["/reset-password", "Set a new password"],
  ]) {
    const res = await request(path);
    const html = await res.text();
    const found = bannedCopy.filter((phrase) => html.includes(phrase));
    check(
      `GET ${path} is a real account-recovery page`,
      res.status === 200 && html.includes(marker) && found.length === 0,
      `status ${res.status}; marker ${marker}; found ${found.join(", ")}`,
    );
  }

  // Translation proxy (public): falls back to English when offline, never 500s.
  const translateRes = await request("/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target: "es", texts: ["Home", "Notifications"] }),
  });
  const translateBody = await translateRes.json().catch(() => ({}));
  check(
    "POST /api/translate returns translations",
    translateRes.status === 200 &&
      translateBody.ok === true &&
      typeof translateBody.translations?.Home === "string",
    `status ${translateRes.status}`,
  );

  const translate6393 = await request("/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target: "spa", texts: ["Home"] }),
  });
  check(
    "POST /api/translate accepts ISO 639-3 codes",
    translate6393.status === 200 && (await translate6393.json().catch(() => ({}))).ok === true,
    `status ${translate6393.status}`,
  );

  const translateOffline = await request("/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target: "nn", texts: ["Home", "Amount"] }),
  });
  const translateOfflineBody = await translateOffline.json().catch(() => ({}));
  check(
    "POST /api/translate uses the offline catalogue for nn",
    translateOffline.status === 200 &&
      translateOfflineBody.ok === true &&
      translateOfflineBody.translations?.Home === "Heim" &&
      translateOfflineBody.translations?.Amount === "Beløp",
    `status ${translateOffline.status}`,
  );

  const translateInvalid = await request("/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target: "not-a-locale", texts: ["Home"] }),
  });
  check(
    "POST /api/translate rejects invalid locales",
    translateInvalid.status === 400,
    `status ${translateInvalid.status}`,
  );

  // Guards
  const guardedDash = await request("/dashboard");
  check(
    "GET /dashboard redirects anonymous visitors to /login",
    [307, 308, 302, 303].includes(guardedDash.status) &&
      (guardedDash.headers.get("location") ?? "").includes("/login"),
    `status ${guardedDash.status} location ${guardedDash.headers.get("location")}`,
  );

  const guardedAdmin = await request("/admin");
  check(
    "GET /admin redirects anonymous visitors to /admin/login",
    [307, 308, 302, 303].includes(guardedAdmin.status) &&
      (guardedAdmin.headers.get("location") ?? "").includes("/admin/login"),
    `status ${guardedAdmin.status} location ${guardedAdmin.headers.get("location")}`,
  );

  const adminLoginPage = await request("/admin/login");
  const adminLoginHtml = await adminLoginPage.text();
  check(
    "GET /admin/login renders staff sign-in",
    adminLoginPage.status === 200 && adminLoginHtml.includes("Back office sign in"),
    `status ${adminLoginPage.status}`,
  );

  const staleAdmin = await request("/admin/login", { jar: { fm_admin: "stale-token" } });
  check(
    "Stale staff cookie does not loop on /admin/login",
    staleAdmin.status === 200,
    `status ${staleAdmin.status}`,
  );

  const staleUser = await request("/login", { jar: { fm_user: "stale-token" } });
  check(
    "Stale client cookie does not loop on /login",
    staleUser.status === 200,
    `status ${staleUser.status}`,
  );

  // Client auth
  const login = await request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: USER_EMAIL, password: USER_PASSWORD }),
    jar: {},
  });
  const loginBody = await login.json().catch(() => ({}));
  const userJar = jarFrom(login);
  check(
    "POST /api/auth/login accepts seeded client",
    login.status === 200 && loginBody.ok === true && Boolean(userJar.fm_user),
    `status ${login.status} ${JSON.stringify(loginBody).slice(0, 120)}`,
  );

  const me = await request("/api/auth/me", { jar: userJar });
  const meBody = await me.json().catch(() => ({}));
  check(
    "GET /api/auth/me returns the client session",
    me.status === 200 && meBody.ok === true && meBody.user?.email === USER_EMAIL,
    `status ${me.status}`,
  );

  const tradingAccount = await request("/api/demo/account", { jar: userJar });
  const tradingAccountBody = await tradingAccount.json().catch(() => ({}));
  check(
    "GET /api/demo/account reports the main ledger cash balance",
    tradingAccount.status === 200 &&
      tradingAccountBody.ok === true &&
      tradingAccountBody.account?.balanceCents === meBody.balanceCents,
    `account ${tradingAccountBody.account?.balanceCents}; ledger ${meBody.balanceCents}`,
  );

  const dashboard = await request("/dashboard", { jar: userJar });
  const dashboardHtml = await dashboard.text();
  check(
    "GET /dashboard renders the client shell",
    dashboard.status === 200 && /Welcome back/i.test(dashboardHtml),
    `status ${dashboard.status}`,
  );
  check(
    "Header stays pinned and renders the landing-page ticker",
    dashboardHtml.includes("sticky top-0 z-30") && dashboardHtml.includes("marquee-track"),
    "header must be sticky and use the marquee ticker",
  );

  // Client read APIs used by the polished UI.
  for (const path of [
    "/api/me",
    "/api/dashboard/summary",
    "/api/transactions",
    "/api/notifications",
    "/api/kyc/status",
    "/api/subscriptions",
    "/api/orders",
    "/api/trades",
    "/api/credit/applications",
    "/api/markets/BTC%2FUSD",
    "/api/wallet/supported",
  ]) {
    const res = await request(path, { jar: userJar });
    const body = await res.json().catch(() => ({}));
    check(`GET ${path} returns ok`, res.status === 200 && body.ok === true, `status ${res.status}`);
  }

  const walletSeedRejected = await request("/api/wallet/connect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ walletId: "metamask", seed: "never accept this" }),
    jar: userJar,
  });
  check("Wallet connect rejects seed phrases", walletSeedRejected.status === 400, `status ${walletSeedRejected.status}`);

  const walletConnect = await request("/api/wallet/connect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ walletId: "metamask" }),
    jar: userJar,
  });
  const walletBody = await walletConnect.json().catch(() => ({}));
  check(
    "Wallet connect supports a provider",
    walletConnect.status === 200 && walletBody.ok === true && Boolean(walletBody.address),
    `status ${walletConnect.status}`,
  );

  // Phase 1 client pages
  for (const [path, marker] of [
    ["/verify", "Identity verification"],
    ["/wallet/deposit", "Deposit funds"],
    ["/wallet/withdraw", "Withdraw funds"],
    ["/wallet/transfer", "Internal transfer"],
    ["/transactions", "Transaction history"],
    ["/account/statement", "Account statement"],
    ["/profile", "Profile settings"],
  ]) {
    const res = await request(path, { jar: userJar });
    const html = await res.text();
    check(`GET ${path} renders (Phase 1)`, res.status === 200 && html.includes(marker), `status ${res.status}`);
  }

  for (const path of [
    "/investments",
    "/investments/portfolio",
    "/investments/performance",
    "/trade/markets",
    "/trade/demo",
    "/trade/history",
    "/trade/signals",
    "/trade/bots",
    "/trade/copy",
    "/wallet/connect",
    "/credit/apply",
    "/credit/history",
    "/referrals",
    "/support",
  ]) {
    const res = await request(path, { jar: userJar });
    check(`GET ${path} renders`, res.status === 200, `status ${res.status}`);
  }

  // Dedicated workspaces replacing the generic section placeholders.
  for (const [path, marker] of [
    ["/notifications", "Notification inbox"],
    ["/trade/demo/dashboard", "Open positions"],
    ["/trade/demo?symbol=BTC", "Asset preselected from your link"],
    ["/trade/markets", "Live trading"],
  ]) {
    const res = await request(path, { jar: userJar });
    const html = await res.text();
    check(`GET ${path} renders (${marker})`, res.status === 200 && html.includes(marker), `status ${res.status}`);
  }

  const tradingPages = ["/trade/demo", "/trade/demo/dashboard"];
  const resetMarkers = ["Reset balance", "Reset trading balance", "Reset account balance"];
  const tradingPageHtml = await Promise.all(
    tradingPages.map(async (path) => ({ path, html: await (await request(path, { jar: userJar })).text() })),
  );
  check(
    "Trading pages do not expose reset-balance controls",
    tradingPageHtml.every(({ html }) => resetMarkers.every((marker) => !html.includes(marker))),
    `found: ${tradingPageHtml
      .flatMap(({ path, html }) => resetMarkers.filter((marker) => html.includes(marker)).map((marker) => `${path}: ${marker}`))
      .join(", ")}`,
  );

  // Phase 1 basic API flow: create deposit request
  const depCreate = await request("/api/deposits", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method: "usdt_trc20", amount: 25, note: "smoke" }),
    jar: userJar,
  });
  const depBody = await depCreate.json().catch(() => ({}));
  check(
    "POST /api/deposits creates a request",
    depCreate.status === 201 && depBody.ok === true && depBody.deposit?.status === "pending",
    `status ${depCreate.status}`,
  );

  const depList = await request("/api/deposits", { jar: userJar });
  const depListBody = await depList.json().catch(() => ({}));
  check(
    "GET /api/deposits lists client deposits",
    depList.status === 200 && depListBody.ok === true && Array.isArray(depListBody.deposits),
    `status ${depList.status}`,
  );

  const paymentPage = await request(`/wallet/deposit/${depBody.deposit?.id ?? "missing"}/pay`, {
    jar: userJar,
  });
  const paymentHtml = await paymentPage.text();
  check(
    "Deposit proceed opens the payment and proof page",
    paymentPage.status === 200 &&
      paymentHtml.includes("Complete your deposit") &&
      paymentHtml.includes("Upload payment proof"),
    `status ${paymentPage.status}`,
  );

  // Guard: client cannot review deposits
  const noReview = await request(`/api/admin/deposits/${depBody.deposit?.id ?? "00000000-0000-0000-0000-000000000000"}/decision`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision: "approved" }),
    jar: userJar,
  });
  check("Client cannot call admin deposit review", [401, 403].includes(noReview.status), `status ${noReview.status}`);

  // Staff auth
  const adminLogin = await request("/api/admin/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 200) + 10}`,
    },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    jar: {},
  });
  const adminBody = await adminLogin.json().catch(() => ({}));
  const adminJar = jarFrom(adminLogin);
  check(
    "POST /api/admin/auth/login accepts seeded staff",
    adminLogin.status === 200 && adminBody.ok === true && Boolean(adminJar.fm_admin),
    `status ${adminLogin.status} ${JSON.stringify(adminBody).slice(0, 120)}`,
  );

  const adminHome = await request("/admin", { jar: adminJar });
  const adminHomeHtml = await adminHome.text();
  check(
    "GET /admin renders the back office",
    adminHome.status === 200 && adminHomeHtml.includes("Operations overview"),
    `status ${adminHome.status}`,
  );

  const impersonation = await request("/api/admin/impersonation", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      userId: loginBody.user.id,
      reason: "Smoke view-as verification",
    }),
    jar: adminJar,
  });
  const impersonationBody = await impersonation.json().catch(() => ({}));
  const viewAsJar = { ...adminJar, ...jarFrom(impersonation) };
  const viewAsDashboard = await request("/dashboard", { jar: viewAsJar });
  const viewAsHtml = await viewAsDashboard.text();
  const viewAsMe = await request("/api/me", { jar: viewAsJar });
  const viewAsMeBody = await viewAsMe.json().catch(() => ({}));
  check(
    "Admin view-as session opens the client app without a login loop",
    impersonation.status === 200 &&
      impersonationBody.ok === true &&
      viewAsDashboard.status === 200 &&
      viewAsHtml.includes("View-as session active") &&
      viewAsMeBody.viewAs?.staffId,
    `impersonation ${impersonation.status}; dashboard ${viewAsDashboard.status}`,
  );
  const viewAsEnd = await request("/api/admin/impersonation", {
    method: "DELETE",
    jar: viewAsJar,
  });
  check(
    "Admin view-as session can be ended explicitly",
    viewAsEnd.status === 200 && (await viewAsEnd.json().catch(() => ({}))).ok === true,
    `status ${viewAsEnd.status}`,
  );

  for (const path of [
    "/api/admin/dashboard",
    "/api/admin/users",
    "/api/admin/kyc",
    "/api/admin/deposits",
    "/api/admin/deposits/wallets",
    "/api/admin/withdrawals",
    "/api/admin/ledger",
    "/api/admin/plans",
    "/api/admin/trading/instruments",
    "/api/admin/trading/products?kind=signal",
    "/api/admin/trading/products?kind=bot",
    "/api/admin/trading/leaders",
    "/api/admin/trading/overview",
    "/api/admin/loans",
    "/api/admin/referrals/config",
    "/api/admin/tickets",
    "/api/admin/cms/sections",
    "/api/admin/settings",
    "/api/admin/settings/flags",
    "/api/admin/reports/overview",
    "/api/admin/audit",
    "/api/admin/approvals",
    "/api/admin/sessions",
  ]) {
    const res = await request(path, { jar: adminJar });
    const body = await res.json().catch(() => ({}));
    check(`GET ${path} returns ok`, res.status === 200 && body.ok === true, `status ${res.status}`);
  }

  const planCatalogue = await request("/api/admin/plans", { jar: adminJar });
  const planCatalogueBody = await planCatalogue.json().catch(() => ({}));
  const patchTarget =
    (planCatalogueBody.plans ?? []).find((plan) => plan.active) ?? planCatalogueBody.plans?.[0];
  if (patchTarget) {
    const originalDescription = patchTarget.description ?? "";
    const patchedDescription = "Smoke plan description check";
    const planPatch = await request(`/api/admin/plans/${patchTarget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: patchedDescription }),
      jar: adminJar,
    });
    const planPatchBody = await planPatch.json().catch(() => ({}));
    const patched = planPatchBody.plan ?? {};
    check(
      "PATCH /api/admin/plans/[id] preserves omitted plan fields",
      planPatch.status === 200 &&
        patched.description === patchedDescription &&
        patched.name === patchTarget.name &&
        patched.durationDays === patchTarget.durationDays &&
        patched.roiPct === patchTarget.roiPct &&
        patched.minAmountCents === patchTarget.minAmountCents,
      `status ${planPatch.status} ${JSON.stringify(planPatchBody).slice(0, 160)}`,
    );
    const planRestore = await request(`/api/admin/plans/${patchTarget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: originalDescription }),
      jar: adminJar,
    });
    check(
      "Plan description is restored after the smoke patch",
      planRestore.status === 200 &&
        (await planRestore.json().catch(() => ({}))).plan?.description === originalDescription,
      `status ${planRestore.status}`,
    );
  } else {
    check("Admin plans list supplies a plan for PATCH verification", false, "no plans available");
  }

  const smokeProductId = "smoke-catalogue-signal";
  const productCreate = await request("/api/admin/trading/products", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: smokeProductId,
      kind: "signal",
      name: "Smoke Signal",
      category: "mixed",
      description: "Smoke catalogue check",
      successRatePct: 10,
      dailyProfitPct: "0",
      durationDays: 1,
      minInvestment: 0,
      maxInvestment: 0,
      priceMonthly: 1,
      tier: "Starter",
      features: ["Smoke feature"],
      pairs: "Multi-asset",
      active: false,
    }),
    jar: adminJar,
  });
  const productEdit = await request("/api/admin/trading/products", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: smokeProductId,
      kind: "signal",
      name: "Smoke Signal Edited",
      category: "mixed",
      description: "Smoke catalogue check",
      successRatePct: 11,
      dailyProfitPct: "0",
      durationDays: 1,
      minInvestment: 0,
      maxInvestment: 0,
      priceMonthly: 2,
      tier: "Starter",
      features: ["Smoke feature"],
      pairs: "Multi-asset",
      active: false,
    }),
    jar: adminJar,
  });
  const productsAfterEdit = await request("/api/admin/trading/products?kind=signal&limit=200", {
    jar: adminJar,
  });
  const productsAfterEditBody = await productsAfterEdit.json().catch(() => ({}));
  const editedProduct = (productsAfterEditBody.products ?? []).find(
    (product) => product.id === smokeProductId,
  );
  check(
    "Admin can create and edit signal packages",
    productCreate.status === 200 &&
      productEdit.status === 200 &&
      editedProduct?.name === "Smoke Signal Edited" &&
      editedProduct?.successRatePct === 11 &&
      editedProduct?.priceMonthlyCents === 200 &&
      editedProduct?.active === false,
    `create ${productCreate.status}; edit ${productEdit.status}; ${JSON.stringify(editedProduct ?? {}).slice(0, 140)}`,
  );
  const clientProductEdit = await request("/api/admin/trading/products", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: "smoke-client-product",
      kind: "signal",
      name: "Client Cannot Edit",
      category: "mixed",
      priceMonthly: 1,
    }),
    jar: userJar,
  });
  check(
    "Client cannot edit the product catalogue",
    [401, 403].includes(clientProductEdit.status),
    `status ${clientProductEdit.status}`,
  );

  const smokeLeaderId = "smoke-catalogue-leader";
  const leaderCreate = await request("/api/admin/trading/leaders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: smokeLeaderId,
      name: "Smoke Leader",
      bio: "Smoke copy trading check",
      strategy: "Smoke strategy",
      riskLevel: "low",
      minAllocation: 1,
      performancePct: "1",
      winRatePct: 1,
      followers: 0,
      status: "pending",
    }),
    jar: adminJar,
  });
  const leaderEdit = await request("/api/admin/trading/leaders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: smokeLeaderId,
      name: "Smoke Leader Edited",
      bio: "Smoke copy trading check",
      strategy: "Smoke strategy",
      riskLevel: "high",
      minAllocation: 2,
      performancePct: "2",
      winRatePct: 2,
      followers: 3,
      status: "suspended",
    }),
    jar: adminJar,
  });
  const leadersAfterEdit = await request("/api/admin/trading/leaders?limit=200", { jar: adminJar });
  const leadersAfterEditBody = await leadersAfterEdit.json().catch(() => ({}));
  const editedLeader = (leadersAfterEditBody.leaders ?? []).find(
    (leader) => leader.id === smokeLeaderId,
  );
  check(
    "Admin can create and edit copy trading leaders",
    leaderCreate.status === 200 &&
      leaderEdit.status === 200 &&
      editedLeader?.name === "Smoke Leader Edited" &&
      editedLeader?.status === "suspended" &&
      editedLeader?.minAllocationCents === 200 &&
      editedLeader?.winRatePct === 2,
    `create ${leaderCreate.status}; edit ${leaderEdit.status}; ${JSON.stringify(editedLeader ?? {}).slice(0, 140)}`,
  );
  const clientLeaderEdit = await request("/api/admin/trading/leaders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: "smoke-client-leader",
      name: "Client Cannot Edit",
      riskLevel: "low",
      minAllocation: 1,
    }),
    jar: userJar,
  });
  check(
    "Client cannot edit the copy trading catalogue",
    [401, 403].includes(clientLeaderEdit.status),
    `status ${clientLeaderEdit.status}`,
  );

  const supportSubject = "Smoke support thread";
  const supportMessage = "Please confirm receipt of this request.";
  const supportInternalBody = "Smoke internal note";
  const supportPublicBody = "Smoke public reply";
  const supportCreate = await request("/api/support/tickets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Smoke User",
      email: USER_EMAIL,
      subject: supportSubject,
      message: supportMessage,
    }),
    jar: userJar,
  });
  const supportCreateBody = await supportCreate.json().catch(() => ({}));
  const supportId = supportCreateBody.id;
  check(
    "Client can create a support ticket for the smoke thread",
    supportCreate.status === 201 && Boolean(supportId),
    `status ${supportCreate.status} ${JSON.stringify(supportCreateBody).slice(0, 120)}`,
  );

  if (supportId) {
    const countSupportReplies = async () => {
      const res = await request("/api/notifications?limit=100", { jar: userJar });
      const body = await res.json().catch(() => ({}));
      return (body.notifications ?? []).filter((item) => item.title === "Support reply").length;
    };

    const adminTicketView = await request(`/api/admin/tickets/${supportId}`, { jar: adminJar });
    const adminTicketBody = await adminTicketView.json().catch(() => ({}));
    check(
      "Admin can open the support ticket thread",
      adminTicketView.status === 200 &&
        adminTicketBody.ok === true &&
        adminTicketBody.messages?.length === 1,
      `status ${adminTicketView.status}`,
    );

    const supportRead = await request(`/api/admin/tickets/${supportId}/read`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      jar: adminJar,
    });
    const supportReadBody = await supportRead.json().catch(() => ({}));
    check(
      "Admin can mark a support ticket as read",
      supportRead.status === 200 && Boolean(supportReadBody.readAt),
      `status ${supportRead.status}`,
    );

    const repliesBeforeInternal = await countSupportReplies();
    const internalReply = await request(`/api/admin/tickets/${supportId}/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: supportInternalBody, internal: true }),
      jar: adminJar,
    });
    const internalReplyBody = await internalReply.json().catch(() => ({}));
    check(
      "Internal support replies do not notify the client",
      internalReply.status === 200 &&
        internalReplyBody.ok === true &&
        internalReplyBody.notified === false &&
        (await countSupportReplies()) === repliesBeforeInternal,
      `status ${internalReply.status}; notified ${internalReplyBody.notified}`,
    );

    const publicReply = await request(`/api/admin/tickets/${supportId}/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: supportPublicBody, internal: false }),
      jar: adminJar,
    });
    const publicReplyBody = await publicReply.json().catch(() => ({}));
    const repliesAfterPublic = await countSupportReplies();
    check(
      "Public support replies notify the client",
      publicReply.status === 200 &&
        publicReplyBody.ok === true &&
        publicReplyBody.notified === true &&
        repliesAfterPublic === repliesBeforeInternal + 1,
      `status ${publicReply.status}; notified ${publicReplyBody.notified}; replies ${repliesBeforeInternal} -> ${repliesAfterPublic}`,
    );

    const clientThread = await request(`/api/support/tickets/${supportId}`, { jar: userJar });
    const clientThreadBody = await clientThread.json().catch(() => ({}));
    const clientMessages = clientThreadBody.messages ?? [];
    check(
      "Client thread hides internal notes and shows public replies",
      clientThread.status === 200 &&
        clientMessages.some((item) => item.body === supportPublicBody) &&
        clientMessages.every((item) => !item.body?.includes(supportInternalBody)),
      `status ${clientThread.status}; messages ${clientMessages.length}`,
    );

    const replyDetail = await request(`/api/admin/tickets/${supportId}`, { jar: adminJar });
    const replyDetailBody = await replyDetail.json().catch(() => ({}));
    const publicMessage = (replyDetailBody.messages ?? []).find(
      (item) => item.body === supportPublicBody,
    );
    if (publicMessage) {
      const messageDelete = await request(
        `/api/admin/tickets/${supportId}/messages/${publicMessage.id}`,
        { method: "DELETE", jar: adminJar },
      );
      check(
        "Admin can delete a support message",
        messageDelete.status === 200 && (await messageDelete.json().catch(() => ({}))).ok === true,
        `status ${messageDelete.status}`,
      );
    } else {
      check("Public support reply is available for deletion", false, "reply not found");
    }

    const ticketDelete = await request(`/api/admin/tickets/${supportId}`, {
      method: "DELETE",
      jar: adminJar,
    });
    check(
      "Admin can delete a support ticket",
      ticketDelete.status === 200 && (await ticketDelete.json().catch(() => ({}))).ok === true,
      `status ${ticketDelete.status}`,
    );
  }

  const statusSet = await request("/api/admin/settings/status", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "maintenance" }),
    jar: adminJar,
  });
  const statusSetBody = await statusSet.json().catch(() => ({}));
  check(
    "Admin can set platform status to maintenance",
    statusSet.status === 200 && statusSetBody.ok === true && statusSetBody.status === "maintenance",
    `status ${statusSet.status} ${JSON.stringify(statusSetBody)}`,
  );

  const pausedDashboard = await request("/dashboard", { jar: userJar });
  const pausedDashboardHtml = await pausedDashboard.text();
  const pausedReadView = await request("/transactions", { jar: userJar });
  check(
    "Non-operational status shows a neutral notice and keeps read views available",
    pausedDashboard.status === 200 &&
      pausedDashboardHtml.includes("Trading and withdrawals are paused") &&
      pausedReadView.status === 200,
    `dashboard ${pausedDashboard.status}; transactions ${pausedReadView.status}`,
  );

  const pausedTrade = await request("/api/demo/trades", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symbol: "BTC", direction: "buy", amount: 10, durationSeconds: 60 }),
    jar: userJar,
  });
  const pausedDeposit = await request("/api/deposits", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method: "usdt_trc20", amount: 25 }),
    jar: userJar,
  });
  const pausedWithdrawal = await request("/api/withdrawals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method: "crypto", amount: 50, destination: "smoke-destination" }),
    jar: userJar,
  });
  const pausedBodies = await Promise.all([
    pausedTrade.json().catch(() => ({})),
    pausedDeposit.json().catch(() => ({})),
    pausedWithdrawal.json().catch(() => ({})),
  ]);
  check(
    "Non-operational status pauses trades, deposits and withdrawals",
    [pausedTrade, pausedDeposit, pausedWithdrawal].every(
      (res) => res.status === 503,
    ) && pausedBodies.every((body) => body.code === "platform_unavailable"),
    `statuses ${[pausedTrade.status, pausedDeposit.status, pausedWithdrawal.status].join(",")}`,
  );

  const statusRestore = await request("/api/admin/settings/status", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "operational" }),
    jar: adminJar,
  });
  const statusRestoreBody = await statusRestore.json().catch(() => ({}));
  check(
    "Platform status is restored to operational after the smoke check",
    statusRestore.status === 200 &&
      statusRestoreBody.ok === true &&
      statusRestoreBody.status === "operational",
    `status ${statusRestore.status} ${JSON.stringify(statusRestoreBody)}`,
  );

  const auditApi = await request("/api/admin/audit", { jar: adminJar });
  const auditBody = await auditApi.json().catch(() => ({}));
  const auditEventsChecked = auditBody.events ?? [];
  check(
    "Audit API uses neutral action and target labels",
    auditApi.status === 200 &&
      auditEventsChecked.every(
        (event) =>
          !/demo/i.test(event.action ?? "") && !/demo/i.test(event.targetType ?? ""),
      ),
    `status ${auditApi.status}; events ${auditEventsChecked.length}`,
  );

  const auditCsv = await request("/api/admin/audit?format=csv", { jar: adminJar });
  const auditCsvText = await auditCsv.text();
  const csvDemoCopy = [
    "Demo Trade",
    "Demo Account",
    "Simulated",
    "Practice in demo",
    "No real funds",
  ].filter((phrase) => auditCsvText.toLowerCase().includes(phrase.toLowerCase()));
  check(
    "Audit CSV export contains no demo or simulated labels",
    auditCsv.status === 200 && csvDemoCopy.length === 0,
    `status ${auditCsv.status}; found: ${csvDemoCopy.join(", ")}`,
  );

  const exported = await request("/api/admin/ledger/export", { jar: adminJar });
  const csv = await exported.text();
  check(
    "GET /api/admin/ledger/export returns CSV",
    exported.status === 200 &&
      (exported.headers.get("content-type") ?? "").includes("text/csv") &&
      csv.includes("amount_cents") &&
      csv.includes("direction"),
    `status ${exported.status} content-type ${exported.headers.get("content-type")}`,
  );

  const clientLedger = await request("/api/admin/ledger", { jar: userJar });
  check("Client session cannot read the admin ledger", [401, 403].includes(clientLedger.status), `status ${clientLedger.status}`);

  const adminUsers = await request("/admin/users", { jar: adminJar });
  const adminUsersHtml = await adminUsers.text();
  check(
    "GET /admin/users renders user management",
    adminUsers.status === 200 && adminUsersHtml.includes("User management"),
    `status ${adminUsers.status}`,
  );

  const firstUserId = adminUsersHtml.match(/\/admin\/users\/([0-9a-f-]{36})/)?.[1];
  const adminUserDetail = firstUserId
    ? await request(`/admin/users/${firstUserId}`, { jar: adminJar })
    : null;
  check(
    "GET /admin/users/[id] renders a client record",
    adminUserDetail?.status === 200,
    `status ${adminUserDetail?.status ?? "no user link"}`,
  );
  const adminUserDetailHtml = adminUserDetail ? await adminUserDetail.text() : "";
  const requestedActionLabels = [
    "Login Activity",
    "Ban / Disable Account",
    "Credit/Debit",
    "Turn on Upgrade Signal status",
    "Turn on Upgrade Plan status",
    "Trade for this client",
    "Set Number of trade for Withdrawal",
    "Add Plan History",
    "Signal Strength",
    "Set Withdrawal Code for client",
    "Reset Password",
    "Clear Account",
    "Edit",
    "Add Referral",
    "Notify User dashboard",
    "Send Email",
    "Login as …",
    "Delete …",
  ];
  check(
    "Admin user menu exposes the requested per-user actions",
    requestedActionLabels.every((label) => adminUserDetailHtml.includes(label)),
    `missing: ${requestedActionLabels.filter((label) => !adminUserDetailHtml.includes(label)).join(", ")}`,
  );

  if (firstUserId) {
    const loginActivity = await request(`/api/admin/users/${firstUserId}/sessions`, { jar: adminJar });
    const loginActivityBody = await loginActivity.json().catch(() => ({}));
    check(
      "Admin can inspect user login activity",
      loginActivity.status === 200 && loginActivityBody.ok === true && Array.isArray(loginActivityBody.sessions),
      `status ${loginActivity.status}`,
    );

    const dashboardNotice = await request(`/api/admin/users/${firstUserId}/notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: "in_app",
        title: "Smoke dashboard notice",
        body: "Admin action smoke check.",
      }),
      jar: adminJar,
    });
    const dashboardNoticeBody = await dashboardNotice.json().catch(() => ({}));
    check(
      "Admin can notify a user dashboard",
      dashboardNotice.status === 200 && dashboardNoticeBody.ok === true,
      `status ${dashboardNotice.status} ${JSON.stringify(dashboardNoticeBody).slice(0, 120)}`,
    );

    const emailNotice = await request(`/api/admin/users/${firstUserId}/notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: "email",
        title: "Smoke email",
        body: "Admin action smoke check.",
      }),
      jar: adminJar,
    });
    const emailNoticeBody = await emailNotice.json().catch(() => ({}));
    check(
      "Admin can queue an email",
      emailNotice.status === 200 && emailNoticeBody.ok === true && emailNoticeBody.channel === "email",
      `status ${emailNotice.status} ${JSON.stringify(emailNoticeBody).slice(0, 120)}`,
    );

    // The bell and inbox both mark a notification read before navigating.
    // Create a fresh item for the seeded client, then exercise the same API the
    // click handlers call and assert the unread counter follows the read state.
    const clickNotice = await request(`/api/admin/users/${loginBody.user.id}/notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: "in_app",
        title: "Smoke notification click",
        body: "Open this item to verify mark-read behavior.",
      }),
      jar: adminJar,
    });
    const notificationsBefore = await request("/api/notifications?limit=100", { jar: userJar });
    const beforeBody = await notificationsBefore.json().catch(() => ({}));
    const clickItem = (beforeBody.notifications ?? []).find(
      (item) => item.title === "Smoke notification click",
    );
    const markRead = clickItem
      ? await request("/api/notifications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: clickItem.id }),
          jar: userJar,
        })
      : null;
    const notificationsAfter = await request("/api/notifications?limit=100", { jar: userJar });
    const afterBody = await notificationsAfter.json().catch(() => ({}));
    const afterItem = (afterBody.notifications ?? []).find((item) => item.id === clickItem?.id);
    check(
      "Notification click marks the item read and decrements unread",
      clickNotice.status === 200 &&
        Boolean(clickItem) &&
        markRead?.status === 200 &&
        afterItem?.read === true &&
        afterBody.unread === Math.max(0, (beforeBody.unread ?? 0) - 1),
      `notice ${clickNotice.status}; before ${beforeBody.unread}; after ${afterBody.unread}; itemRead ${afterItem?.read}`,
    );
  }

  // Per-user account controls and destructive actions use disposable accounts so
  // seeded data is never suspended, cleared or anonymized.
  const targetAccount = await registerSmokeUser("target");
  check(
    "POST /api/auth/register creates a throwaway control subject",
    targetAccount.response.status === 201 &&
      targetAccount.body.ok === true &&
      Boolean(targetAccount.body.user?.id),
    `status ${targetAccount.response.status} ${JSON.stringify(targetAccount.body).slice(0, 140)}`,
  );
  const referrerAccount = await registerSmokeUser("referrer");
  check(
    "POST /api/auth/register creates a throwaway referrer",
    referrerAccount.response.status === 201 &&
      referrerAccount.body.ok === true &&
      Boolean(referrerAccount.body.user?.id),
    `status ${referrerAccount.response.status} ${JSON.stringify(referrerAccount.body).slice(0, 140)}`,
  );

  const resetAccount = await registerSmokeUser("reset");
  check(
    "POST /api/auth/register creates a throwaway recovery subject",
    resetAccount.response.status === 201 &&
      resetAccount.body.ok === true &&
      Boolean(resetAccount.body.user?.id),
    `status ${resetAccount.response.status} ${JSON.stringify(resetAccount.body).slice(0, 140)}`,
  );

  if (resetAccount.body.user?.id) {
    const resetUserId = resetAccount.body.user.id;
    check(
      "Recovery subject is active without an email-verification step",
      resetAccount.body.user?.status === "active" && !resetAccount.body.verificationToken,
      JSON.stringify(resetAccount.body).slice(0, 140),
    );

    const forgot = await request("/api/auth/forgot-password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": resetAccount.forwardedFor,
      },
      body: JSON.stringify({ email: resetAccount.email }),
      jar: {},
    });
    const forgotBody = await forgot.json().catch(() => ({}));
    const resetToken = typeof forgotBody.resetToken === "string" ? forgotBody.resetToken : "";
    check(
      "Forgot password returns a one-time recovery code in local mode",
      forgot.status === 200 && resetToken.length >= 20,
      `status ${forgot.status} ${JSON.stringify(forgotBody).slice(0, 120)}`,
    );

    let setPassword;
    let oldLogin;
    let newLogin;
    if (resetToken) {
      const newPassword = "NewPassword123!";
      setPassword = await request("/api/auth/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": resetAccount.forwardedFor,
        },
        body: JSON.stringify({ token: resetToken, password: newPassword }),
        jar: {},
      });
      oldLogin = await request("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": resetAccount.forwardedFor,
        },
        body: JSON.stringify({ email: resetAccount.email, password: resetAccount.password }),
        jar: {},
      });
      newLogin = await request("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": resetAccount.forwardedFor,
        },
        body: JSON.stringify({ email: resetAccount.email, password: newPassword }),
        jar: {},
      });
    }
    check(
      "Reset password accepts a valid one-time code",
      setPassword?.status === 200 && (await setPassword.json().catch(() => ({}))).ok === true,
      `status ${setPassword?.status ?? "not attempted"}`,
    );
    check(
      "Old password no longer signs in after reset",
      oldLogin?.status === 401,
      `status ${oldLogin?.status ?? "not attempted"}`,
    );
    check(
      "New password signs in after reset",
      newLogin?.status === 200 && Boolean(jarFrom(newLogin).fm_user),
      `status ${newLogin?.status ?? "not attempted"}`,
    );

    const removeResetAccount = await request(`/api/admin/users/${resetUserId}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation: "DELETE" }),
      jar: adminJar,
    });
    check(
      "Admin removes the throwaway recovery subject",
      removeResetAccount.status === 200 &&
        (await removeResetAccount.json().catch(() => ({}))).ok === true,
      `status ${removeResetAccount.status}`,
    );
  }

  const controlUserId = targetAccount.body.user?.id;
  const referrerUserId = referrerAccount.body.user?.id;

  if (controlUserId && referrerUserId) {
    check(
      "Registration returns an active account without an email-verification token",
      targetAccount.body.user?.status === "active" && !targetAccount.body.verificationToken,
      JSON.stringify(targetAccount.body).slice(0, 140),
    );

    const targetLogin = await request("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": targetAccount.forwardedFor,
      },
      body: JSON.stringify({ email: targetAccount.email, password: targetAccount.password }),
      jar: {},
    });
    const targetJar = jarFrom(targetLogin);
    check(
      "Throwaway client can sign in immediately after registration",
      targetLogin.status === 200 && Boolean(targetJar.fm_user),
      `status ${targetLogin.status}`,
    );

    const kycApproval = await approveSmokeKyc(controlUserId, targetJar, adminJar);
    check(
      "Throwaway client can be verified for purchase checks",
      [200, 201].includes(kycApproval.submitted.status) && kycApproval.decision?.status === 200,
      `submit ${kycApproval.submitted.status}; decision ${kycApproval.decision?.status ?? "missing"}`,
    );

    const controlsInitial = await request(`/api/admin/users/${controlUserId}/controls`, { jar: adminJar });
    const controlsInitialBody = await controlsInitial.json().catch(() => ({}));
    check(
      "GET /api/admin/users/[id]/controls returns safe defaults",
      controlsInitial.status === 200 &&
        controlsInitialBody.ok === true &&
        controlsInitialBody.controls?.upgradeSignal === false &&
        controlsInitialBody.controls?.upgradePlan === false &&
        controlsInitialBody.controls?.signalStrength === 0 &&
        controlsInitialBody.controls?.withdrawalCodeRequired === false &&
        !("withdrawalCodeHash" in (controlsInitialBody.controls ?? {})),
      `status ${controlsInitial.status}`,
    );

    const controlsPut = await request(`/api/admin/users/${controlUserId}/controls`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        upgradeSignal: true,
        upgradePlan: true,
        signalStrength: 42,
        tradesRequiredForWithdrawal: 1,
        withdrawalCode: "135790",
      }),
      jar: adminJar,
    });
    const controlsPutBody = await controlsPut.json().catch(() => ({}));
    const savedControls = controlsPutBody.controls ?? {};
    check(
      "PUT /api/admin/users/[id]/controls saves account controls without returning the code",
      controlsPut.status === 200 &&
        controlsPutBody.ok === true &&
        savedControls.upgradeSignal === true &&
        savedControls.upgradePlan === true &&
        savedControls.signalStrength === 42 &&
        savedControls.tradesRequiredForWithdrawal === 1 &&
        savedControls.withdrawalCodeRequired === true &&
        !("withdrawalCodeHash" in savedControls) &&
        !JSON.stringify(savedControls).includes("135790"),
      `status ${controlsPut.status} ${JSON.stringify(controlsPutBody).slice(0, 140)}`,
    );

    const controlsReload = await request(`/api/admin/users/${controlUserId}/controls`, { jar: adminJar });
    const controlsReloadBody = await controlsReload.json().catch(() => ({}));
    check(
      "Account controls persist for the client",
      controlsReload.status === 200 && controlsReloadBody.controls?.signalStrength === 42,
      `status ${controlsReload.status}`,
    );

    const clientControlsBlocked = await request(`/api/admin/users/${controlUserId}/controls`, { jar: targetJar });
    check(
      "Client cannot read or change admin controls",
      [401, 403].includes(clientControlsBlocked.status),
      `status ${clientControlsBlocked.status}`,
    );

    const controlledDashboard = await request("/dashboard", { jar: targetJar });
    const controlledHtml = await controlledDashboard.text();
    // React SSR separates dynamic text nodes with comment markers, so remove
    // them before asserting human-readable strings such as "25% Moderate".
    const normalizedControlledHtml = controlledHtml.replaceAll("<!-- -->", "");
    const removedNotices = [
      "Demo control: upgrade signal required",
      "Demo control: upgrade plan required",
      "Admin-set demo signal strength: 42%",
    ];
    check(
      "Client dashboard renders without removed control notices",
      controlledDashboard.status === 200 && removedNotices.every((notice) => !controlledHtml.includes(notice)),
      `status ${controlledDashboard.status}; found: ${removedNotices.filter((notice) => controlledHtml.includes(notice)).join(", ")}`,
    );

    const strengthTokens = [
      "Signal strength",
      "42%",
      "Moderate",
      "0% Weak",
      "25% Moderate",
      "50% Good",
      "75% Strong",
      "Signal quality is developing as activity increases.",
    ];
    const missingStrengthTokens = strengthTokens.filter((token) => !normalizedControlledHtml.includes(token));
    check(
      "Signal strength card shows the Moderate band with ticks and message",
      controlledDashboard.status === 200 && missingStrengthTokens.length === 0,
      `status ${controlledDashboard.status}; missing: ${missingStrengthTokens.join(", ")}`,
    );

    check(
      "Upgrade Signal shows the reusable Signal Request card",
      controlledHtml.includes("Signal Request") &&
        controlledHtml.includes("Premium Trading Signals") &&
        controlledHtml.includes("You must purchase the") &&
        controlledHtml.includes("signal package to be able to carry out trading operations.") &&
        controlledHtml.includes("Buy the Signal Package") &&
        controlledHtml.includes('data-upgrade-purchase="signal"'),
      `status ${controlledDashboard.status}`,
    );

    check(
      "Upgrade Plan shows the reusable Plan Upgrade card",
      controlledHtml.includes("Plan Upgrade") &&
        controlledHtml.includes("Crypto Premium") &&
        controlledHtml.includes("plan package to be able to request withdrawals.") &&
        controlledHtml.includes("Buy the Plan Package") &&
        controlledHtml.includes('data-upgrade-purchase="plan"'),
      `status ${controlledDashboard.status}`,
    );

    const signalBuyAnchor = (controlledHtml.match(/<a\b[^>]*>/g) ?? []).find((tag) =>
      tag.includes('data-upgrade-purchase="signal"'),
    );
    const planBuyAnchor = (controlledHtml.match(/<a\b[^>]*>/g) ?? []).find((tag) =>
      tag.includes('data-upgrade-purchase="plan"'),
    );
    check(
      "Signal purchase button links to /trade/signals instead of opening a modal",
      Boolean(signalBuyAnchor) &&
        signalBuyAnchor.includes('href="/trade/signals"') &&
        !controlledHtml.includes('data-upgrade-modal="signal"'),
      `anchor: ${signalBuyAnchor ?? "missing"}`,
    );

    check(
      "Plan purchase button links to /investments instead of opening a modal",
      Boolean(planBuyAnchor) &&
        planBuyAnchor.includes('href="/investments"') &&
        !controlledHtml.includes('data-upgrade-modal="plan"'),
      `anchor: ${planBuyAnchor ?? "missing"}`,
    );

    const signalQueryRes = await request("/dashboard?purchase=signal", { jar: targetJar });
    const signalQueryHtml = await signalQueryRes.text();
    check(
      "Legacy purchase query params do not auto-open a purchase modal",
      signalQueryRes.status === 200 &&
        !signalQueryHtml.includes('data-upgrade-modal="signal"') &&
        !signalQueryHtml.includes('data-upgrade-modal="plan"') &&
        signalQueryHtml.includes("Buy the Signal Package"),
      `status ${signalQueryRes.status}`,
    );

    const signalDestinationRes = await request("/trade/signals", { jar: targetJar });
    const planDestinationRes = await request("/investments", { jar: targetJar });
    check(
      "Signals and plans destinations load for the client",
      signalDestinationRes.status === 200 && planDestinationRes.status === 200,
      `signals ${signalDestinationRes.status}, plans ${planDestinationRes.status}`,
    );

    // Forced trades now settle against the main ledger, so the throwaway
    // account needs funding before the outcome can be entered.
    const smokeCredit = await request("/api/admin/ledger/adjustments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: controlUserId,
        direction: "credit",
        amount: 500,
        reason: "Smoke funding for forced trade",
      }),
      jar: adminJar,
    });
    const smokeCreditBody = await smokeCredit.json().catch(() => ({}));
    check(
      "Admin can fund the throwaway trading account",
      smokeCredit.status === 200 &&
        smokeCreditBody.ok === true &&
        smokeCreditBody.pending !== true,
      `status ${smokeCredit.status} ${JSON.stringify(smokeCreditBody).slice(0, 140)}`,
    );

    const forcedTrade = await request(`/api/admin/users/${controlUserId}/demo-trade`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        symbol: "BTC",
        direction: "buy",
        amount: 100,
        leverage: 1,
        durationSeconds: 300,
        outcome: "win",
      }),
      jar: adminJar,
    });
    const forcedTradeBody = await forcedTrade.json().catch(() => ({}));
    check(
      "Admin can enter a forced trade outcome",
      forcedTrade.status === 201 &&
        forcedTradeBody.ok === true &&
        forcedTradeBody.trade?.status === "won" &&
        forcedTradeBody.trade?.profitCents > 0,
      `status ${forcedTrade.status} ${JSON.stringify(forcedTradeBody).slice(0, 140)}`,
    );

    const adminPlans = await request("/api/admin/plans", { jar: adminJar });
    const adminPlansBody = await adminPlans.json().catch(() => ({}));
    let planId = adminPlansBody.plans?.[0]?.id;

    // A local database may not have the seed catalogue loaded. Create a small
    // plan so the plan-history check can still exercise the route.
    if (!planId) {
      const createdPlan = await request("/api/admin/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "smoke-history-plan",
          category: "other",
          name: "Smoke Plan",
          minAmount: 1,
          maxAmount: 10_000,
          durationDays: 7,
          roiPct: "1.0",
          payoutCadence: "end",
          bonus: 0,
          description: "Plan created by the smoke test.",
          active: true,
        }),
        jar: adminJar,
      });
      const createdPlanBody = await createdPlan.json().catch(() => ({}));
      planId = createdPlanBody.id;
      check(
        "Admin can create a plan when the catalogue is empty",
        [200, 201].includes(createdPlan.status) && Boolean(planId),
        `status ${createdPlan.status} ${JSON.stringify(createdPlanBody).slice(0, 140)}`,
      );
    }

    const plansForHistory = await request("/api/admin/plans", { jar: adminJar });
    const plansForHistoryBody = await plansForHistory.json().catch(() => ({}));
    planId = plansForHistoryBody.plans?.[0]?.id ?? planId;
    check(
      "Admin plans list supplies a plan for history entry",
      plansForHistory.status === 200 && Boolean(planId),
      `status ${plansForHistory.status} plans ${plansForHistoryBody.plans?.length ?? 0}`,
    );

    const purchaseCredit = await request("/api/admin/ledger/adjustments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: controlUserId,
        direction: "credit",
        amount: 3000,
        reason: "Smoke funding for signal and plan upgrades",
      }),
      jar: adminJar,
    });
    check(
      "Admin funds the upgrade purchase checks",
      purchaseCredit.status === 200,
      `status ${purchaseCredit.status}`,
    );

    const signalProductsRes = await request("/api/bots/products?kind=signal");
    const signalProductsBody = await signalProductsRes.json().catch(() => ({}));
    const availableSignals = (signalProductsBody.products ?? []).filter(
      (product) => product.kind === "signal",
    );
    const chosenSignalProduct =
      availableSignals
        .filter((product) => product.id !== "s1111111-1111-4111-8111-111111111104")
        .sort((a, b) => Number(a.priceMonthlyCents) - Number(b.priceMonthlyCents))[0] ??
      availableSignals[0];
    const signalPurchase = chosenSignalProduct
      ? await request("/api/bots/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId: chosenSignalProduct.id, amount: 0 }),
          jar: targetJar,
        })
      : null;
    check(
      "Client purchases a chosen signal package from the signals page",
      signalProductsRes.status === 200 &&
        chosenSignalProduct?.kind === "signal" &&
        signalPurchase?.status === 201,
      `products ${signalProductsRes.status}; purchase ${signalPurchase?.status ?? "missing"}; ${JSON.stringify(chosenSignalProduct ?? {}).slice(0, 140)}`,
    );

    const afterSignalControlsRes = await request(`/api/admin/users/${controlUserId}/controls`, {
      jar: adminJar,
    });
    const afterSignalControlsBody = await afterSignalControlsRes.json().catch(() => ({}));
    check(
      "Signal purchase clears the signal request without changing signal strength",
      afterSignalControlsRes.status === 200 &&
        afterSignalControlsBody.controls?.signalStrength === 42 &&
        afterSignalControlsBody.controls?.upgradeSignal === false,
      JSON.stringify(afterSignalControlsBody.controls ?? {}),
    );

    const afterSignalDashboardRes = await request("/dashboard", { jar: targetJar });
    const afterSignalDashboardHtml = (await afterSignalDashboardRes.text()).replaceAll("<!-- -->", "");
    check(
      "Signal Request card disappears after purchase while existing signal strength remains unchanged",
      afterSignalDashboardRes.status === 200 &&
        !afterSignalDashboardHtml.includes("Signal Request") &&
        !afterSignalDashboardHtml.includes("Buy the Signal Package") &&
        afterSignalDashboardHtml.includes("Signal strength") &&
        afterSignalDashboardHtml.includes("42%") &&
        afterSignalDashboardHtml.includes("Moderate"),
      `status ${afterSignalDashboardRes.status}`,
    );

    const upgradePlanChoice =
      (plansForHistoryBody.plans ?? []).find((plan) => plan.name === "Crypto Premium") ??
      (plansForHistoryBody.plans ?? [])[0];
    const planPurchase = upgradePlanChoice
      ? await request("/api/plans/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            planId: upgradePlanChoice.id,
            amount: Math.max(50, Number(upgradePlanChoice.minAmountCents) / 100),
          }),
          jar: targetJar,
        })
      : null;
    const planPurchaseBody = await planPurchase?.json().catch(() => ({}));
    check(
      "Client completes a plan purchase",
      planPurchase?.status === 201 && planPurchaseBody?.ok === true,
      `status ${planPurchase?.status ?? "missing"} ${JSON.stringify(planPurchaseBody ?? {}).slice(0, 140)}`,
    );

    const afterPlanControlsRes = await request(`/api/admin/users/${controlUserId}/controls`, {
      jar: adminJar,
    });
    const afterPlanControlsBody = await afterPlanControlsRes.json().catch(() => ({}));
    check(
      "Plan purchase clears the upgrade plan gate",
      afterPlanControlsRes.status === 200 && afterPlanControlsBody.controls?.upgradePlan === false,
      JSON.stringify(afterPlanControlsBody.controls ?? {}),
    );

    const afterPlanDashboardRes = await request("/dashboard", { jar: targetJar });
    const afterPlanDashboardHtml = await afterPlanDashboardRes.text();
    check(
      "Plan Upgrade card disappears after purchase",
      afterPlanDashboardRes.status === 200 &&
        !afterPlanDashboardHtml.includes("Plan Upgrade") &&
        !afterPlanDashboardHtml.includes("Buy the Plan Package"),
      `status ${afterPlanDashboardRes.status}`,
    );

    if (planId) {
      const planHistory = await request(`/api/admin/users/${controlUserId}/plan-history`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId,
          amount: 250,
          status: "matured",
          note: "Smoke plan history",
        }),
        jar: adminJar,
      });
      const planHistoryBody = await planHistory.json().catch(() => ({}));
      check(
        "Admin can add plan history",
        planHistory.status === 201 && planHistoryBody.ok === true,
        `status ${planHistory.status} ${JSON.stringify(planHistoryBody).slice(0, 140)}`,
      );
    }

    const referral = await request(`/api/admin/users/${controlUserId}/referral`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        referrer: referrerUserId,
        bonus: 25,
        note: "Smoke referral bonus",
      }),
      jar: adminJar,
    });
    const referralBody = await referral.json().catch(() => ({}));
    check(
      "Admin can link a referral and credit a bonus",
      referral.status === 201 &&
        referralBody.ok === true &&
        referralBody.referral?.referrerId === referrerUserId,
      `status ${referral.status} ${JSON.stringify(referralBody).slice(0, 140)}`,
    );

    const clearAccount = await request(`/api/admin/users/${controlUserId}/clear-account`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation: "CLEAR" }),
      jar: adminJar,
    });
    const clearAccountBody = await clearAccount.json().catch(() => ({}));
    check(
      "Admin can clear a throwaway trading account",
      clearAccount.status === 200 &&
        clearAccountBody.ok === true &&
        clearAccountBody.clearedTrades >= 1,
      `status ${clearAccount.status} ${JSON.stringify(clearAccountBody).slice(0, 140)}`,
    );

    const deleteAccount = await request(`/api/admin/users/${controlUserId}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation: "DELETE" }),
      jar: adminJar,
    });
    const deleteAccountBody = await deleteAccount.json().catch(() => ({}));
    check(
      "Admin can soft-delete a throwaway account",
      deleteAccount.status === 200 &&
        deleteAccountBody.ok === true &&
        deleteAccountBody.user?.anonymized === true &&
        deleteAccountBody.user?.status === "closed",
      `status ${deleteAccount.status} ${JSON.stringify(deleteAccountBody).slice(0, 140)}`,
    );

    const closedImpersonation = await request("/api/admin/impersonation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: controlUserId,
        reason: "Smoke closed-account rejection",
      }),
      jar: adminJar,
    });
    check(
      "Admin cannot view as a closed account",
      closedImpersonation.status === 403,
      `status ${closedImpersonation.status}`,
    );

    const deletedLogin = await request("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": targetAccount.forwardedFor,
      },
      body: JSON.stringify({ email: targetAccount.email, password: targetAccount.password }),
      jar: {},
    });
    check(
      "Soft-deleted throwaway can no longer sign in",
      [401, 403].includes(deletedLogin.status),
      `status ${deletedLogin.status}`,
    );

    const deleteReferrer = await request(`/api/admin/users/${referrerUserId}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation: "DELETE" }),
      jar: adminJar,
    });
    check(
      "Throwaway referrer is anonymized after the check",
      deleteReferrer.status === 200,
      `status ${deleteReferrer.status}`,
    );
  } else {
    check("Throwaway control accounts were created", false, "missing user id");
  }

  const adminAudit = await request("/admin/audit", { jar: adminJar });
  check("GET /admin/audit renders audit log", adminAudit.status === 200, `status ${adminAudit.status}`);

  const adminSecurity = await request("/admin/security", { jar: adminJar });
  check("GET /admin/security renders security page", adminSecurity.status === 200, `status ${adminSecurity.status}`);

  const adminSettings = await request("/admin/settings", { jar: adminJar });
  const adminSettingsHtml = await adminSettings.text();
  check(
    "GET /admin/settings renders deposit wallet configuration",
    adminSettings.status === 200 && adminSettingsHtml.includes("Deposit wallets"),
    `status ${adminSettings.status}`,
  );

  // Admin-configured wallets must reach the client payment page.
  const walletsBeforeRes = await request("/api/admin/deposits/wallets", { jar: adminJar });
  const walletsBeforeBody = await walletsBeforeRes.json().catch(() => ({}));
  const originalWallets = Array.isArray(walletsBeforeBody.wallets) ? walletsBeforeBody.wallets : [];
  check(
    "GET /api/admin/deposits/wallets returns all rails",
    walletsBeforeRes.status === 200 && originalWallets.length === 4,
    `status ${walletsBeforeRes.status}`,
  );
  const smokeWallets = originalWallets.map((wallet) =>
    wallet.method === "usdt_trc20"
      ? {
          ...wallet,
          coin: "USDT",
          network: "TRON (TRC20)",
          address: "TSmokeWallet1234567890abcdef",
          active: true,
        }
      : wallet,
  );
  const walletPut = await request("/api/admin/deposits/wallets", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(smokeWallets),
    jar: adminJar,
  });
  const walletPutBody = await walletPut.json().catch(() => ({}));
  check(
    "PUT /api/admin/deposits/wallets saves a method-specific address",
    walletPut.status === 200 && walletPutBody.ok === true,
    `status ${walletPut.status} ${JSON.stringify(walletPutBody).slice(0, 120)}`,
  );

  const walletPaymentPage = await request(`/wallet/deposit/${depBody.deposit?.id ?? "missing"}/pay`, {
    jar: userJar,
  });
  const walletPaymentHtml = await walletPaymentPage.text();
  check(
    "Payment page shows the configured address and QR code",
    walletPaymentPage.status === 200 &&
      walletPaymentHtml.includes("TSmokeWallet1234567890abcdef") &&
      walletPaymentHtml.includes("data:image"),
    `status ${walletPaymentPage.status}`,
  );

  const proofForm = new FormData();
  proofForm.set(
    "proof",
    new Blob([Buffer.from("89504e470d0a1a0a", "hex")], { type: "image/png" }),
    "smoke-proof.png",
  );
  const proofUpload = await request(`/api/deposits/${depBody.deposit?.id ?? "missing"}/proof`, {
    method: "POST",
    body: proofForm,
    jar: userJar,
  });
  const proofBody = await proofUpload.json().catch(() => ({}));
  const proofKey = proofBody.deposit?.proofKey;
  check(
    "Payment page can upload proof of payment",
    proofUpload.status === 200 && proofBody.ok === true && Boolean(proofKey),
    `status ${proofUpload.status} ${JSON.stringify(proofBody).slice(0, 120)}`,
  );

  if (proofKey) {
    const localProof = await request(
      `/api/demo/documents?path=${encodeURIComponent(proofKey)}&expires=${Math.floor(Date.now() / 1000) + 300}`,
      { jar: userJar },
    );
    const proofBytes = Buffer.from(await localProof.arrayBuffer());
    check(
      "Local document route serves an uploaded proof to its owner",
      localProof.status === 200 && proofBytes.subarray(0, 4).toString("hex") === "89504e47",
      `status ${localProof.status}`,
    );

    const signedProof = await request(
      `/api/admin/documents/sign?path=${encodeURIComponent(proofKey)}&inline=1`,
      { jar: adminJar },
    );
    check(
      "Admin can open the uploaded proof",
      [302, 307, 308].includes(signedProof.status) &&
        (signedProof.headers.get("location") ?? "").includes("/api/demo/documents"),
      `status ${signedProof.status} location ${signedProof.headers.get("location") ?? "none"}`,
    );
  }

  const clientWalletPut = await request("/api/admin/deposits/wallets", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(smokeWallets),
    jar: userJar,
  });
  check(
    "Client cannot change deposit wallets",
    [401, 403].includes(clientWalletPut.status),
    `status ${clientWalletPut.status}`,
  );

  if (originalWallets.length === 4) {
    await request("/api/admin/deposits/wallets", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(originalWallets),
      jar: adminJar,
    });
  }

  for (const [path, marker] of [
    ["/admin/kyc", "KYC review queue"],
    ["/admin/deposits", "Deposit requests"],
    ["/admin/withdrawals", "Withdrawal requests"],
    ["/admin/signals", "Signal packages"],
    ["/admin/trading-bots", "Trading bots"],
    ["/admin/copy-trading", "Copy trading leaders"],
  ]) {
    const res = await request(path, { jar: adminJar });
    const html = await res.text();
    check(`GET ${path} renders (Phase 1)`, res.status === 200 && html.includes(marker), `status ${res.status}`);
  }

  const approvedKyc = await request("/admin/kyc?status=approved", { jar: adminJar });
  const approvedKycHtml = await approvedKyc.text();
  check(
    "Approved KYC queue keeps document image previews",
    approvedKyc.status === 200 &&
      approvedKycHtml.includes("/api/admin/documents/sign?path=") &&
      approvedKycHtml.includes("<img"),
    `status ${approvedKyc.status}`,
  );

  const adminNavRes = await request("/admin", { jar: adminJar });
  const adminNavHtml = await adminNavRes.text();
  check(
    "Admin navigation exposes signal, bot, and copy trading editors",
    adminNavRes.status === 200 &&
      adminNavHtml.includes("Signals") &&
      adminNavHtml.includes("Trading Bots") &&
      adminNavHtml.includes("Copy Trading"),
    `status ${adminNavRes.status}`,
  );

  for (const path of [
    "/admin/ledger",
    "/admin/plans",
    "/admin/trades",
    "/admin/instruments",
    "/admin/loans",
    "/admin/referrals",
    "/admin/support",
    "/admin/cms",
    "/admin/reports",
    "/admin/approvals",
    "/admin/staff",
  ]) {
    const res = await request(path, { jar: adminJar });
    check(`GET ${path} renders`, res.status === 200, `status ${res.status}`);
  }

  // 2FA setup returns a QR code (does not enable it)
  const setup = await request("/api/admin/auth/2fa/setup", { jar: adminJar });
  const setupBody = await setup.json().catch(() => ({}));
  check(
    "GET /api/admin/auth/2fa/setup returns a QR code",
    setup.status === 200 && typeof setupBody.qrDataUrl === "string" && setupBody.qrDataUrl.startsWith("data:image"),
    `status ${setup.status}`,
  );

  const unauthSetup = await request("/api/admin/auth/2fa/setup", { jar: {} });
  check("2FA setup rejects unauthenticated calls", unauthSetup.status === 401, `status ${unauthSetup.status}`);

  // Client cannot reach staff-only APIs
  const wrongAudience = await request("/api/admin/auth/2fa/setup", { jar: userJar });
  check(
    "Client session cannot use staff 2FA endpoints",
    wrongAudience.status === 401,
    `status ${wrongAudience.status}`,
  );

  // Logout
  const userLogout = await request("/api/auth/logout", { method: "POST", jar: userJar });
  check("POST /api/auth/logout succeeds", userLogout.status === 200, `status ${userLogout.status}`);

  const logoutImpersonation = await request("/api/admin/impersonation", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      userId: loginBody.user.id,
      reason: "Smoke logout clears view-as",
    }),
    jar: adminJar,
  });
  const logoutViewJar = { ...adminJar, ...jarFrom(logoutImpersonation) };
  const adminLogout = await request("/api/admin/auth/logout", {
    method: "POST",
    jar: logoutViewJar,
  });
  const logoutCookies = jarFrom(adminLogout);
  check(
    "POST /api/admin/auth/logout succeeds",
    adminLogout.status === 200 && logoutImpersonation.status === 200,
    `status ${adminLogout.status}; impersonation ${logoutImpersonation.status}`,
  );
  check(
    "Admin logout clears the view-as session",
    logoutImpersonation.status === 200 && logoutCookies.fm_view_as === "",
    `view-as cookie ${JSON.stringify(logoutCookies.fm_view_as ?? null)}`,
  );
  const postLogoutDashboard = await request("/dashboard", {
    jar: { ...logoutViewJar, ...logoutCookies },
  });
  check(
    "Client session does not survive admin logout",
    [302, 303, 307, 308].includes(postLogoutDashboard.status) &&
      (postLogoutDashboard.headers.get("location") ?? "").includes("/login"),
    `status ${postLogoutDashboard.status} location ${postLogoutDashboard.headers.get("location")}`,
  );

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  console.log("  ------------------------------------------------------------");
  console.log(`  ${passed}/${results.length} checks passed${failed ? ` — ${failed} failed` : ""}`);
  console.log("");

  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error("");
  console.error("  Smoke test crashed:", error);
  console.error(`  Is the server running at ${BASE}?`);
  console.error("");
  process.exitCode = 1;
});
