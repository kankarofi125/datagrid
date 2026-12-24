import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { neverShows, noticeCookie, readNoticeCookie } from "./cookie-notice";

describe("reading that the notice was read", () => {
  it("finds it among other cookies", () => {
    assert.equal(readNoticeCookie("dg_cookies=1"), true);
    assert.equal(readNoticeCookie("dg_theme=dark; dg_cookies=1; g_state={}"), true);
  });
  it("is not fooled by other names or values", () => {
    for (const cookies of ["", "dg_theme=dark", "xip_cookies=1", "dg_cookies=0", "dg_cookies=10", "dg_cookies="]) {
      assert.equal(readNoticeCookie(cookies), false, cookies);
    }
  });
});

describe("the cookie that remembers it", () => {
  const BASE = "dg_cookies=1; path=/; max-age=31536000; samesite=lax";
  it("is shared by the DataGrid addresses", () => {
    for (const host of ["datagrid-ng.com", "www.datagrid-ng.com", "app.datagrid-ng.com", "auth.datagrid-ng.com"]) {
      assert.equal(noticeCookie(host, "https:"), `${BASE}; domain=.datagrid-ng.com; secure`, host);
    }
  });
  it("stays on the one host elsewhere", () => {
    assert.equal(noticeCookie("localhost", "http:"), BASE);
    assert.equal(noticeCookie("preview.vercel.app", "https:"), `${BASE}; secure`);
    assert.equal(noticeCookie("notdatagrid-ng.com", "https:"), `${BASE}; secure`);
  });
});

describe("pages that never show it", () => {
  it("admin addresses and admin paths", () => {
    assert.equal(neverShows("admin.datagrid-ng.com", "/"), true);
    assert.equal(neverShows("admin.localhost:3200", "/login"), true);
    for (const path of ["/admin", "/admin/orders", "/auth/admin", "/auth/admin/reset"]) {
      assert.equal(neverShows("localhost:3200", path), true, path);
    }
  });
  it("everything else does", () => {
    for (const path of ["/", "/rates", "/login", "/dashboard", "/administrator", "/auth/administer"]) {
      assert.equal(neverShows("www.datagrid-ng.com", path), false, path);
    }
  });
});
