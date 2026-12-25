/**
 * @file `brandConfigs` storage.
 *
 * Connected to: used by `ConversationService` and `routes/opsRoutes`.
 */
import mongoose from "mongoose";
import { defaultBrandConfig, type BrandConfig } from "../services/brand/BrandConfig.js";

export interface BrandRepository {
  /** Saved settings, or the defaults. */
  get(brand: string): Promise<BrandConfig>;
  save(config: BrandConfig): Promise<void>;
}

export class InMemoryBrandRepository implements BrandRepository {
  private readonly items = new Map<string, BrandConfig>();

  async get(brand: string): Promise<BrandConfig> {
    return structuredClone(this.items.get(brand) ?? defaultBrandConfig(brand));
  }

  async save(config: BrandConfig): Promise<void> {
    this.items.set(config.brand, structuredClone(config));
  }
}

const BrandConfigModel = mongoose.model(
  "BrandConfig",
  new mongoose.Schema<BrandConfig>(
    {
      brand: { type: String, required: true, unique: true },
      tone: String,
      allowedActions: [String],
      languages: [String],
      voiceEnabled: Boolean,
    },
    { collection: "brandConfigs" },
  ),
);

export class MongoBrandRepository implements BrandRepository {
  async get(brand: string): Promise<BrandConfig> {
    const found = await BrandConfigModel.findOne({ brand }, { _id: 0, __v: 0 }).lean<BrandConfig>().exec();
    return found ?? defaultBrandConfig(brand);
  }

  async save(config: BrandConfig): Promise<void> {
    await BrandConfigModel.replaceOne({ brand: config.brand }, config, { upsert: true });
  }
}
