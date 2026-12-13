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
import type { BillsAlrahuzConfig, BillsProviderAdapter } from "./types.js";
/** Alrahuz DisCo numeric IDs (Postman collection 2s9YR6buRK). */
export declare const ALRAHUZ_DISCO_IDS: Record<string, number>;
/** Standard MSORG DisCo display names accepted by GET /api/validatemeter. */
export declare const ALRAHUZ_DISCO_NAMES: Record<string, string>;
/** Alrahuz Cable numeric IDs (from live Cableplan.cablename & Postman collection). */
export declare const ALRAHUZ_CABLE_IDS: Record<string, number>;
/** Exact cablename strings required by GET /api/validateiuc/ (numeric IDs 500 on Alrahuz). */
export declare const ALRAHUZ_CABLE_VALIDATE_NAMES: Record<string, string>;
export declare function createAlrahuzBillsAdapter(config: BillsAlrahuzConfig, fetchFn?: typeof fetch): BillsProviderAdapter;
//# sourceMappingURL=alrahuz.d.ts.map