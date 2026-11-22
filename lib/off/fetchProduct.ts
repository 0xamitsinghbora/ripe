import { fetchOpenFoodFactsProduct } from "../nutrition/openFoodFacts";

export async function fetchProduct(barcode: string, locale: string) {
  const product = await fetchOpenFoodFactsProduct(barcode, locale);
  if (!product) return null;
  return {
    name: product.fullName,
    nutriments: product.rawNutriments,
    servingSize: product.servingSize,
    servingGrams: product.servingGrams,
    imageUrl: product.imageUrl,
    brand: product.brand,
  };
}
