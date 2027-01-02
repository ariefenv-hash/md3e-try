/**
 * Material 3 Carousel · multiBrowseKeylineList 真实算法（Web 逐式移植）
 * ============================================================
 * 第 66 轮 R66 第 1 项：把 `M3StructuralComponentsGallery.tsx` 内 CarouselDemo 的
 * 「写死百分比」布局替换为官方 keyline 算法。**纯函数、零依赖、零 CDN、零官方 Web 版。**
 *
 * 【真源：Compose Material 3 1.5.0 稳定版 GA】
 *  `compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/carousel/`
 *   - `Keylines.kt` L44-144 `multiBrowseKeylineList`（L297-313 `createLeftAlignedKeylineList`）
 *   - `Arrangement.kt` L28-224（`isValid` / `cost` / `fit` / `calculateLargeSize` /
 *     `findLowestCostArrangement`；`MediumItemFlexPercentage = .1f`）
 *   - `Carousel.kt` L110-138 `HorizontalMultiBrowseCarousel` 调用点
 *     （`preferredItemSize = preferredItemWidth.toPx()`，**必填参数、无默认值**）、
 *     L813-824 `CarouselDefaults`（MinSmallItemSize=40dp / MaxSmallItemSize=56dp /
 *     ItemSpacing=0dp / AnchorSize=10dp / MediumLargeItemDiffThreshold=0.85f）
 *  展开件路径由 `docs/reference/m3e-official/full-unpacked-MANIFEST.tsv` 索引定位，
 *  本体在离线归档盘；已入库副本 `docs/reference/m3e-official/ga15__Keylines.kt`。
 *
 * 【逐式对应（不引入自造系数）】
 *  targetLargeSize = min(preferredItemSize, carouselMainAxisSize)
 *  targetSmallSize = (targetLargeSize / 3f).coerceIn(minSmallItemSize, maxSmallItemSize)
 *  targetMediumSize = (targetLargeSize + targetSmallSize) / 2f
 *  minAvailableLargeSpace = available - targetMediumSize*max(mediumCounts) - maxSmallSize*max(smallCounts)
 *  minLargeCount = max(1, floor(minAvailableLargeSpace / targetLargeSize))
 *  maxLargeCount = ceil(available / targetLargeSize)
 *  largeCounts = [maxLargeCount .. minLargeCount]（源码 `{ maxLargeCount - it }`）
 *  cost = |targetLargeSize - largeSize| * priority；priority 按三重循环递增，cost==0 早退
 *  calculateLargeSize：解 `available = largeSize*LC + ((largeSize+smallSize)/2)*MC + smallSize*SC`
 *  createLeftAlignedKeylineList：[anchor, large×LC, medium×MC, small×SC, anchor]
 *
 * 【版本与宿主参数口径】
 *  `preferredItemSize` 是 GA `HorizontalMultiBrowseCarousel` 的必填入参，
 *  本演示由宿主传入 `stageW * 0.58`；它**不是**算法内部的「焦点尺寸比」，
 *  也**不是**从源码取证到的常量（GA/MDC 两套 carousel 源码均无 `0.58` 行号）。
 *  `itemSpacing` 同为入参：宿主沿用 MDC 演示的 4dp，GA `CarouselDefaults.ItemSpacing` 默认为 **0dp**；
 *  两条口径并列登记，不互相替换。
 *  `dp` → Web `px` 按 1dp=1px 直译（沿用本仓既有 Web 适配口径）。
 */

/** CarouselDefaults（1.5.0 GA · Carousel.kt L813-824） */
export const CAROUSEL_KEYLINE_TOKENS = {
  minSmallItemSize: 40,        // MinSmallItemSize = 40.dp
  maxSmallItemSize: 56,        // MaxSmallItemSize = 56.dp
  anchorSize: 10,              // AnchorSize = 10.dp（internal）
  defaultItemSpacing: 0,       // ItemSpacing = 0.dp
  mediumItemFlexPercentage: 0.1, // Arrangement.kt MediumItemFlexPercentage = .1f
  mediumLargeItemDiffThreshold: 0.85, // Carousel.kt MediumLargeItemDiffThreshold = 0.85f
  sources: [
    'compose-material3-1.5.0-full-sources/.../carousel/Keylines.kt L44-144 / L297-313',
    'compose-material3-1.5.0-full-sources/.../carousel/Arrangement.kt L28-224',
    'compose-material3-1.5.0-full-sources/.../carousel/Carousel.kt L110-138 / L813-824',
  ],
} as const;

