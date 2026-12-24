/**
 * ClubKonnect (Nellobytes) bills adapter — airtime, electricity, cable.
 *
 * GET endpoints with UserID/APIKey query auth (https://www.nellobytesystems.com):
 * - /APIAirtimeV1.asp {MobileNetwork, Amount, MobileNumber, RequestID}
 * - /APIElectricityV1.asp {ElectricCompany, MeterType, MeterNo, Amount, PhoneNo?, RequestID}
 * - /APIVerifyElectricityV1.asp {ElectricCompany, meterno}
 * - /APICableTVV1.asp {CableTV, SmartCardNo, Package, RequestID}
 * - /APICableTVPackagesV2.asp {} — public list of cable packages with their prices
 * - /APIVerifyCableTVV1.asp {CableTV, smartcardno}
 * - /APIQueryV1.asp {OrderID}
 * - /APIWalletBalanceV1.asp {}
 * - Success: status ORDER_RECEIVED/ORDER_COMPLETED/successful or statuscode "200".
 *
 * No exam pins (delegated to VTpass).
 */
import { createHash } from "node:crypto";
/** ClubKonnect numeric MobileNetwork codes (docs: 01 MTN, 02 Glo, 03 9mobile, 04 Airtel). */
export const CLUBKONNECT_NETWORK_VALUES = {
    mtn: "01",
    glo: "02",
    "9mobile": "03",
    airtel: "04",
};
/** ClubKonnect documented ElectricCompany codes (01-11). */
export const CLUBKONNECT_DISCO_VALUES = {
    EKEDC: "01",
    IKEDC: "02",
    AEDC: "03",
    KEDCO: "04",
    PHED: "05",
    JEDC: "06",
    IBEDC: "07",
    KAEDCO: "08",
    EEDC: "09",
    BEDC: "10",
    YEDC: "11",
};
/** ClubKonnect lowercase CableTV codes. */
export const CLUBKONNECT_CABLE_VALUES = {
    DSTV: "dstv",
    GOTV: "gotv",
    STARTIMES: "startimes",
    SHOWMAX: "showmax",
};
function joinUrl(base, path) {
    return `${base.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}
function ckRequestId(idempotencyKey) {
    return createHash("sha256").update(String(idempotencyKey)).digest("hex").slice(0, 32);
}
function isInvalidCustomerName(name) {
    const n = name.trim();
    if (!n)
        return true;
    return /^(invalid|error|fail|not\s*found|null|none)/i.test(n);
}
const plain = (text) => String(text ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
/**
 * Every package in their list with the cable company it is under. The documented shape is
 * {TV_ID: {DStv: [{ID, PRODUCT: [{PACKAGE_ID, PACKAGE_AMOUNT}]}]}}, but nothing here depends
 * on more than a package having an id and standing somewhere below its company.
 */
function listCablePackages(list, companyCodes) {
    const companies = new Set(companyCodes.map(plain));
    const companyIn = (text) => (companies.has(plain(text)) ? plain(text) : undefined);
    const found = [];
    (function walk(node, company) {
        if (!node || typeof node !== "object")
            return;
        const field = (name) => Object.entries(node).find(([key]) => plain(key) === name)?.[1];
        const id = String(field("packageid") ?? "").trim();
        if (id) {
            const price = Number(String(field("packageamount") ?? "").replace(/[₦,\s]/g, ""));
            found.push({ company, id, price: price > 0 && Number.isFinite(price) ? price : null });
            return;
        }
        const here = companyIn(field("id")) ?? company;
        for (const [key, child] of Object.entries(node))
            walk(child, companyIn(key) ?? here);
    })(list, undefined);
    return found;
}
export function createClubKonnectAdapter(config, fetchFn) {
    const baseUrl = config.baseUrl;
    const timeoutMs = config.timeoutMs ?? 15000;
    const fetchImpl = fetchFn ?? fetch;
    const paths = {
        airtime: config.paths?.airtime ?? "/APIAirtimeV1.asp",
        electricity: config.paths?.electricity ?? "/APIElectricityV1.asp",
        cable: config.paths?.cable ?? "/APICableTVV1.asp",
        cablePackages: config.paths?.cablePackages ?? "/APICableTVPackagesV2.asp",
        verifyElectricity: config.paths?.verifyElectricity ?? "/APIVerifyElectricityV1.asp",
        verifyCable: config.paths?.verifyCable ?? "/APIVerifyCableTVV1.asp",
        requery: config.paths?.requery ?? "/APIQueryV1.asp",
        balance: config.paths?.balance ?? "/APIWalletBalanceV1.asp",
    };
    const discoValues = {
        ...CLUBKONNECT_DISCO_VALUES,
        ...config.discoValues,
    };
    const cableValues = {
        ...CLUBKONNECT_CABLE_VALUES,
        ...config.cableValues,
    };
    const networkValues = {
        ...CLUBKONNECT_NETWORK_VALUES,
        ...config.networkValues,
    };
    function isAmbiguousError(err) {
        return (err instanceof Error &&
            (err.name === "AbortError" ||
                err.name === "TimeoutError" ||
                /abort|timeout|econnreset|socket|fetch failed|und_err/i.test(err.message)));
    }
    function ckRawGet(path, params, overrideTimeoutMs) {
        return getJson(path, { UserID: config.userId ?? "", APIKey: config.apiKey ?? "", ...params }, overrideTimeoutMs);
    }
    async function getJson(path, params, overrideTimeoutMs) {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), overrideTimeoutMs ?? timeoutMs);
        try {
            const q = new URLSearchParams(params);
            const res = await fetchImpl(`${joinUrl(baseUrl, path)}?${q.toString()}`, {
                signal: ctrl.signal,
            });
            const data = (await res.json().catch(() => ({})));
            return { http: res.status, data };
        }
        finally {
            clearTimeout(t);
        }
    }
    async function ckGet(path, params) {
        try {
            const { http, data } = await ckRawGet(path, params);
            if (http >= 500 || http === 429) {
                return {
                    ok: false,
                    status: "pending",
                    message: `ClubKonnect HTTP ${http}`,
                    raw: data,
                    ambiguous: true,
                };
            }
            const status = String(data.status ?? "");
            const statusUpper = status.toUpperCase();
            const statusCode = String(data.statuscode ?? "");
            const ok = statusUpper === "ORDER_RECEIVED" ||
                statusUpper === "ORDER_COMPLETED" ||
                statusUpper === "SUCCESSFUL" ||
                statusCode === "200" ||
                statusCode === "100";
            if (ok) {
                const ref = data.orderid ?? data.orderno ?? data.transactionid;
                const token = data.metertoken ?? data.token ?? data.pin;
                const name = data.customer_name;
                return {
                    ok: true,
                    status: statusUpper === "ORDER_ONHOLD" ? "pending" : "success",
                    providerRef: ref != null ? String(ref) : undefined,
                    token: token != null && String(token).trim() ? String(token) : undefined,
                    customerName: typeof name === "string" ? name : undefined,
                    message: status || undefined,
                    raw: data,
                };
            }
            return {
                ok: false,
                status: "failed",
                message: status || String(data.message ?? "ClubKonnect failed"),
                raw: data,
            };
        }
        catch (err) {
            const amb = isAmbiguousError(err);
            return {
                ok: false,
                status: amb ? "pending" : "failed",
                message: err instanceof Error ? err.message : "ClubKonnect network error",
                ambiguous: amb ? true : undefined,
            };
        }
    }
    /**
     * Their own id and price for a cable package. Throws when the list cannot be read or
     * leaves any doubt: nothing has been sent at that point.
     */
    async function findCablePackage(cableCode, packageCode) {
        const { http, data } = await getJson(paths.cablePackages, {});
        if (http >= 400)
            throw new Error(`ClubKonnect package list: HTTP ${http}`);
        const company = plain(cableCode);
        const bare = (id) => (plain(id).startsWith(company) ? plain(id).slice(company.length) : plain(id));
        const wanted = bare(packageCode);
        const matches = listCablePackages(data, Object.values(cableValues)).filter((p) => p.company === company && wanted && bare(p.id) === wanted);
        if (matches.length === 0)
            throw new Error(`ClubKonnect has no package like ${cableCode}:${packageCode}`);
        const { id, price } = matches[0];
        if (!price || matches.some((p) => p.price !== price))
            throw new Error(`ClubKonnect shows no clear price for ${id}`);
        return { id, price };
    }
    const notSupported = (what) => ({
        ok: false,
        status: "failed",
        message: `ClubKonnect does not serve ${what}`,
    });
    return {
        id: "clubkonnect",
        domains: ["airtime", "electricity", "cable"],
        async buyAirtime(a) {
            const netCode = networkValues[a.network];
            if (!netCode) {
                return {
                    ok: false,
                    status: "failed",
                    message: `ClubKonnect has no airtime network code for ${a.network}`,
                };
            }
            const r = await ckGet(paths.airtime, {
                MobileNetwork: netCode,
                Amount: String(a.amount),
                MobileNumber: a.phone,
                RequestID: ckRequestId(a.idempotencyKey),
            });
            return r.ok ? { ...r, priceNgn: a.amount } : r;
        },
        async validateMeter(v) {
            const discoCode = discoValues[v.disco.toUpperCase()];
            if (!discoCode) {
                return {
                    ok: false,
                    status: "failed",
                    message: `ClubKonnect has no service for disco ${v.disco}`,
                };
            }
            try {
                const { http, data } = await ckRawGet(paths.verifyElectricity, {
                    ElectricCompany: discoCode,
                    meterno: v.meter,
                });
                const name = String(data.customer_name ?? data.Customer_Name ?? "").trim();
                if (http < 400 && !isInvalidCustomerName(name)) {
                    return {
                        ok: true,
                        status: "success",
                        customerName: name,
                        message: "Verified",
                        raw: data,
                    };
                }
                return {
                    ok: false,
                    status: "failed",
                    message: name ||
                        String(data.status ?? data.message ?? `ClubKonnect HTTP ${http}`),
                    raw: data,
                };
            }
            catch (err) {
                return {
                    ok: false,
                    status: "failed",
                    message: err instanceof Error ? err.message : "ClubKonnect verify error",
                };
            }
        },
        async buyElectricity(a) {
            const discoCode = discoValues[a.disco.toUpperCase()];
            if (!discoCode) {
                return {
                    ok: false,
                    status: "failed",
                    message: `ClubKonnect has no service for disco ${a.disco}`,
                };
            }
            const r = await ckGet(paths.electricity, {
                ElectricCompany: discoCode,
                MeterType: a.meterType === "postpaid" ? "02" : "01",
                MeterNo: a.meter,
                Amount: String(a.amount),
                ...(a.phone ? { PhoneNo: a.phone } : {}),
                RequestID: ckRequestId(a.idempotencyKey),
            });
            return r.ok ? { ...r, priceNgn: a.amount } : r;
        },
        async validateIUC(v) {
            const cableCode = cableValues[v.biller.toUpperCase()];
            if (!cableCode) {
                return {
                    ok: false,
                    status: "failed",
                    message: `ClubKonnect has no service for biller ${v.biller}`,
                };
            }
            try {
                const { http, data } = await ckRawGet(paths.verifyCable, {
                    CableTV: cableCode,
                    smartcardno: v.smartCard,
                });
                const name = String(data.customer_name ?? data.Customer_Name ?? "").trim();
                if (http < 400 && !isInvalidCustomerName(name)) {
                    return {
                        ok: true,
                        status: "success",
                        customerName: name,
                        message: "Verified",
                        raw: data,
                    };
                }
                return {
                    ok: false,
                    status: "failed",
                    message: name ||
                        String(data.status ?? data.message ?? `ClubKonnect HTTP ${http}`),
                    raw: data,
                };
            }
            catch (err) {
                return {
                    ok: false,
                    status: "failed",
                    message: err instanceof Error ? err.message : "ClubKonnect verify error",
                };
            }
        },
        async buyCable(a) {
            const cableCode = cableValues[a.biller.toUpperCase()];
            if (!cableCode) {
                return {
                    ok: false,
                    status: "failed",
                    message: `ClubKonnect has no service for biller ${a.biller}`,
                };
            }
            // Their price is only known from their list, and an order cannot be taken back.
            let found;
            try {
                found = await findCablePackage(cableCode, a.packageCode);
            }
            catch (err) {
                return {
                    ok: false,
                    status: "failed",
                    message: err instanceof Error ? err.message : "ClubKonnect package list could not be read",
                };
            }
            if (found.price > a.amount) {
                return {
                    ok: false,
                    status: "failed",
                    message: `ClubKonnect price ₦${found.price} exceeds charged ₦${a.amount}`,
                };
            }
            const r = await ckGet(paths.cable, {
                CableTV: cableCode,
                SmartCardNo: a.smartCard,
                Package: found.id,
                ...(a.phone ? { PhoneNo: a.phone } : {}),
                RequestID: ckRequestId(a.idempotencyKey),
            });
            return { ...r, priceNgn: found.price };
        },
        async buyExamPin() {
            return notSupported("exam pins");
        },
        async getStatus(providerRef) {
            try {
                const { http, data } = await ckRawGet(paths.requery, {
                    OrderID: providerRef,
                });
                const rawStatus = String(data.status ?? "").toUpperCase();
                const code = String(data.statuscode ?? "");
                const remark = String(data.orderremark ?? data.status ?? "");
                if (rawStatus === "ORDER_COMPLETED" ||
                    rawStatus === "ORDER_DELIVERED" ||
                    rawStatus === "SUCCESSFUL" ||
                    code === "200") {
                    return { status: "success", message: remark || "completed", raw: data };
                }
                if (rawStatus === "ORDER_RECEIVED" ||
                    rawStatus === "ORDER_ONHOLD" ||
                    rawStatus === "ORDER_PROCESSING" ||
                    rawStatus === "PENDING" ||
                    code === "100") {
                    return { status: "pending", message: remark || "pending", raw: data };
                }
                if (rawStatus === "ORDER_CANCELLED" ||
                    rawStatus === "ORDER_FAILED" ||
                    rawStatus === "ORDER_REFUNDED" ||
                    rawStatus === "FAILED" ||
                    http >= 400) {
                    return {
                        status: "failed",
                        message: remark || `ClubKonnect HTTP ${http}`,
                        raw: data,
                    };
                }
                return {
                    status: "unknown",
                    message: remark || "Unrecognized ClubKonnect status",
                    raw: data,
                };
            }
            catch (err) {
                return {
                    status: "unknown",
                    message: err instanceof Error ? err.message : "requery error",
                };
            }
        },
        async checkHealth() {
            const started = Date.now();
            try {
                const { http, data } = await ckRawGet(paths.balance, {}, Math.min(timeoutMs, 10_000));
                const rawBal = data.balance ?? data.wallet_balance;
                const parsedBal = typeof rawBal === "number"
                    ? rawBal
                    : typeof rawBal === "string"
                        ? Number(rawBal.replace(/[₦,\s]/g, ""))
                        : NaN;
                if (http < 400 && Number.isFinite(parsedBal)) {
                    return {
                        ok: true,
                        latencyMs: Date.now() - started,
                        balanceNgn: parsedBal,
                        error: null,
                    };
                }
                return {
                    ok: false,
                    latencyMs: Date.now() - started,
                    balanceNgn: null,
                    error: String(data.status ?? data.message ?? `ClubKonnect HTTP ${http}`) ||
                        `ClubKonnect HTTP ${http}`,
                };
            }
            catch (err) {
                return {
                    ok: false,
                    latencyMs: Date.now() - started,
                    balanceNgn: null,
                    error: err instanceof Error ? err.message : "ClubKonnect health error",
                };
            }
        },
    };
}
//# sourceMappingURL=clubkonnect.js.map