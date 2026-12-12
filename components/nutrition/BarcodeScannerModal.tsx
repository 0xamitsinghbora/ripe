import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import {
  BarcodeScanningResult,
  CameraView,
  useCameraPermissions,
} from "expo-camera";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { getLocales } from "expo-localization";
import { useRouter } from "expo-router";
import Animated, {
  FadeInDown,
  FadeOutDown,
} from "react-native-reanimated";
import {
  AlertCircleIcon,
  CheckIcon,
  ChevronRightIcon,
  FlameIcon,
  HistoryIcon,
  MinusIcon,
  PlusIcon,
  RefreshCwIcon,
  ScanBarcodeIcon,
  XIcon,
  ZapIcon,
  ZapOffIcon,
} from "lucide-react-native";

import SafeArea from "@/components/ui/SafeArea";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import ScannerRect from "@/components/ui/ScannerRect";
import { Toast } from "@/components/ui/Toast";
import getColor from "@/lib/ui/getColor";
import logError from "@/lib/utils/logError";
import {
  fetchOpenFoodFactsProduct,
  getAllCachedBarcodeProducts,
  openFoodFactsProductToFood,
  type OpenFoodFactsProduct,
} from "@/lib/nutrition/barcodes";
import {
  createMeal,
  replaceMealItems,
} from "@/lib/db/repositories/mealRepository";
import buildMealItemInput from "@/shared/nutrition/buildMealItemInput";
import CarbIcon from "@/components/icons/macros/CarbIcon";
import ProteinIcon from "@/components/icons/macros/ProteinIcon";
import FatIcon from "@/components/icons/macros/FatIcon";
import FiberIcon from "@/components/icons/micros/FiberIcon";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import RTLMirror from "@/components/ui/RTLMirror";
import { useTranslation } from "@/lib/i18n";
import { formatAmount } from "@/lib/food/formatAmount";
import { track, usePauseSessionReplay } from "@/lib/analytics";
import { radius } from "@/lib/ui/tokens";

type Props = {
  visible: boolean;
  onClose: () => void;
  onMealLogged?: (mealId: string) => void;
};

type ServingMode = "100g" | "serving" | "custom";

