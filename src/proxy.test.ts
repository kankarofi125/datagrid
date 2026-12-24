import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { ASKED_PATH_HEADER } from "@/lib/after-login";
import { proxy } from "./proxy";

const PLAN = "/services?service=data&planId=cmabc123";
const open = (host: string, path: string, headers = {}) =>
  proxy(new NextRequest(`https://${host}${path}`, { headers: { host, ...headers } }));
/** What the page behind the proxy is told. */
const told = (res: Response) => res.headers.get(`x-middleware-request-${ASKED_PATH_HEADER}`);

describe("the page a guest asked for", () => {
  it("is told to the app's layout, and only by us", () => {
    for (const host of ["app.datagrid-ng.com", "localhost:3000"]) {
      assert.equal(told(open(host, PLAN)), PLAN);
      assert.equal(told(open(host, "/dashboard", { [ASKED_PATH_HEADER]: "/wallet" })), "/dashboard");
      assert.equal(told(open("localhost:3000", "/rates", { [ASKED_PATH_HEADER]: "/wallet" })), null);
    }
  });

  it("is kept from the moment the login or sign-up page is opened", () => {
    for (const host of ["auth.datagrid-ng.com", "localhost:3000"]) {
      for (const page of ["/login", "/signup"]) {
        const cookie = open(host, `${page}?next=${encodeURIComponent(PLAN)}`).headers.get("set-cookie") ?? "";
        assert.ok(cookie.startsWith(`dg_next=${encodeURIComponent(PLAN)}; path=/; max-age=1800`), `${host}${page} ${cookie}`);
      }
      for (const nothing of ["/login", "/login?next=//evil.com", "/login?next=https://evil.com/dashboard", `/rates?next=${encodeURIComponent(PLAN)}`]) {
        assert.equal(open(host, nothing).headers.get("set-cookie"), null, `${host}${nothing}`);
      }
    }
  });
});
