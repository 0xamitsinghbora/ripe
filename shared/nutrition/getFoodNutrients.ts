import { Food, Nutrients } from "../domain";
import { estimateAmino } from "./estimateAminoAcids";

export default function getFoodNutrients(food: Food): Nutrients {
  const n = food.nutrients;
  const m = food.macroNutrients;
  // Not measured for most FDC Survey/Foundation rows, estimates and barcode
  // products: estimate from protein rather than show 0.
  const amino = (measured: number | undefined, key: Parameters<typeof estimateAmino>[0]) =>
    measured ?? estimateAmino(key, m.protein);

  return {
    carbs: {
      total: m.carbs,
      net: m.carbs - (n.fiberTotalDietary ?? 0),
      fiber: n.fiberTotalDietary ?? 0,
      sugar: n.sugarsTotal ?? n.totalSugars ?? 0,
      starch: n.starch ?? 0,
      sucrose: n.sucrose ?? 0,
      glucose: n.glucose ?? 0,
      fructose: n.fructose ?? 0,
      lactose: n.lactose ?? 0,
      maltose: n.maltose ?? 0,
      galactose: n.galactose ?? 0,
      solubleFiber: n.fiberSoluble ?? 0,
      insolubleFiber: n.fiberInsoluble ?? 0,
      resistantStarch: n.resistantStarch ?? 0,
      betaGlucan: n.betaGlucan ?? 0,
    },
    fats: {
      total: m.fat,
      saturated: n.fattyAcidsTotalSaturated ?? 0,
      monounsaturated: n.fattyAcidsTotalMonounsaturated ?? 0,
      polyunsaturated: n.fattyAcidsTotalPolyunsaturated ?? 0,
      trans: n.fattyAcidsTotalTrans ?? 0,
      cholesterol: n.cholesterol ?? 0,
      omega6: n.pufa182 ?? 0,
      ala: n.pufa183 ?? 0,
      epa: n.pufa205N3Epa ?? 0,
      dha: n.pufa226N3Dha ?? 0,
    },
    protein: {
      total: m.protein,
      histidine: amino(n.histidine, "histidine"),
      isoleucine: amino(n.isoleucine, "isoleucine"),
      leucine: amino(n.leucine, "leucine"),
      lysine: amino(n.lysine, "lysine"),
      methionine: amino(n.methionine, "methionine"),
      cystine: amino(n.cystine ?? n.cysteine, "cystine"),
      phenylalanine: amino(n.phenylalanine, "phenylalanine"),
      tyrosine: amino(n.tyrosine, "tyrosine"),
      threonine: amino(n.threonine, "threonine"),
      tryptophan: amino(n.tryptophan, "tryptophan"),
      valine: amino(n.valine, "valine"),
    },
    vitamins: {
      a: n.vitaminARae ?? n.vitaminAIu ?? 0, // Prefer RAE
      b1: n.thiamin ?? 0,
      b2: n.riboflavin ?? 0,
      b3: n.niacin ?? 0,
      b5: n.pantothenicAcid ?? 0,
      b6: n.vitaminB6 ?? 0,
      b7: n.biotin ?? 0,
      b9: n.folateDfe ?? n.folateTotal ?? 0, // Prefer DFE
      b12: n.vitaminB12 ?? 0,
      c: n.vitaminCTotalAscorbicAcid ?? 0,
      d: n.vitaminDD2D3InternationalUnits ?? 0,
      e: n.vitaminEAlphaTocopherol ?? 0,
      k: n.vitaminKPhylloquinone ?? 0,
      choline: n.cholineTotal ?? 0,
    },
    minerals: {
      sodium: n.sodiumNa ?? 0,
      potassium: n.potassiumK ?? 0,
      magnesium: n.magnesiumMg ?? 0,
      calcium: n.calciumCa ?? 0,
      iron: n.ironFe ?? 0,
      zinc: n.zincZn ?? 0,
      phosphorus: n.phosphorusP ?? 0,
      copper: n.copperCu ?? 0,
      manganese: n.manganeseMn ?? 0,
      selenium: n.seleniumSe ?? 0,
      iodine: n.iodineI ?? 0,
      // Absent when the source has no value: "no data", not 0.
      chromium: n.chromiumCr,
      molybdenum: n.molybdenumMo,
      chloride: n.chlorideCl,
      fluoride: n.fluorideF,
    },
    other: {
      water: n.water ?? 0,
      caffeine: n.caffeine ?? 0,
      alcohol: n.alcoholEthyl ?? 0,
    },
  };
}
