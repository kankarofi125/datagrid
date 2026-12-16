/**
 * Alrahuz (MSORG) bills adapter — airtime, electricity, cable TV, exam PINs.
 *
 * Confirmed against live alrahuzdata.com.ng and Postman collection 2s9YR6buRK:
 * - Auth: Authorization: Token <apiToken>
 * - GET  /api/user/              -> wallet balance, Cableplan, Exam, topuppercentage
 * - POST /api/topup/             -> airtime {network, amount, mobile_number, Ported_number, airtime_type}
 * - GET  /api/topup/<id>         -> airtime requery
 * - GET  /api/validatemeter      -> ?meternumber=&disconame=&mtype= (returns {invalid, name, address})
 * - POST /api/billpayment/       -> electricity {disco_name, amount, meter_number, MeterType}
 * - GET  /api/billpayment/<id>   -> electricity requery
 * - GET  /api/validateiuc        -> ?smart_card_number=&cablename= (cablename MUST be string e.g. DSTV)
 * - POST /api/cablesub/          -> cable {cablename, cableplan, smart_card_number}
 * - GET  /api/cablesub/<id>      -> cable requery
 * - POST /api/epin/              -> exam pins {exam_name, quantity}
 */
import { extractMsorgBalance } from "../providers/msorg.js";
import { ALRAHUZ_NETWORK_IDS } from "../providers/alrahuz.js";
const CATALOG_TTL_MS = 10 * 60 * 1000;
/** Alrahuz DisCo numeric IDs (verified against live GET /api/get/disco/). */
export const ALRAHUZ_DISCO_IDS = {
    IKEDC: 1,
    EKEDC: 2,
    AEDC: 3,
    KEDCO: 4,
    KEDC: 4,
    EEDC: 5,
    PHED: 6,
    PHEDC: 6,
    IBEDC: 7,
    KAEDCO: 8,
    KAEDC: 8,
    JEDC: 9,
    BEDC: 10,
    YEDC: 11,
};
/** Standard MSORG DisCo display names accepted by GET /api/validatemeter. */
export const ALRAHUZ_DISCO_NAMES = {
    IKEDC: "Ikeja Electric",
    EKEDC: "Eko Electric",
    AEDC: "Abuja Electric",
    KEDCO: "Kano Electric",
    KEDC: "Kano Electric",
    EEDC: "Enugu Electric",
    PHED: "Port Harcourt Electric",
    PHEDC: "Port Harcourt Electric",
    IBEDC: "Ibadan Electric",
    KAEDCO: "Kaduna Electric",
    KAEDC: "Kaduna Electric",
    JEDC: "Jos Electric",
    BEDC: "Benin Electric",
    YEDC: "Yola Electric",
};
/** Alrahuz Cable numeric IDs (from live Cableplan.cablename & Postman collection). */
export const ALRAHUZ_CABLE_IDS = {
    GOTV: 1,
    DSTV: 2,
    STARTIMES: 3,
};
/** Exact cablename strings required by GET /api/validateiuc/ (numeric IDs 500 on Alrahuz). */
export const ALRAHUZ_CABLE_VALIDATE_NAMES = {
    GOTV: "GOTV",
    DSTV: "DSTV",
    STARTIMES: "STARTIMES",
};
function joinUrl(base, path) {
    return `${base.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}
function parseCableCatalog(body) {
    if (!body || typeof body !== "object")
        return [];
    const root = body;
    const cp = (root.Cableplan ?? root);
    if (!cp || typeof cp !== "object")
        return [];
    const out = [];
    for (const [key, value] of Object.entries(cp)) {
        if (key.toLowerCase() === "cablename")
            continue;
        const rows = Array.isArray(value)
            ? value
            : value && typeof value === "object" && Array.isArray(value.plans)
                ? value.plans
                : null;
        if (!rows)
            continue;
        for (const item of rows) {
            if (!item || typeof item !== "object")
                continue;
            const r = item;
            const id = String(r.cableplan_id ?? r.id ?? "").trim();
            const packageName = String(r.package ?? r.name ?? "").trim();
            if (!id || !packageName)
                continue;
            const rawCable = String(r.cable ?? key).toUpperCase();
            const cable = rawCable.includes("DSTV")
                ? "DSTV"
                : rawCable.includes("GOTV")
                    ? "GOTV"
                    : rawCable.includes("STARTIME")
                        ? "STARTIMES"
                        : rawCable;
            const amount = Number(String(r.plan_amount ?? r.amount ?? "").replace(/[₦,\s]/g, ""));
            out.push({
                id,
                cable,
                packageName,
                priceNgn: Number.isFinite(amount) ? amount : null,
            });
        }
    }
    return out;
}
function parseExamCatalog(body) {
    if (!body || typeof body !== "object")
        return {};
    const exam = body.Exam;
    if (!exam || typeof exam !== "object" || Array.isArray(exam))
        return {};
    const out = {};
    for (const [name, val] of Object.entries(exam)) {
        const key = name.trim().toUpperCase();
        if (!key)
            continue;
        if (typeof val === "number" && Number.isFinite(val)) {
            out[key] = val;
        }
        else if (val && typeof val === "object") {
            const amt = Number(String(val.amount ?? "").replace(/[₦,\s]/g, ""));
            out[key] = Number.isFinite(amt) ? amt : null;
        }
        else {
            out[key] = null;
        }
    }
    return out;
}
function normalizeToken(s) {
    return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function extractPins(b) {
    const pins = [];
    if (Array.isArray(b.pins)) {
        for (const p of b.pins) {
            if (typeof p === "string" && p.trim())
                pins.push(p.trim());
            else if (p && typeof p === "object") {
                const o = p;
                const serial = String(o.serial ?? o.Serial ?? "").trim();
                const pin = String(o.pin ?? o.Pin ?? o.token ?? "").trim();
                if (serial || pin) {
                    pins.push(serial && pin ? `Serial ${serial}, Pin ${pin}` : pin || serial);
                }
            }
        }
    }
    else if (typeof b.pins === "string" && b.pins.trim()) {
        for (const part of b.pins.split(/[\n,;]+/)) {
            if (part.trim())
                pins.push(part.trim());
        }
    }
    if (pins.length === 0 && Array.isArray(b.data)) {
        for (const row of b.data) {
            if (typeof row === "string" && row.trim())
                pins.push(row.trim());
            else if (row && typeof row === "object") {
                const o = row;
                const serial = String(o.serial ?? o.Serial ?? "").trim();
                const pin = String(o.pin ?? o.Pin ?? o.code ?? "").trim();
                if (serial || pin) {
                    pins.push(serial && pin ? `Serial ${serial}, Pin ${pin}` : pin || serial);
                }
            }
        }
    }
    if (pins.length === 0 && typeof b.pin === "string" && b.pin.trim()) {
        pins.push(b.pin.trim());
    }
    return pins.length > 0 ? pins : undefined;
}
export function createAlrahuzBillsAdapter(config, fetchFn) {
    const baseUrl = config.baseUrl || "https://alrahuzdata.com.ng";
    const timeoutMs = config.timeoutMs ?? 20_000;
    const fetchImpl = fetchFn ?? fetch;
    const authScheme = config.authScheme ?? "token";
    const apiToken = config.apiToken;
    const portedNumber = config.portedNumber ?? true;
    const paths = {
        user: config.paths?.user ?? "/api/user/",
        balance: config.paths?.balance ?? "/api/v1/wallet-balance/",
        cableCatalog: config.paths?.cableCatalog ?? "/api/get/cable/",
        airtime: config.paths?.airtime ?? "/api/topup/",
        airtimeStatus: config.paths?.airtimeStatus ?? "/api/topup/{ref}",
        electricity: config.paths?.electricity ?? "/api/billpayment/",
        electricityStatus: config.paths?.electricityStatus ?? "/api/billpayment/{ref}",
        validateMeter: config.paths?.validateMeter ?? "/api/validatemeter/",
        cable: config.paths?.cable ?? "/api/cablesub/",
        cableStatus: config.paths?.cableStatus ?? "/api/cablesub/{ref}",
        validateIuc: config.paths?.validateIuc ?? "/api/validateiuc/",
        epin: config.paths?.epin ?? "/api/epin/",
        epinStatus: config.paths?.epinStatus ?? "/api/epin/{ref}",
    };
    const networkIds = {
        ...ALRAHUZ_NETWORK_IDS,
        ...config.networkIds,
    };
    const discoIds = {
        ...ALRAHUZ_DISCO_IDS,
        ...config.discoIds,
    };
    const cableIds = {
        ...ALRAHUZ_CABLE_IDS,
        ...config.cableIds,
    };
    const packageIds = {
        ...config.packageIds,
    };
    let catalogCache = null;
    function headers(includeAuth = true) {
        const h = {
            Accept: "application/json",
            "Content-Type": "application/json",
        };
        if (includeAuth && apiToken) {
            if (authScheme === "bearer")
                h.Authorization = `Bearer ${apiToken}`;
            else if (authScheme === "raw")
                h.Authorization = apiToken;
            else
                h.Authorization = `Token ${apiToken}`;
        }
        return h;
    }
    function isAmbiguousError(err) {
        return (err instanceof Error &&
            (err.name === "AbortError" ||
                err.name === "TimeoutError" ||
                /abort|timeout|econnreset|socket|fetch failed|und_err/i.test(err.message)));
    }
    async function request(path, init, overrideTimeoutMs) {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), overrideTimeoutMs ?? timeoutMs);
        try {
            const res = await fetchImpl(joinUrl(baseUrl, path), {
                ...init,
                headers: {
                    ...headers(),
                    ...init?.headers,
                },
                signal: ctrl.signal,
            });
            const text = await res.text();
            let data = {};
            try {
                const parsed = text ? JSON.parse(text) : {};
                if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                    data = parsed;
                }
                else if (Array.isArray(parsed)) {
                    data = { data: parsed };
                }
            }
            catch {
                data = text ? { message: text.slice(0, 200) } : {};
            }
            return { http: res.status, data };
        }
        finally {
            clearTimeout(t);
        }
    }
    async function loadUserCatalog(force = false) {
        if (!force &&
            catalogCache &&
            Date.now() - catalogCache.at < CATALOG_TTL_MS) {
            return catalogCache;
        }
        try {
            const { http, data } = await request(paths.user, { method: "GET" });
            if (http >= 400)
                return catalogCache;
            let cablePlans = parseCableCatalog(data);
            if (cablePlans.length === 0) {
                try {
                    const cableRes = await request(paths.cableCatalog, { method: "GET" });
                    if (cableRes.http < 400) {
                        cablePlans = parseCableCatalog(cableRes.data);
                    }
                }
                catch {
                    // Best-effort fallback to /api/get/cable/
                }
            }
            catalogCache = {
                at: Date.now(),
                cablePlans,
                exams: parseExamCatalog(data),
                balanceNgn: extractMsorgBalance(data),
            };
            return catalogCache;
        }
        catch {
            return catalogCache;
        }
    }
    function mapMsorgBuy(prefix, http, b, fallbackPrice) {
        const statusStr = String(b.Status ?? b.status ?? "").toLowerCase();
        const rawId = b.id ?? b.ident ?? b.reference ?? b.ref ?? b.transid;
        const providerRef = rawId != null && String(rawId).trim()
            ? `${prefix}:${String(rawId).trim()}`
            : undefined;
        const message = String(b.api_response ??
            b.message ??
            b.detail ??
            b.error ??
            b.msg ??
            `Alrahuz HTTP ${http}`) || undefined;
        const token = (typeof b.token === "string" && b.token.trim()) ||
            (typeof b.Token === "string" && b.Token.trim()) ||
            (typeof b.purchased_code === "string" && b.purchased_code.trim()) ||
            (typeof b.mainToken === "string" && b.mainToken.trim()) ||
            (typeof b.meter_token === "string" && b.meter_token.trim()) ||
            undefined;
        const pins = extractPins(b);
        const paid = Number(String(b.paid_amount ?? b.plan_amount ?? "").replace(/[₦,\s]/g, ""));
        const priceNgn = Number.isFinite(paid) && paid > 0 ? paid : fallbackPrice;
        if (http >= 500 || http === 429) {
            return {
                ok: false,
                status: "pending",
                providerRef,
                message: message || `Alrahuz HTTP ${http}`,
                raw: b,
                ambiguous: true,
            };
        }
        if (statusStr === "successful" ||
            statusStr === "success" ||
            statusStr === "delivered" ||
            statusStr === "true") {
            return {
                ok: true,
                status: "success",
                providerRef,
                token,
                pins,
                priceNgn,
                message,
                raw: b,
            };
        }
        if (statusStr === "processing" || statusStr === "pending") {
            return {
                ok: false,
                status: "pending",
                providerRef,
                token,
                pins,
                priceNgn,
                message: message || "Alrahuz order processing",
                raw: b,
                ambiguous: true,
            };
        }
        if (http >= 400 ||
            statusStr === "failed" ||
            statusStr === "fail" ||
            b.error != null) {
            return {
                ok: false,
                status: "failed",
                providerRef,
                message: message || "Alrahuz failed",
                raw: b,
            };
        }
        if (providerRef) {
            return {
                ok: false,
                status: "pending",
                providerRef,
                token,
                pins,
                priceNgn,
                message: message || "Alrahuz pending confirmation",
                raw: b,
                ambiguous: true,
            };
        }
        return {
            ok: false,
            status: "failed",
            message: message || "Unrecognized Alrahuz response",
            raw: b,
        };
    }
    function resolveCablePlan(biller, packageCode, amount, plans) {
        const key = `${biller}:${packageCode.toUpperCase()}`;
        const explicit = packageIds[key];
        const billerPlans = plans.filter((p) => p.cable === biller);
        if (explicit) {
            const live = billerPlans.find((p) => p.id === explicit);
            return { id: explicit, priceNgn: live?.priceNgn ?? null };
        }
        // Direct numeric plan id supplied as packageCode
        const byId = billerPlans.find((p) => p.id === packageCode.trim());
        if (byId)
            return { id: byId.id, priceNgn: byId.priceNgn };
        // Fuzzy token match on package name (e.g. PADI -> "DStv Padi", JOLLI -> "GOtv Jolli")
        const needle = normalizeToken(packageCode);
        if (needle) {
            const nameMatches = billerPlans.filter((p) => {
                const hay = normalizeToken(p.packageName);
                return hay === needle || hay.split(" ").includes(needle) || hay.includes(needle);
            });
            if (nameMatches.length === 1) {
                return { id: nameMatches[0].id, priceNgn: nameMatches[0].priceNgn };
            }
            if (nameMatches.length > 1) {
                // Prefer monthly row or closest exact amount match
                const monthly = nameMatches.find((p) => /month|1\s*month|30\s*days/i.test(p.packageName));
                if (monthly)
                    return { id: monthly.id, priceNgn: monthly.priceNgn };
                const exactAmt = nameMatches.find((p) => p.priceNgn === amount);
                if (exactAmt)
                    return { id: exactAmt.id, priceNgn: exactAmt.priceNgn };
                return { id: nameMatches[0].id, priceNgn: nameMatches[0].priceNgn };
            }
        }
        // Fallback: unique amount match within the biller's catalog
        const amtMatches = billerPlans.filter((p) => p.priceNgn === amount);
        if (amtMatches.length === 1) {
            return { id: amtMatches[0].id, priceNgn: amtMatches[0].priceNgn };
        }
        return null;
    }
    return {
        id: "alrahuz",
        domains: ["airtime", "electricity", "cable", "exampin"],
        async buyAirtime(a) {
            const netId = networkIds[a.network];
            if (!netId) {
                return {
                    ok: false,
                    status: "failed",
                    message: `Alrahuz has no airtime network id for ${a.network}`,
                };
            }
            try {
                const { http, data } = await request(paths.airtime, {
                    method: "POST",
                    body: JSON.stringify({
                        network: netId,
                        amount: String(a.amount),
                        mobile_number: a.phone,
                        Ported_number: portedNumber,
                        airtime_type: "VTU",
                        customer_ref: a.idempotencyKey,
                    }),
                });
                return mapMsorgBuy("topup", http, data, a.amount);
            }
            catch (err) {
                const amb = isAmbiguousError(err);
                return {
                    ok: false,
                    status: amb ? "pending" : "failed",
                    message: err instanceof Error ? err.message : "Alrahuz network error",
                    ambiguous: amb ? true : undefined,
                };
            }
        },
        async validateMeter(v) {
            const discoKey = v.disco.toUpperCase();
            const discoName = ALRAHUZ_DISCO_NAMES[discoKey];
            if (!discoName && discoIds[discoKey] == null) {
                return {
                    ok: false,
                    status: "failed",
                    message: `Alrahuz has no service for disco ${v.disco}`,
                };
            }
            const mtype = v.meterType === "postpaid" ? "Postpaid" : "Prepaid";
            const q = new URLSearchParams({
                meternumber: v.meter,
                disconame: discoName ?? String(discoIds[discoKey]),
                mtype,
            });
            try {
                const { http, data } = await request(`${paths.validateMeter}?${q.toString()}`, { method: "GET" });
                const invalid = data.invalid === true || data.invalid === "true";
                const name = String(data.name ?? data.Customer_Name ?? data.customer_name ?? "").trim();
                if (http < 400 &&
                    !invalid &&
                    name &&
                    !/^invalid/i.test(name)) {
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
                    message: invalid || /^invalid/i.test(name)
                        ? `Meter number not found on ${discoName ?? discoKey} (${mtype}). Confirm the meter digits, DisCo, and Prepaid/Postpaid type.`
                        : name ||
                            String(data.message ?? data.detail ?? `Alrahuz HTTP ${http}`),
                    raw: data,
                };
            }
            catch (err) {
                return {
                    ok: false,
                    status: "failed",
                    message: err instanceof Error ? err.message : "Alrahuz verify meter error",
                };
            }
        },
        async buyElectricity(a) {
            const discoId = discoIds[a.disco.toUpperCase()];
            if (discoId == null) {
                return {
                    ok: false,
                    status: "failed",
                    message: `Alrahuz has no service for disco ${a.disco}`,
                };
            }
            const meterTypeLabel = a.meterType === "postpaid" ? "Postpaid" : "Prepaid";
            try {
                const { http, data } = await request(paths.electricity, {
                    method: "POST",
                    body: JSON.stringify({
                        disco_name: discoId,
                        amount: a.amount,
                        meter_number: a.meter,
                        MeterType: meterTypeLabel,
                        Customer_Phone: a.phone || "08000000000",
                        customer_ref: a.idempotencyKey,
                    }),
                });
                return mapMsorgBuy("bill", http, data, a.amount);
            }
            catch (err) {
                const amb = isAmbiguousError(err);
                return {
                    ok: false,
                    status: amb ? "pending" : "failed",
                    message: err instanceof Error ? err.message : "Alrahuz network error",
                    ambiguous: amb ? true : undefined,
                };
            }
        },
        async validateIUC(v) {
            const biller = v.biller.toUpperCase();
            const validateName = ALRAHUZ_CABLE_VALIDATE_NAMES[biller];
            if (!validateName) {
                return {
                    ok: false,
                    status: "failed",
                    message: `Alrahuz has no cable service for ${v.biller}`,
                };
            }
            const q = new URLSearchParams({
                smart_card_number: v.smartCard,
                cablename: validateName,
            });
            try {
                const { http, data } = await request(`${paths.validateIuc}?${q.toString()}`, { method: "GET" });
                const invalid = data.invalid === true || data.invalid === "true";
                const name = String(data.name ?? data.Customer_Name ?? data.customer_name ?? "").trim();
                if (http < 400 &&
                    !invalid &&
                    name &&
                    !/^invalid/i.test(name)) {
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
                    message: invalid || /^invalid/i.test(name)
                        ? `Smartcard / IUC number not found on ${validateName}. Confirm the number and cable provider.`
                        : name ||
                            String(data.message ?? data.detail ?? `Alrahuz HTTP ${http}`),
                    raw: data,
                };
            }
            catch (err) {
                return {
                    ok: false,
                    status: "failed",
                    message: err instanceof Error ? err.message : "Alrahuz verify IUC error",
                };
            }
        },
        async buyCable(a) {
            const biller = a.biller.toUpperCase();
            const cableId = cableIds[biller];
            if (cableId == null) {
                return {
                    ok: false,
                    status: "failed",
                    message: `Alrahuz has no cable service for ${a.biller}`,
                };
            }
            const cat = await loadUserCatalog();
            const resolved = resolveCablePlan(biller, a.packageCode, a.amount, cat?.cablePlans ?? []);
            if (!resolved) {
                return {
                    ok: false,
                    status: "failed",
                    message: `Alrahuz has no ${a.packageCode} package on ${biller}`,
                };
            }
            if (resolved.priceNgn != null && resolved.priceNgn > a.amount) {
                return {
                    ok: false,
                    status: "failed",
                    message: `Alrahuz price ₦${resolved.priceNgn} exceeds charged ₦${a.amount}`,
                };
            }
            const numericPlan = Number(resolved.id);
            try {
                const { http, data } = await request(paths.cable, {
                    method: "POST",
                    body: JSON.stringify({
                        cablename: cableId,
                        cableplan: Number.isFinite(numericPlan) ? numericPlan : resolved.id,
                        smart_card_number: a.smartCard,
                        customer_ref: a.idempotencyKey,
                    }),
                });
                return mapMsorgBuy("cable", http, data, resolved.priceNgn ?? a.amount);
            }
            catch (err) {
                const amb = isAmbiguousError(err);
                return {
                    ok: false,
                    status: amb ? "pending" : "failed",
                    message: err instanceof Error ? err.message : "Alrahuz network error",
                    ambiguous: amb ? true : undefined,
                };
            }
        },
        async buyExamPin(a) {
            const biller = a.biller.toUpperCase();
            const qty = Math.max(1, Math.floor(a.quantity));
            const cat = await loadUserCatalog();
            const knownExams = cat ? Object.keys(cat.exams) : [];
            if (knownExams.length > 0 && !knownExams.includes(biller)) {
                return {
                    ok: false,
                    status: "failed",
                    message: `Alrahuz does not stock exam product ${a.biller}`,
                };
            }
            if (knownExams.length === 0 &&
                !["WAEC", "NECO", "NABTEB"].includes(biller)) {
                return {
                    ok: false,
                    status: "failed",
                    message: `Alrahuz does not stock exam product ${a.biller}`,
                };
            }
            const unitPrice = cat?.exams[biller] ?? null;
            if (unitPrice != null && unitPrice * qty > a.amount) {
                return {
                    ok: false,
                    status: "failed",
                    message: `Alrahuz price ₦${unitPrice} × ${qty} exceeds charged ₦${a.amount}`,
                };
            }
            try {
                const { http, data } = await request(paths.epin, {
                    method: "POST",
                    body: JSON.stringify({
                        exam_name: biller,
                        quantity: qty,
                        customer_ref: a.idempotencyKey,
                    }),
                });
                return mapMsorgBuy("epin", http, data, unitPrice != null ? unitPrice * qty : a.amount);
            }
            catch (err) {
                const amb = isAmbiguousError(err);
                return {
                    ok: false,
                    status: amb ? "pending" : "failed",
                    message: err instanceof Error ? err.message : "Alrahuz network error",
                    ambiguous: amb ? true : undefined,
                };
            }
        },
        async getStatus(providerRef) {
            let template = paths.airtimeStatus;
            let refId = providerRef;
            const idx = providerRef.indexOf(":");
            if (idx > 0) {
                const kind = providerRef.slice(0, idx);
                refId = providerRef.slice(idx + 1);
                if (kind === "topup")
                    template = paths.airtimeStatus;
                else if (kind === "bill")
                    template = paths.electricityStatus;
                else if (kind === "cable")
                    template = paths.cableStatus;
                else if (kind === "epin")
                    template = paths.epinStatus;
            }
            const path = template.replaceAll("{ref}", encodeURIComponent(refId));
            try {
                const { http, data } = await request(path, { method: "GET" });
                const statusStr = String(data.Status ?? data.status ?? "").toLowerCase();
                const message = String(data.api_response ?? data.message ?? data.detail ?? "");
                if (statusStr.includes("success") || statusStr === "delivered") {
                    return { status: "success", message: message || "successful", raw: data };
                }
                if (statusStr.includes("pend") || statusStr.includes("process")) {
                    return { status: "pending", message: message || "pending", raw: data };
                }
                if (statusStr.includes("fail") || http >= 400) {
                    return {
                        status: "failed",
                        message: message || `Alrahuz HTTP ${http}`,
                        raw: data,
                    };
                }
                return {
                    status: "unknown",
                    message: message || "Unrecognized Alrahuz status",
                    raw: data,
                };
            }
            catch (err) {
                return {
                    status: "unknown",
                    message: err instanceof Error ? err.message : "Alrahuz requery error",
                };
            }
        },
        async checkHealth() {
            const started = Date.now();
            const probeTimeout = Math.min(timeoutMs, 10_000);
            try {
                // Primary: Alrahuz documented GET /api/v1/wallet-balance/ -> { balance, currency }
                const balRes = await request(paths.balance, { method: "GET" }, probeTimeout);
                if (balRes.http === 401 || balRes.http === 403) {
                    return {
                        ok: false,
                        latencyMs: Date.now() - started,
                        balanceNgn: null,
                        error: String(balRes.data.detail ??
                            balRes.data.message ??
                            `Alrahuz HTTP ${balRes.http}`) || `Alrahuz HTTP ${balRes.http}`,
                    };
                }
                if (balRes.http < 400) {
                    const bal = extractMsorgBalance(balRes.data);
                    if (bal !== null) {
                        return {
                            ok: true,
                            latencyMs: Date.now() - started,
                            balanceNgn: bal,
                            error: null,
                        };
                    }
                }
                // Fallback: classic profile endpoint GET /api/user/
                const { http, data } = await request(paths.user, { method: "GET" }, probeTimeout);
                if (http >= 400) {
                    return {
                        ok: false,
                        latencyMs: Date.now() - started,
                        balanceNgn: null,
                        error: String(data.detail ?? data.message ?? `Alrahuz HTTP ${http}`) ||
                            `Alrahuz HTTP ${http}`,
                    };
                }
                const balanceNgn = extractMsorgBalance(data);
                catalogCache = {
                    at: Date.now(),
                    cablePlans: parseCableCatalog(data),
                    exams: parseExamCatalog(data),
                    balanceNgn,
                };
                return {
                    ok: true,
                    latencyMs: Date.now() - started,
                    balanceNgn,
                    error: null,
                };
            }
            catch (err) {
                return {
                    ok: false,
                    latencyMs: Date.now() - started,
                    balanceNgn: null,
                    error: err instanceof Error ? err.message : "Alrahuz health error",
                };
            }
        },
    };
}
//# sourceMappingURL=alrahuz.js.map