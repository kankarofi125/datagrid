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
import type { BillsClubKonnectConfig, BillsProviderAdapter } from "./types.js";
/** ClubKonnect numeric MobileNetwork codes (docs: 01 MTN, 02 Glo, 03 9mobile, 04 Airtel). */
export declare const CLUBKONNECT_NETWORK_VALUES: Record<string, string>;
/** ClubKonnect documented ElectricCompany codes (01-11). */
export declare const CLUBKONNECT_DISCO_VALUES: Record<string, string>;
/** ClubKonnect lowercase CableTV codes. */
export declare const CLUBKONNECT_CABLE_VALUES: Record<string, string>;
export declare function createClubKonnectAdapter(config: BillsClubKonnectConfig, fetchFn?: typeof fetch): BillsProviderAdapter;
//# sourceMappingURL=clubkonnect.d.ts.map