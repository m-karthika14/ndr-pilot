/**
 * @file Mongoose model for the `ndrEvents` collection.
 *
 * Connected to: used only by `MongoNdrRepository`.
 */
import mongoose from "mongoose";
import type { NdrEvent } from "../services/tms/types.js";

const schema = new mongoose.Schema<NdrEvent>(
  {
    ndr_id: { type: String, required: true, unique: true },
    awb: { type: String, required: true, index: true },
    brand: String,
    reason_code: String,
    courier_remark: String,
    attempt_no: Number,
    attempted_at: { type: String, index: true },
    payment_mode: String,
    cod_amount: Number,
    customer: { type: mongoose.Schema.Types.Mixed },
    address: { type: mongoose.Schema.Types.Mixed },
    items: { type: mongoose.Schema.Types.Mixed },
    status: String,
  },
  { timestamps: true, collection: "ndrEvents" },
);

export const NdrEventModel = mongoose.model<NdrEvent>("NdrEvent", schema);
