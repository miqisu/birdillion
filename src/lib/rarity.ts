const COMMON_THRESHOLD = 0.25;
const UNCOMMON_THRESHOLD = 0.60;
const RARE_THRESHOLD = 0.90;

type RarityBird = {
    birdID: string;
    numberOfOccurrences: number;
};

export function calculateTier(percentile: number): number {
    if (percentile <= COMMON_THRESHOLD) {
        return 1;
    }

    if (percentile <= UNCOMMON_THRESHOLD) {
        return 2;
    }

    if (percentile <= RARE_THRESHOLD) {
        return 3;
    }

    return 4;
}

export function calculateNaturalRarityTiers(
    birds: RarityBird[]
): Map<string, number> {
    const sorted = [...birds].sort(
        (a, b) =>
            b.numberOfOccurrences - a.numberOfOccurrences
    );

    const rarityMap = new Map<string, number>();

    let start = 0;

    while (start < sorted.length) {
        let end = start + 1;

        // Group birds with identical observation counts
        while (
            end < sorted.length &&
            sorted[end].numberOfOccurrences ===
                sorted[start].numberOfOccurrences
        ) {
            end++;
        }

        const percentile =
            (start + end) / (2 * sorted.length);

        const rarityTier = calculateTier(percentile);

        for (let i = start; i < end; i++) {
            rarityMap.set(
                sorted[i].birdID,
                rarityTier
            );
        }

        start = end;
    }

    return rarityMap;
}