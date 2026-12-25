/**
 * @file Live check against the TMS sandbox: reads one page, one shipment and two
 * pincodes. Read-only. Run with `npm run smoke`.
 *
 * Connected to: uses `config/env` and `TmsClientRegistry`.
 */
import { loadConfig } from "../src/config/env.js";
import { TmsClientRegistry } from "../src/services/tms/TmsClientRegistry.js";

const config = loadConfig();
if (!config.TMS_API_KEY) throw new Error("Set TMS_API_KEY in server/.env");
const tms = new TmsClientRegistry(config.TMS_BASE_URL).forKey(config.TMS_API_KEY);

const page = await tms.listNdr("open", 1, "live");
console.log("open NDRs:", page.total, "| next page:", page.next_page);
const first = page.data[0]!;
console.log("shipment:", first.awb, (await tms.getShipment(first.awb)).status);
console.log("pincode 400013:", await tms.checkPincode("400013"));
console.log("pincode 999999:", await tms.checkPincode("999999"));
