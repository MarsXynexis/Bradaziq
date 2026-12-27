<?php

namespace App\Services;

use App\Enums\AliasSource;
use App\Enums\AnomalyFlag;
use App\Models\Product;
use App\Models\ProductAlias;

class ProductMatcherService
{
    public const float CONFIDENCE_THRESHOLD = 0.75;

    public const float MIN_CANDIDATE_SCORE = 0.35;

    /**
     * @return array{
     *     raw_name: string,
     *     candidates: array<int, array{product_id: int, sku: string, name: string, unit: string, score: float}>,
     *     best: array{product_id: int, sku: string, name: string, unit: string, score: float}|null,
     *     flag: AnomalyFlag|null,
     *     unit_mismatch: bool
     * }
     */
    public function match(string $rawName, ?string $rawUnit = null): array
    {
        $normalizedQuery = $this->normalize($rawName);
        if ($normalizedQuery === '') {
            return [
                'raw_name' => $rawName,
                'candidates' => [],
                'best' => null,
                'flag' => AnomalyFlag::UNMAPPED_SKU,
                'unit_mismatch' => false,
            ];
        }

        $products = Product::query()
            ->with('aliases')
            ->where('is_active', true)
            ->get();

        $scored = [];

        foreach ($products as $product) {
            $score = $this->scoreProduct($normalizedQuery, $product);

            if ($score >= self::MIN_CANDIDATE_SCORE) {
                $scored[] = [
                    'product_id' => $product->id,
                    'sku' => $product->sku,
                    'name' => $product->name,
                    'unit' => $product->unit,
                    'score' => round($score, 3),
                ];
            }
        }

        usort($scored, fn (array $a, array $b): int => $b['score'] <=> $a['score']);
        $candidates = array_slice($scored, 0, 3);
        $best = $candidates[0] ?? null;

        $flag = null;
        if ($best === null) {
            $flag = AnomalyFlag::UNMAPPED_SKU;
        } elseif ($best['score'] < self::CONFIDENCE_THRESHOLD) {
            $flag = AnomalyFlag::LOW_CONFIDENCE_MATCH;
        }

        $unitMismatch = false;
        if ($best !== null && $rawUnit !== null && trim($rawUnit) !== '') {
            $unitMismatch = $this->normalizeUnit($rawUnit) !== $this->normalizeUnit($best['unit']);
        }

        return [
            'raw_name' => $rawName,
            'candidates' => $candidates,
            'best' => $best,
            'flag' => $flag,
            'unit_mismatch' => $unitMismatch,
        ];
    }

    public function learnAlias(Product $product, string $alias): ProductAlias
    {
        $normalized = $this->normalize($alias);

        return ProductAlias::updateOrCreate(
            [
                'product_id' => $product->id,
                'alias' => $normalized,
            ],
            [
                'source' => AliasSource::LEARNED,
            ],
        );
    }

    private function scoreProduct(string $normalizedQuery, Product $product): float
    {
        $sku = $this->normalize($product->sku);
        $name = $this->normalize($product->name);

        if ($normalizedQuery === $sku || $normalizedQuery === $name) {
            return 1.0;
        }

        $bestScore = $this->pairScore($normalizedQuery, $name);

        foreach ($product->aliases as $aliasModel) {
            $alias = $this->normalize($aliasModel->alias);
            if ($normalizedQuery === $alias) {
                return 1.0;
            }

            $bestScore = max($bestScore, $this->pairScore($normalizedQuery, $alias));
        }

        return $bestScore;
    }

    private function pairScore(string $query, string $target): float
    {
        if ($query === '' || $target === '') {
            return 0.0;
        }

        $similarPercent = 0.0;
        similar_text($query, $target, $similarPercent);
        $charScore = $similarPercent / 100.0;

        $queryTokens = array_values(array_unique(explode(' ', $query)));
        $targetTokens = array_values(array_unique(explode(' ', $target)));
        $common = array_intersect($queryTokens, $targetTokens);
        $tokenScore = count($common) / max(count($queryTokens), count($targetTokens));

        // Weight exact token overlap slightly below character similarity to keep partial brand mismatches under 0.75.
        return ($charScore * 0.6) + ($tokenScore * 0.4);
    }

    private function normalize(string $value): string
    {
        $lower = mb_strtolower(trim($value));
        $cleaned = preg_replace('/[^a-z0-9\s]+/u', ' ', $lower) ?? $lower;

        return preg_replace('/\s+/u', ' ', trim($cleaned)) ?? trim($cleaned);
    }

    private function normalizeUnit(string $unit): string
    {
        $normalized = $this->normalize($unit);

        return match ($normalized) {
            'kardus', 'box', 'carton', 'karton', 'ctn' => 'dus',
            'karung', 'bag' => 'sak',
            'pak', 'bungkus' => 'pack',
            default => $normalized,
        };
    }
}
