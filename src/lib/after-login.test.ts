import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appPath, forgetCookie, loginPathTo, pathInCookies, rememberCookie } from "./after-login";

const PLAN = "/services?service=data&planId=cmabc123";

describe("where sign-in may lead", () => {
  it("any page of the app, with what was chosen there", () => {
    for (const path of [PLAN, "/dashboard", "/wallet?tab=send", "/history/DG-20261224-ABCDEFGH", "/help"]) {
      assert.equal(appPath(path), path);
    }
    assert.equal(appPath("/wallet#in=1.0,2.0,1234567890123"), "/wallet");
  });

  it("nowhere else", () => {
    for (const bad of [
      null, undefined, 7, "", "dashboard", "//evil.com", "//evil.com/dashboard", "/\\evil.com", "\\\\evil.com", "/\\/evil.com",
      "https://evil.com/dashboard", "http:/dashboard", "javascript:alert(1)", "/\t/evil.com", "/dash\nboard", " //evil.com",
      "/dashboard\\@evil.com", "/@evil.com", "/.evil.com", "/dashboardx", "/login", "/login?next=/wallet", "/signup", "/", "/admin", "/admin/users",
      "/api/auth/logout", "/services/../api/auth/logout", "/services/%2e%2e/admin", "/dashboard/..//evil.com", `/services?planId=${"x".repeat(400)}`,
    ]) {
      assert.equal(appPath(bad), null, String(bad));
    }
  });
});

describe("carried through sign-in", () => {
  it("in the address of the login page", () => {
    const url = new URL(loginPathTo(PLAN, { session: "expired" }), "https://auth.test");
    assert.equal(url.pathname, "/login");
    assert.deepEqual(Object.fromEntries(url.searchParams), { session: "expired", next: PLAN });
    assert.equal(loginPathTo("/dashboard"), "/login");
    assert.equal(loginPathTo("//evil.com"), "/login");
    assert.equal(loginPathTo(null, { setup: "pin" }), "/login?setup=pin");
  });

  it("then in a cookie of the sign-in address, checked again when it is read", () => {
    const [pair, ...rules] = rememberCookie(PLAN, true)!.split("; ");
    assert.deepEqual(rules, ["path=/", "max-age=1800", "samesite=lax", "secure"]);
    assert.equal(pathInCookies(`dg_theme=dark; ${pair}; g_state={}`), PLAN);
    assert.equal(rememberCookie("//evil.com", true), null);
    for (const cookies of ["", null, "dg_next=", "xdg_next=%2Fwallet", "dg_next=%2F%2Fevil.com", "dg_next=%", "dg_next=/admin"]) {
      assert.equal(pathInCookies(cookies), null, String(cookies));
    }
    assert.match(forgetCookie(), /^dg_next=; path=\/; max-age=0/);
  });
});