export interface CarouselArrangement {
  priority: number;
  smallSize: number;
  smallCount: number;
  mediumSize: number;
  mediumCount: number;
  largeSize: number;
  largeCount: number;
}

export interface CarouselKeylineResult {
  arrangement: CarouselArrangement;
  /** createLeftAlignedKeylineList 的尺寸序列：anchor → large… → medium… → small… → anchor */
  keylines: number[];
  anchorSize: number;
  itemSpacing: number;
  targetLargeSize: number;
  targetSmallSize: number;
  targetMediumSize: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** Arrangement.isValid() */
function isValid(a: CarouselArrangement): boolean {
  if (a.largeCount > 0 && a.smallCount > 0 && a.mediumCount > 0) {
    return a.largeSize > a.mediumSize && a.mediumSize > a.smallSize;
  }
  if (a.largeCount > 0 && a.smallCount > 0) return a.largeSize > a.smallSize;
  return true;
}

/** Arrangement.cost(targetLargeSize) */
function cost(a: CarouselArrangement, targetLargeSize: number): number {
  return isValid(a) ? Math.abs(targetLargeSize - a.largeSize) * a.priority : Number.MAX_VALUE;
}

const itemCount = (a: CarouselArrangement) => a.largeCount + a.mediumCount + a.smallCount;

/** Arrangement.calculateLargeSize() */
function calculateLargeSize(
  availableSpace: number, smallCount: number, smallSize: number,
  mediumCount: number, largeCount: number,
): number {
  return (availableSpace - (smallCount + mediumCount / 2) * smallSize) /
    (largeCount + mediumCount / 2);
}

/** Arrangement.fit() —— 先调 small，再解 large，最后 medium flex 回补 */
function fit(
  priority: number, availableSpace: number, itemSpacing: number,
  smallCount: number, smallSize: number, minSmallSize: number, maxSmallSize: number,
  mediumCount: number, mediumSize: number, largeCount: number, largeSize: number,
): CarouselArrangement {
  const totalItemCount = largeCount + mediumCount + smallCount;
  const availableSpaceWithoutSpacing = availableSpace - (totalItemCount - 1) * itemSpacing;
  let arrangedSmallSize = clamp(smallSize, minSmallSize, maxSmallSize);
  let arrangedMediumSize = mediumSize;
  let arrangedLargeSize = largeSize;

  const totalSpaceTakenByArrangement =
    arrangedLargeSize * largeCount + arrangedMediumSize * mediumCount + arrangedSmallSize * smallCount;
  const delta = availableSpaceWithoutSpacing - totalSpaceTakenByArrangement;
  if (smallCount > 0 && delta > 0) {
    arrangedSmallSize += Math.min(delta / smallCount, maxSmallSize - arrangedSmallSize);
  } else if (smallCount > 0 && delta < 0) {
    arrangedSmallSize += Math.max(delta / smallCount, minSmallSize - arrangedSmallSize);
  }
  arrangedSmallSize = smallCount > 0 ? arrangedSmallSize : 0;
  arrangedLargeSize = calculateLargeSize(
    availableSpaceWithoutSpacing, smallCount, arrangedSmallSize, mediumCount, largeCount,
  );
  arrangedMediumSize = (arrangedLargeSize + arrangedSmallSize) / 2;

  // medium 在 ±10% flex 范围内回补 large 的偏离
  if (mediumCount > 0 && arrangedLargeSize !== largeSize) {
    const targetAdjustment = (largeSize - arrangedLargeSize) * largeCount;
    const availableMediumFlex = arrangedMediumSize * CAROUSEL_KEYLINE_TOKENS.mediumItemFlexPercentage * mediumCount;
    const distribute = Math.min(Math.abs(targetAdjustment), availableMediumFlex);
    if (targetAdjustment > 0) {
      arrangedMediumSize -= distribute / mediumCount;
      arrangedLargeSize += distribute / largeCount;
    } else {
      arrangedMediumSize += distribute / mediumCount;
      arrangedLargeSize -= distribute / largeCount;
    }
  }
  return {
    priority, smallSize: arrangedSmallSize, smallCount,
    mediumSize: arrangedMediumSize, mediumCount,
    largeSize: arrangedLargeSize, largeCount,
  };
}

/** Arrangement.findLowestCostArrangement() —— 三重循环 + cost 0 早退 */
export function findLowestCostArrangement(
  availableSpace: number, itemSpacing: number,
  targetSmallSize: number, minSmallSize: number, maxSmallSize: number,
  smallCounts: number[], targetMediumSize: number, mediumCounts: number[],
  targetLargeSize: number, largeCounts: number[],
): CarouselArrangement | null {
  let lowest: CarouselArrangement | null = null;
  let priority = 1;
  for (const largeCount of largeCounts) {
    for (const mediumCount of mediumCounts) {
      for (const smallCount of smallCounts) {
        const a = fit(priority, availableSpace, itemSpacing,
          smallCount, targetSmallSize, minSmallSize, maxSmallSize,
          mediumCount, targetMediumSize, largeCount, targetLargeSize);
        if (lowest === null || cost(a, targetLargeSize) < cost(lowest, targetLargeSize)) {
          lowest = a;
          if (cost(lowest, targetLargeSize) === 0) return lowest;
        }
        priority++;
      }
    }
  }
  return lowest;
}

/** Keylines.kt multiBrowseKeylineList + createLeftAlignedKeylineList */
export function multiBrowseKeylineList(opts: {
  carouselMainAxisSize: number;
  preferredItemSize: number;
  itemSpacing: number;
  itemCount: number;
  minSmallItemSize?: number;
  maxSmallItemSize?: number;
  anchorSize?: number;
}): CarouselKeylineResult | null {
  const {
    carouselMainAxisSize: available, preferredItemSize, itemSpacing, itemCount: count,
    minSmallItemSize: minSmall = CAROUSEL_KEYLINE_TOKENS.minSmallItemSize,
    maxSmallItemSize: maxSmall = CAROUSEL_KEYLINE_TOKENS.maxSmallItemSize,
    anchorSize = CAROUSEL_KEYLINE_TOKENS.anchorSize,
  } = opts;
  if (available === 0 || preferredItemSize === 0) return null;

  let smallCounts: number[] = [1];
  const mediumCounts: number[] = [1, 0];
  const targetLargeSize = Math.min(preferredItemSize, available);
  const targetSmallSize = clamp(targetLargeSize / 3, minSmall, maxSmall);
  const targetMediumSize = (targetLargeSize + targetSmallSize) / 2;
  if (available < minSmall * 2) smallCounts = [0];

  const minAvailableLargeSpace = available - targetMediumSize * Math.max(...mediumCounts) -
    maxSmall * Math.max(...smallCounts);
  const minLargeCount = Math.max(1, Math.floor(minAvailableLargeSpace / targetLargeSize));
  const maxLargeCount = Math.ceil(available / targetLargeSize);
  const largeCounts = Array.from({ length: maxLargeCount - minLargeCount + 1 }, (_, it) => maxLargeCount - it);

  let arrangement = findLowestCostArrangement(
    available, itemSpacing, targetSmallSize, minSmall, maxSmall, smallCounts,
    targetMediumSize, mediumCounts, targetLargeSize, largeCounts,
  );

  // itemCount 溢出时逐项削减小/中项（large 不需削，已完全展开），再重算
  if (arrangement !== null && itemCount(arrangement) > count) {
    let surplus = itemCount(arrangement) - count;
    let smallCount = arrangement.smallCount;
    let mediumCount = arrangement.mediumCount;
    while (surplus > 0) {
      if (smallCount > 0) smallCount -= 1;
      else if (mediumCount > 1) mediumCount -= 1; // 至少保留 1 个 medium
      surplus -= 1;
    }
    arrangement = findLowestCostArrangement(
      available, itemSpacing, targetSmallSize, minSmall, maxSmall, [smallCount],
      targetMediumSize, [mediumCount], targetLargeSize, largeCounts,
    );
  }
  if (arrangement === null) return null;

  const keylines = [anchorSize];
  for (let i = 0; i < arrangement.largeCount; i++) keylines.push(arrangement.largeSize);
  for (let i = 0; i < arrangement.mediumCount; i++) keylines.push(arrangement.mediumSize);
  for (let i = 0; i < arrangement.smallCount; i++) keylines.push(arrangement.smallSize);
  keylines.push(anchorSize);

  return {
    arrangement, keylines, anchorSize, itemSpacing,
    targetLargeSize, targetSmallSize, targetMediumSize,
  };
}
