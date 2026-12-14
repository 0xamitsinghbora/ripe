import type { ScaleUnit } from "../scale/units";
import type { MeasurementSystem, WeightUnit } from "@/shared/domain";

type CountryInfo = {
  code: string;
  name: string;
  flag: string;
  region: string;
  measurementSystem: MeasurementSystem;
  weightUnit: WeightUnit;
  heightUnit: "cm" | "ft_in";
  scaleUnit: ScaleUnit;
  defaultHeight: number; // in meters
  defaultWeight: number; // in kg
  currencyCode: string;
  currencySymbol: string;
  budgetTiers: {
    budget: { monthly: number; formatted: string; daily: string; desc: string };
    moderate: {
      monthly: number;
      formatted: string;
      daily: string;
      desc: string;
    };
    premium: {
      monthly: number;
      formatted: string;
      daily: string;
      desc: string;
    };
  };
};

const INDIA: CountryInfo = {
  code: "IN",
  name: "India",
  flag: "🇮🇳",
  region: "India",
  measurementSystem: "metric",
  weightUnit: "kg",
  // Indians give their height in feet and inches.
  heightUnit: "ft_in",
  scaleUnit: "g",
  defaultHeight: 1.65, // NFHS-5: men ~165 cm, women ~152 cm
  defaultWeight: 65.0,
  currencyCode: "INR",
  currencySymbol: "₹",
  budgetTiers: {
    budget: {
      monthly: 3500,
      formatted: "₹3,500 / mo",
      daily: "~₹115 / day",
      desc: "High-yield Indian staples: Moong/toor dal, brown rice, whole wheat roti, eggs, soya chunks & seasonal sabzi.",
    },
    moderate: {
      monthly: 7500,
      formatted: "₹7,500 / mo",
      daily: "~₹250 / day",
      desc: "Nutritious variety: Low-fat paneer, fresh curd, chicken breast, rajma, chana, sprouts & seasonal fruits.",
    },
    premium: {
      monthly: 15000,
      formatted: "₹15,000+ / mo",
      daily: "~₹500 / day",
      desc: "Top-tier superfoods: Tawa fish fillet, desi ghee, almonds, walnuts, organic quinoa, avocados & imported produce.",
    },
  },
};

export function detectUserCountry(): CountryInfo {
  return INDIA;
}