export default function BarcodeScannerModal({
  visible,
  onClose,
  onMealLogged,
}: Props) {
  const getColor = useLegacyColor();
  const { t } = useTranslation();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  // A live camera feed: keep it out of session replays.
  usePauseSessionReplay(visible);

  const [enableTorch, setEnableTorch] = useState(false);
  const [isScanning, setIsScanning] = useState(true);
  const [loading, setLoading] = useState(false);
  const [product, setProduct] = useState<OpenFoodFactsProduct | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  // Serving adjustment
  const [servingMode, setServingMode] = useState<ServingMode>("serving");
  const [customGrams, setCustomGrams] = useState(100);

  // Recent scans drawer
  const [showRecent, setShowRecent] = useState(false);
  const [recentProducts, setRecentProducts] = useState<OpenFoodFactsProduct[]>(
    []
  );

  const isBusyRef = useRef(false);

  // Refresh recent products whenever modal opens or product changes
  useEffect(() => {
    if (visible) {
      setRecentProducts(getAllCachedBarcodeProducts());
      setIsScanning(true);
      setProduct(null);
      setScanError(null);
      setEnableTorch(false);
    }
  }, [visible]);

  // Request permission if missing
  useEffect(() => {
    if (visible && !permission?.granted) {
      requestPermission().catch((err: unknown) => {
        logError("Camera permission request failed", err);
      });
    }
  }, [visible, permission?.granted, requestPermission]);

  const handleSelectProduct = useCallback(
    (selected: OpenFoodFactsProduct) => {
      setProduct(selected);
      setIsScanning(false);
      setScanError(null);
      setShowRecent(false);

      if (selected.servingGrams && selected.servingGrams !== 100) {
        setServingMode("serving");
        setCustomGrams(selected.servingGrams);
      } else {
        setServingMode("100g");
        setCustomGrams(100);
      }

      setRecentProducts(getAllCachedBarcodeProducts());
    },
    []
  );

  const handleBarcodeScanned = async ({
    data,
  }: BarcodeScanningResult) => {
    if (isBusyRef.current || !isScanning || !visible) return;
    isBusyRef.current = true;
    setLoading(true);
    setScanError(null);

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    try {
      const locale = getLocales().at(0)?.languageTag ?? "en-US";
      const result = await fetchOpenFoodFactsProduct(data, locale);

      if (result) {
        handleSelectProduct(result);
      } else {
        setScanError(
          t("scanner.notFoundMsg", { barcode: data })
        );
        setIsScanning(false);
      }
    } catch (error) {
      logError("Error fetching barcode product", error);
      setScanError(t("scanner.fetchFailed"));
      setIsScanning(false);
    } finally {
      setLoading(false);
      setTimeout(() => {
        isBusyRef.current = false;
      }, 800);
    }
  };

  const handleResetScan = () => {
    setProduct(null);
    setScanError(null);
    setIsScanning(true);
    setShowRecent(false);
  };

  // Determine current active metric grams
  const currentGrams =
    servingMode === "100g"
      ? 100
      : servingMode === "serving"
      ? product?.servingGrams ?? 100
      : customGrams;

  // Real-time calculated nutritional values
  const factor = currentGrams / 100;
  const computedCalories = product
    ? Math.round(product.caloriesPer100g * factor)
    : 0;
  const computedProtein = product
    ? Math.round(product.macrosPer100g.protein * factor * 10) / 10
    : 0;
  const computedCarbs = product
    ? Math.round(product.macrosPer100g.carbs * factor * 10) / 10
    : 0;
  const computedFat = product
    ? Math.round(product.macrosPer100g.fat * factor * 10) / 10
    : 0;
  const computedFiber =
    product?.nutrients.fiberTotalDietary !== undefined
      ? Math.round(product.nutrients.fiberTotalDietary * factor * 10) / 10
      : undefined;

  const handleLogMeal = () => {
    if (!product) return;

    try {
      const food = openFoodFactsProductToFood(product);
      const item = buildMealItemInput(food, currentGrams);
      const meal = createMeal({ status: "done", name: product.name });
      replaceMealItems(meal.id, [item]);
      track("meal_logged", { method: "barcode_scanner", item_count: 1 });

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Toast.show({
        text: `Logged ${product.name} (${currentGrams}g)`,
        variant: "success",
      });

      onClose();

      if (onMealLogged) {
        onMealLogged(meal.id);
      } else {
        router.push({
          pathname: "/app/(meal)/meal",
          params: { mealId: meal.id },
        });
      }
    } catch (err) {
      logError("Failed to log barcode meal", err);
      Toast.show({ text: t("scanner.logFailed"), variant: "error" });
    }
  };

  const adjustGrams = (delta: number) => {
    setServingMode("custom");
    setCustomGrams((prev) => Math.max(10, Math.min(2000, prev + delta)));
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* Camera Feed */}
        {permission?.granted ? (
          <CameraView
            style={styles.camera}
            facing="back"
            enableTorch={enableTorch}
            onBarcodeScanned={(data) => {
              if (isScanning && !loading) {
                void handleBarcodeScanned(data);
              }
            }}
            barcodeScannerSettings={{
              barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"],
            }}
          />
        ) : (
          <View style={styles.noPermissionContainer}>
            <ScanBarcodeIcon size={48} color={getColor("textSecondary")} />
            <Title variant="headline" weight="400" style={styles.centerText}>
              {t("scanner.permTitle")}
            </Title>
            <Text variant="subhead"
              color={getColor("textSecondary")}
              style={styles.centerText}
            >
              {t("scanner.permMsg")}
            </Text>
            <Button
              variant="primary"
              size="md"
              onPress={() => void requestPermission()}
              style={{ marginTop: 16 }}
            >
              <Text variant="subhead" weight="600" color={getColor("bg")}>
                {t("scanner.grant")}
              </Text>
            </Button>
          </View>
        )}

        {/* Top Controls Overlay */}
        <SafeArea edges={["top", "left", "right"]} style={styles.topOverlay}>
          <View style={styles.headerRow}>
            <Button accessibilityLabel={t("common.close")}
              size="sm"
              style={styles.iconCircleButton}
              onPress={onClose}
            >
              <XIcon color={getColor("white")} size={22} />
            </Button>

            <View style={styles.headerTitleContainer}>
              <Text variant="body" weight="700" color={getColor("white")}>
                {t("scanner.title")}
              </Text>
              <Text variant="caption" color={getColor("white", 0.7)}>
                EAN-13 &bull; EAN-8 &bull; UPC-A &bull; UPC-E
              </Text>
            </View>

            <View style={styles.headerActions}>
              <Button
                size="sm"
                style={styles.iconCircleButton}
                onPress={() => { setEnableTorch((prev) => !prev); }}
              >
                {enableTorch ? (
                  <ZapIcon color={getColor("warning")} size={20} />
                ) : (
                  <ZapOffIcon color={getColor("white")} size={20} />
                )}
              </Button>

              {recentProducts.length > 0 && (
                <Button accessibilityLabel={t("scanner.recent")}
                  size="sm"
                  style={[
                    styles.iconCircleButton,
                    showRecent && styles.activeCircleButton,
                  ]}
                  onPress={() => {
                    setShowRecent((prev) => !prev);
                    if (!showRecent) setIsScanning(false);
                    else if (!product) setIsScanning(true);
                  }}
                >
                  <HistoryIcon color={getColor("white")} size={20} />
                </Button>
              )}
            </View>
          </View>
        </SafeArea>

        {/* Viewfinder Reticle (active during scanning) */}
        {isScanning && !loading && !showRecent && (
          <View style={styles.reticleOverlay} pointerEvents="none">
            <View style={styles.reticleBox}>
              <ScannerRect
                size={40}
                borderWidth={4}
                borderRadius={radius.md}
                borderColor={getColor("accent")}
              />
            </View>
            <View style={styles.reticleHint}>
              <Text variant="subhead" weight="600" color={getColor("white")}>
                {t("scanner.align")}
              </Text>
            </View>
          </View>
        )}

        {/* Scanning Spinner Overlay */}
        {loading && (
          <View style={styles.loadingOverlay}>
            <View style={styles.loadingBox}>
              <ScanBarcodeIcon size={32} color={getColor("accent")} />
              <Text variant="body" weight="700" color={getColor("white")} style={{ marginTop: 8 }}>
                {t("scanner.querying")}
              </Text>
              <Text variant="caption" color={getColor("white", 0.7)}>
                {t("scanner.fetching")}
              </Text>
            </View>
          </View>
        )}

        {/* Error Banner Overlay */}
        {scanError && !product && (
          <Animated.View
            entering={FadeInDown.duration(250)}
            exiting={FadeOutDown.duration(200)}
            style={styles.errorOverlay}
          >
            <View style={styles.errorCard}>
              <AlertCircleIcon size={24} color={getColor("danger")} />
              <View style={styles.errorTextContainer}>
                <Text variant="subhead" weight="700" color={getColor("text")}>
                  {t("scanner.notFound")}
                </Text>
                <Text variant="caption"
                  color={getColor("textSecondary")}
                  style={{ marginTop: 2 }}
                >
                  {scanError}
                </Text>
              </View>
            </View>
            <View style={styles.errorActions}>
              <Button
                variant="secondary"
                size="md"
                style={{ flex: 1 }}
                onPress={handleResetScan}
              >
                <RefreshCwIcon size={16} color={getColor("text")} />
                <Text variant="subhead" weight="600">
                  {t("scanner.scanAgain")}
                </Text>
              </Button>
              <Button
                variant="primary"
                size="md"
                style={{ flex: 1 }}
                onPress={() => {
                  onClose();
                  router.push("/app/(add)/manual-meal");
                }}
              >
                <Text variant="subhead" weight="600" color={getColor("bg")}>
                  {t("scanner.enterManually")}
                </Text>
              </Button>
            </View>
          </Animated.View>
        )}

        {/* Recent Scans Drawer Overlay */}
        {showRecent && (
          <Animated.View
            entering={FadeInDown.duration(250)}
            exiting={FadeOutDown.duration(200)}
            style={styles.recentDrawer}
          >
            <View style={styles.recentHeader}>
              <View>
                <Title variant="headline" weight="400">{t("scanner.recent")}</Title>
                <Text variant="caption" color={getColor("textSecondary")}>
                  {t("scanner.recentHint")}
                </Text>
              </View>
              <Button accessibilityLabel={t("common.close")}
                size="sm"
                variant="ghost"
                onPress={() => {
                  setShowRecent(false);
                  if (!product) setIsScanning(true);
                }}
              >
                <XIcon size={20} color={getColor("text")} />
              </Button>
            </View>
            <FlatList
              data={recentProducts}
              keyExtractor={(item) => item.barcode}
              style={styles.recentList}
              contentContainerStyle={{ gap: 8, paddingBottom: 24 }}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name}, ${item.brand ?? t("scanner.packaged")}, ${item.caloriesPer100g} kcal/100g`}
                  style={styles.recentItem}
                  onPress={() => { handleSelectProduct(item); }}
                >
                  {item.imageUrl ? (
                    <Image
                      source={{ uri: item.imageUrl }}
                      style={styles.recentItemImage}
                      contentFit="cover"
                      cachePolicy="disk"
                      transition={200}
                    />
                  ) : (
                    <View style={styles.recentItemPlaceholder}>
                      <ScanBarcodeIcon
                        size={20}
                        color={getColor("textSecondary")}
                      />
                    </View>
                  )}
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text variant="subhead" weight="600" numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text variant="caption" color={getColor("textSecondary")}>
                      {item.brand ?? t("scanner.packaged")} &bull; {item.caloriesPer100g} kcal/100g
                    </Text>
                  </View>
                  <RTLMirror>
                    <ChevronRightIcon
                      size={18}
                      color={getColor("textSecondary")}
                    />
                  </RTLMirror>
                </Pressable>
              )}
            />
          </Animated.View>
        )}

        {/* Product Nutritional Breakdown Sheet */}
        {product && !showRecent && (
          <Animated.View
            entering={FadeInDown.duration(300)}
            exiting={FadeOutDown.duration(250)}
            style={styles.productSheet}
          >
            <SafeArea edges={["bottom"]}>
              {/* Product Header */}
              <View style={styles.productHeader}>
                {product.imageUrl ? (
                  <Image
                    source={{ uri: product.imageUrl }}
                    style={styles.productImage}
                    contentFit="contain"
                    cachePolicy="disk"
                    transition={200}
                  />
                ) : (
                  <View style={styles.productImagePlaceholder}>
                    <ScanBarcodeIcon size={28} color={getColor("accent")} />
                  </View>
                )}

                <View style={styles.productTitleArea}>
                  {product.brand && (
                    <Text variant="caption"
                      color={getColor("accent")}
                      numberOfLines={1}
                    >
                      {product.brand.toUpperCase()}
                    </Text>
                  )}
                  <Title variant="headline" weight="400" numberOfLines={2}>
                    {product.name}
                  </Title>
                  <Text variant="caption" color={getColor("textSecondary")}>
                    Barcode: {product.barcode}
                  </Text>
                </View>
              </View>

              {/* Metric Serving Adjustment Selector */}
              <View style={styles.servingSection}>
                <View style={styles.servingLabelRow}>
                  <Text variant="caption" color={getColor("textSecondary")}>
                    {t("scanner.portionSize").toUpperCase()}
                  </Text>
                  <Text variant="subhead" weight="700" color={getColor("accent")}>
                    {formatAmount(product.name, currentGrams, t)}
                  </Text>
                </View>

                {/* Serving Mode Pills */}
                <View style={styles.servingPillsRow}>
                  <Pressable
                    style={[
                      styles.servingPill,
                      servingMode === "100g" && styles.servingPillActive,
                    ]}
                    onPress={() => { setServingMode("100g"); }}
                  >
                    <Text variant="subhead" weight="600"
                      color={
                        servingMode === "100g"
                          ? getColor("bg")
                          : getColor("text")
                      }
                    >
                      {t("scanner.standard100")}
                    </Text>
                  </Pressable>

                  {product.servingGrams && product.servingGrams !== 100 ? (
                    <Pressable
                      style={[
                        styles.servingPill,
                        servingMode === "serving" && styles.servingPillActive,
                      ]}
                      onPress={() => {
                        setServingMode("serving");
                        setCustomGrams(product.servingGrams);
                      }}
                    >
                      <Text variant="subhead" weight="600"
                        color={
                          servingMode === "serving"
                            ? getColor("bg")
                            : getColor("text")
                        }
                      >
                        {product.servingSize ?? formatAmount(product.name, product.servingGrams, t)}
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    style={[
                      styles.servingPill,
                      servingMode === "custom" && styles.servingPillActive,
                    ]}
                    onPress={() => { setServingMode("custom"); }}
                  >
                    <Text variant="subhead" weight="600"
                      color={
                        servingMode === "custom"
                          ? getColor("bg")
                          : getColor("text")
                      }
                    >
                      {t("scanner.custom")}
                    </Text>
                  </Pressable>
                </View>

                {/* Fine Adjustment Controls */}
                <View style={styles.fineAdjustRow}>
                  <Button
                    size="sm"
                    variant="secondary"
                    style={styles.adjustStepButton}
                    onPress={() => { adjustGrams(-25); }}
                  >
                    <MinusIcon size={14} color={getColor("text")} />
                    <Text variant="caption">
                      25g
                    </Text>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    style={styles.adjustStepButton}
                    onPress={() => { adjustGrams(-10); }}
                  >
                    <MinusIcon size={14} color={getColor("text")} />
                    <Text variant="caption">
                      10g
                    </Text>
                  </Button>
                  <View style={styles.currentGramsDisplay}>
                    <Text variant="body" weight="800">
                      {currentGrams}
                    </Text>
                    <Text variant="caption" color={getColor("textSecondary")}>
                      {t("scanner.grams")}
                    </Text>
                  </View>
                  <Button
                    size="sm"
                    variant="secondary"
                    style={styles.adjustStepButton}
                    onPress={() => { adjustGrams(10); }}
                  >
                    <PlusIcon size={14} color={getColor("text")} />
                    <Text variant="caption">
                      10g
                    </Text>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    style={styles.adjustStepButton}
                    onPress={() => { adjustGrams(25); }}
                  >
                    <PlusIcon size={14} color={getColor("text")} />
                    <Text variant="caption">
                      25g
                    </Text>
                  </Button>
                </View>
              </View>

              {/* Dynamic Macro & Calorie Grid */}
              <View style={styles.macroGrid}>
                {/* Calories Card */}
                <Surface style={[styles.macroCard, styles.calorieCard]}>
                  <FlameIcon size={18} color={getColor("text")} />
                  <Text variant="headline" weight="800" color={getColor("text")}>
                    {computedCalories}
                  </Text>
                  <Text variant="caption" color={getColor("textSecondary")}>
                    kcal
                  </Text>
                </Surface>

                {/* Protein */}
                <Surface style={styles.macroCard}>
                  <ProteinIcon size={18} />
                  <Text variant="body" weight="700">
                    {computedProtein}g
                  </Text>
                  <Text variant="caption" color={getColor("textSecondary")}>
                    {t("scanner.protein")}
                  </Text>
                </Surface>

                {/* Carbs */}
                <Surface style={styles.macroCard}>
                  <CarbIcon size={18} />
                  <Text variant="body" weight="700">
                    {computedCarbs}g
                  </Text>
                  <Text variant="caption" color={getColor("textSecondary")}>
                    {t("scanner.carbs")}
                  </Text>
                </Surface>

                {/* Fat */}
                <Surface style={styles.macroCard}>
                  <FatIcon size={18} />
                  <Text variant="body" weight="700">
                    {computedFat}g
                  </Text>
                  <Text variant="caption" color={getColor("textSecondary")}>
                    {t("scanner.fat")}
                  </Text>
                </Surface>

                {/* Fiber (if present) */}
                {computedFiber !== undefined && (
                  <Surface style={styles.macroCard}>
                    <FiberIcon size={18} />
                    <Text variant="body" weight="700">
                      {computedFiber}g
                    </Text>
                    <Text variant="caption" color={getColor("textSecondary")}>
                      {t("scanner.fiber")}
                    </Text>
                  </Surface>
                )}
              </View>

              {/* Action Buttons */}
              <View style={styles.actionRow}>
                <Button
                  variant="secondary"
                  size="lg"
                  style={styles.rescanButton}
                  onPress={handleResetScan}
                >
                  <RefreshCwIcon size={18} color={getColor("text")} />
                  <Text variant="subhead" weight="600">
                    {t("scanner.scanAgain")}
                  </Text>
                </Button>

                <Button
                  variant="primary"
                  size="lg"
                  style={styles.logButton}
                  onPress={handleLogMeal}
                >
                  <CheckIcon size={18} color={getColor("bg")} />
                  <Text variant="body" weight="700" color={getColor("bg")}>
                    {t("scanner.log", { amount: formatAmount(product.name, currentGrams, t) })}
                  </Text>
                </Button>
              </View>
            </SafeArea>
          </Animated.View>
        )}
      </View>
    </Modal>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: getColor("black"),
  },
  camera: {
    ...StyleSheet.absoluteFillObject,
  },
  noPermissionContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
    backgroundColor: getColor("bg"),
  },
  centerText: {
    textAlign: "center",
    marginTop: 8,
  },
  topOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: getColor("black", 0.45),
    paddingBottom: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "ios" ? 8 : 16,
  },
  headerTitleContainer: {
    alignItems: "center",
  },
  headerActions: {
    flexDirection: "row",
    gap: 8,
  },
  iconCircleButton: {
    width: 42,
    height: 42,
    borderRadius: radius.full,
    backgroundColor: getColor("white", 0.2),
    alignItems: "center",
    justifyContent: "center",
    padding: 0,
  },
  activeCircleButton: {
    backgroundColor: getColor("accent"),
  },
  reticleOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  reticleBox: {
    width: 280,
    height: 180,
  },
  reticleHint: {
    marginTop: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.lg,
    backgroundColor: getColor("black", 0.6),
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: getColor("black", 0.65),
    justifyContent: "center",
    alignItems: "center",
    zIndex: 30,
  },
  loadingBox: {
    padding: 24,
    borderRadius: radius.lg,
    backgroundColor: getColor("black", 0.9),
    alignItems: "center",
    borderWidth: 1,
    borderColor: getColor("white", 0.1),
  },
  errorOverlay: {
    position: "absolute",
    bottom: 30,
    left: 16,
    right: 16,
    zIndex: 25,
    backgroundColor: getColor("surface"),
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: getColor("border"),
    shadowColor: getColor("black"),
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  errorCard: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
  },
  errorTextContainer: {
    flex: 1,
  },
  errorActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  recentDrawer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    maxHeight: "70%",
    backgroundColor: getColor("surface"),
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: 20,
    zIndex: 30,
    borderTopWidth: 1,
    borderColor: getColor("border"),
  },
  recentHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  recentList: {
    maxHeight: 350,
  },
  recentItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: getColor("bg"),
    padding: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: getColor("border"),
  },
  recentItemImage: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: getColor("fill"),
    marginRight: 12,
  },
  recentItemPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: getColor("fill"),
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  productSheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: getColor("surface"),
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: Platform.OS === "ios" ? 10 : 20,
    zIndex: 40,
    borderTopWidth: 1,
    borderColor: getColor("border"),
    shadowColor: getColor("black"),
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 12,
  },
  productHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 16,
  },
  productImage: {
    width: 60,
    height: 60,
    borderRadius: radius.md,
    backgroundColor: getColor("fill"),
  },
  productImagePlaceholder: {
    width: 60,
    height: 60,
    borderRadius: radius.md,
    backgroundColor: getColor("fill"),
    alignItems: "center",
    justifyContent: "center",
  },
  productTitleArea: {
    flex: 1,
  },
  servingSection: {
    marginBottom: 16,
    padding: 12,
    backgroundColor: getColor("bg"),
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: getColor("border"),
  },
  servingLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  servingPillsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  servingPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: getColor("fill"),
  },
  servingPillActive: {
    backgroundColor: getColor("accent"),
  },
  fineAdjustRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
  },
  adjustStepButton: {
    paddingHorizontal: 10,
    height: 32,
    borderRadius: radius.sm,
    flexDirection: "row",
    gap: 4,
  },
  currentGramsDisplay: {
    alignItems: "center",
  },
  macroGrid: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 18,
  },
  macroCard: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: radius.md,
  },
  calorieCard: {
    backgroundColor: getColor("warning", 0.08),
    borderColor: getColor("warning", 0.2),
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
  },
  rescanButton: {
    flex: 1,
    borderRadius: radius.md,
  },
  logButton: {
    flex: 2,
    borderRadius: radius.md,
  },
});
