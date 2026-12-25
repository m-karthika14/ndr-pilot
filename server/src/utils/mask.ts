/**
 * @file Removes personal data from records before they leave the server.
 *
 * Connected to: used by `ndrRoutes`; the console and agent will reuse it.
 */
import type { NdrEvent } from "../services/tms/types.js";

/** "9167021521" becomes "******1521". */
export function maskPhone(phone: string): string {
  return phone.slice(-4).padStart(phone.length, "*");
}

/** An NDR event with first name only, masked phone and no street address. */
export function toPublicNdr(event: NdrEvent) {
  const { customer, address, ...rest } = event;
  return {
    ...rest,
    customer: {
      name: customer.name.split(" ")[0],
      phone: maskPhone(customer.phone),
      preferred_language: customer.preferred_language,
    },
    city: address.city,
  };
}
