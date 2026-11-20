#!/usr/bin/env node
/**
 * Full HTTP smoke test for the client portal and staff back office.
 * Requires a running server (npm run dev / npm start) and a seeded database.
 *
 *   node scripts/smoke.mjs
 *   SMOKE_BASE_URL=http://localhost:3001 node scripts/smoke.mjs
 */

import path from "node:path";

try {
  process.loadEnvFile(path.join(process.cwd(), ".env"));
} catch {
  /* optional */
}

const BASE = (process.env.SMOKE_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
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
      country: "Demo",
      acceptTerms: true,
    }),
    jar: {},
  });
  const body = await response.json().catch(() => ({}));
  return { response, body, email, password, forwardedFor };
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

  for (const path of ["/about", "/products", "/plans", "/faq", "/contact"]) {
    const res = await request(path);
    check(`GET ${path} is public`, res.status === 200, `status ${res.status}`);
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

  const dashboard = await request("/dashboard", { jar: userJar });
  const dashboardHtml = await dashboard.text();
  check(
    "GET /dashboard renders the client shell",
    dashboard.status === 200 && /Welcome back/i.test(dashboardHtml),
    `status ${dashboard.status}`,
  );
  check(
    "Header ticker scrolls with the page",
    dashboardHtml.includes("relative z-30") && !dashboardHtml.includes("sticky top-0"),
    "header must not be sticky",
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
    "Wallet connect simulates a supported provider",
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
        title: "Smoke demo email",
        body: "Admin action smoke check.",
      }),
      jar: adminJar,
    });
    const emailNoticeBody = await emailNotice.json().catch(() => ({}));
    check(
      "Admin can queue a demo email",
      emailNotice.status === 200 && emailNoticeBody.ok === true && emailNoticeBody.channel === "email",
      `status ${emailNotice.status} ${JSON.stringify(emailNoticeBody).slice(0, 120)}`,
    );
  }

  // Per-user demo controls and destructive actions use disposable accounts so
  // seeded demo data is never suspended, cleared or anonymized.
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

  const controlUserId = targetAccount.body.user?.id;
  const referrerUserId = referrerAccount.body.user?.id;

  if (controlUserId && referrerUserId) {
    if (targetAccount.body.verificationToken) {
      const verify = await request("/api/auth/verify-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": targetAccount.forwardedFor,
        },
        body: JSON.stringify({ token: targetAccount.body.verificationToken }),
        jar: {},
      });
      const verifyBody = await verify.json().catch(() => ({}));
      check(
        "Throwaway client can verify its demo email",
        verify.status === 200 && verifyBody.ok === true,
        `status ${verify.status} ${JSON.stringify(verifyBody).slice(0, 120)}`,
      );
    } else {
      check("Demo registration exposes a verification token", false, "no token returned");
    }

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
      "Throwaway client can sign in after verification",
      targetLogin.status === 200 && Boolean(targetJar.fm_user),
      `status ${targetLogin.status}`,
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
      "PUT /api/admin/users/[id]/controls saves demo controls without returning the code",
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
      "Demo controls persist for the client",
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
    const controlNotices = [
      "Demo control: upgrade signal required",
      "Demo control: upgrade plan required",
      "Admin-set demo signal strength: 42%",
    ];
    check(
      "Client dashboard shows the admin demo-control notices",
      controlledDashboard.status === 200 && controlNotices.every((notice) => controlledHtml.includes(notice)),
      `status ${controlledDashboard.status}; missing: ${controlNotices.filter((notice) => !controlledHtml.includes(notice)).join(", ")}`,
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
      "Admin can enter a forced demo trade outcome",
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
    // demo-only plan so the plan-history check can still exercise the route.
    if (!planId) {
      const createdPlan = await request("/api/admin/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "smoke-history-plan",
          category: "other",
          name: "Smoke Demo Plan",
          minAmount: 1,
          maxAmount: 10_000,
          durationDays: 7,
          roiPct: "1.0",
          payoutCadence: "end",
          bonus: 0,
          description: "Demo-only plan created by the smoke test.",
          active: true,
        }),
        jar: adminJar,
      });
      const createdPlanBody = await createdPlan.json().catch(() => ({}));
      planId = createdPlanBody.id;
      check(
        "Admin can create a demo plan when the catalogue is empty",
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

    if (planId) {
      const planHistory = await request(`/api/admin/users/${controlUserId}/plan-history`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId,
          amount: 250,
          status: "matured",
          note: "Smoke demo plan history",
        }),
        jar: adminJar,
      });
      const planHistoryBody = await planHistory.json().catch(() => ({}));
      check(
        "Admin can add demo plan history without moving funds",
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
        note: "Smoke demo referral bonus",
      }),
      jar: adminJar,
    });
    const referralBody = await referral.json().catch(() => ({}));
    check(
      "Admin can link a referral and credit a demo bonus",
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
      "Admin can clear a throwaway demo account",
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
          address: "TDemoSmokeWallet123456",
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
      walletPaymentHtml.includes("TDemoSmokeWallet123456") &&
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
      "Demo document route serves an uploaded proof to its owner",
      localProof.status === 200 && proofBytes.subarray(0, 4).toString("hex") === "89504e47",
      `status ${localProof.status}`,
    );

    const signedProof = await request(
      `/api/admin/documents/sign?path=${encodeURIComponent(proofKey)}&inline=1`,
      { jar: adminJar },
    );
    check(
      "Admin can open the uploaded demo proof",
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
  ]) {
    const res = await request(path, { jar: adminJar });
    const html = await res.text();
    check(`GET ${path} renders (Phase 1)`, res.status === 200 && html.includes(marker), `status ${res.status}`);
  }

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

  const adminLogout = await request("/api/admin/auth/logout", { method: "POST", jar: adminJar });
  check("POST /api/admin/auth/logout succeeds", adminLogout.status === 200, `status ${adminLogout.status}`);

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
