<?php

namespace Database\Seeders;

use App\Enums\AliasSource;
use App\Enums\BuyerChannel;
use App\Enums\BuyerDecision;
use App\Enums\BuyerDecisionSource;
use App\Enums\InvoiceStatus;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Enums\StockMovementType;
use App\Enums\UserRole;
use App\Models\Buyer;
use App\Models\DeliveryOrder;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Product;
use App\Models\ProductAlias;
use App\Models\ProductPriceTier;
use App\Models\SalesOrder;
use App\Models\SalesOrderItem;
use App\Models\StockMovement;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            [$manager, $admin] = $this->seedUsers();
            $buyers = $this->seedBuyers();
            $catalog = $this->catalogDefinitions();
            $ordersSpec = $this->historicalOrdersSpec();

            $historicalOutBySku = [];
            foreach ($ordersSpec as $spec) {
                foreach ($spec['items'] as [$sku, $qty]) {
                    $historicalOutBySku[$sku] = ($historicalOutBySku[$sku] ?? 0) + $qty;
                }
            }

            $products = $this->seedProducts($catalog);
            $runningBalance = $this->seedInitialStockMovements($products, $catalog, $historicalOutBySku, $manager);
            $this->seedHistoricalOrders($ordersSpec, $buyers, $products, $catalog, $runningBalance, $manager, $admin);
        });
    }

    /**
     * @return array{0: User, 1: User}
     */
    private function seedUsers(): array
    {
        $manager = User::firstOrNew(['email' => 'manager@bradaziq.test']);
        $manager->name = 'Budi Santoso';
        if (! $manager->exists) {
            $manager->password = Hash::make('password');
        }
        $manager->role = UserRole::MANAGER;
        $manager->email_verified_at ??= Carbon::now();
        $manager->save();

        $admin = User::firstOrNew(['email' => 'admin@bradaziq.test']);
        $admin->name = 'Siti Rahmawati';
        if (! $admin->exists) {
            $admin->password = Hash::make('password');
        }
        $admin->role = UserRole::ADMIN;
        $admin->email_verified_at ??= Carbon::now();
        $admin->save();

        return [$manager, $admin];
    }

    /**
     * @return array<string, Buyer>
     */
    private function seedBuyers(): array
    {
        $rows = [
            ['Toko Sumber Rejeki', 'Hendra Wijaya', '+628001000001', 'Jl. Pajajaran No. 14, Bogor'],
            ['Warung Berkah Jaya', 'Dewi Lestari', '+628001000002', 'Jl. Raya Dramaga No. 28, Bogor'],
            ['Toko Sembako Makmur', 'Agus Salim', '+628001000003', 'Jl. Margonda Raya No. 72, Depok'],
            ['Kios Maju Bersama', 'Rina Kartika', '+628001000004', 'Jl. Sudirman No. 41, Bekasi'],
            ['Toko Harapan Baru', 'Dedi Kurniawan', '+628001000005', 'Jl. Siliwangi No. 19, Bogor'],
            ['Warung Bu Tini', 'Sutinah', '+628001000006', 'Jl. Raya Ciputat No. 8, Tangerang Selatan'],
            ['Minimart Cahaya Abadi', 'Fajar Nugroho', '+628001000007', 'Jl. Veteran No. 55, Tangerang'],
            ['Toko Rezeki Lancar', 'Yusuf Hidayat', '+628001000008', 'Jl. Ahmad Yani No. 33, Depok'],
            ['Warung Pak Joko', 'Joko Susilo', '+628001000009', 'Jl. Dewi Sartika No. 12, Jakarta Timur'],
            ['Toko Grosir Lestari', 'Maya Puspita', '+628001000010', 'Jl. Raya Pasar Minggu No. 91, Jakarta Selatan'],
        ];

        $buyers = [];
        foreach ($rows as [$storeName, $ownerName, $phone, $address]) {
            $buyer = Buyer::query()->where('phone', $phone)->first()
                ?? Buyer::withTrashed()->where('phone', $phone)->first()
                ?? new Buyer(['phone' => $phone]);

            $buyer->fill([
                'store_name' => $storeName,
                'owner_name' => $ownerName,
                'address' => $address,
                'channel' => BuyerChannel::SIMULATOR,
            ]);

            if ($buyer->trashed()) {
                $buyer->restore();
            } else {
                $buyer->save();
            }

            $buyers[$phone] = $buyer;
        }

        return $buyers;
    }

    /**
     * @param  array<int, array{sku: string, name: string, unit: string, on_hand: int, min_stock: int, tiers: array<int, array{int, int}>, aliases: array<int, string>}>  $catalog
     * @return array<string, Product>
     */
    private function seedProducts(array $catalog): array
    {
        $products = [];

        foreach ($catalog as $row) {
            $product = Product::query()->where('sku', $row['sku'])->first()
                ?? Product::withTrashed()->where('sku', $row['sku'])->first()
                ?? new Product(['sku' => $row['sku']]);

            $product->fill([
                'name' => $row['name'],
                'unit' => $row['unit'],
                'on_hand' => $row['on_hand'],
                'min_stock' => $row['min_stock'],
                'is_active' => true,
            ]);

            if ($product->trashed()) {
                $product->restore();
            } else {
                $product->save();
            }

            foreach ($row['tiers'] as [$minQty, $unitPrice]) {
                ProductPriceTier::updateOrCreate(
                    ['product_id' => $product->id, 'min_qty' => $minQty],
                    ['unit_price' => $unitPrice],
                );
            }

            foreach ($row['aliases'] as $alias) {
                ProductAlias::updateOrCreate(
                    ['product_id' => $product->id, 'alias' => $alias],
                    ['source' => AliasSource::MANUAL],
                );
            }

            $products[$row['sku']] = $product;
        }

        return $products;
    }

    /**
     * @param  array<string, Product>  $products
     * @param  array<int, array{sku: string, name: string, unit: string, on_hand: int, min_stock: int, tiers: array<int, array{int, int}>, aliases: array<int, string>}>  $catalog
     * @param  array<string, int>  $historicalOutBySku
     * @return array<string, int>
     */
    private function seedInitialStockMovements(
        array $products,
        array $catalog,
        array $historicalOutBySku,
        User $manager,
    ): array {
        $balances = [];
        $seedTime = CarbonImmutable::now()->subDays(35);

        foreach ($catalog as $row) {
            $sku = $row['sku'];
            $product = $products[$sku];
            $initialQty = $row['on_hand'] + ($historicalOutBySku[$sku] ?? 0);

            $existing = StockMovement::query()
                ->where('product_id', $product->id)
                ->where('ref_type', 'initial_seed')
                ->where('ref_id', $product->id)
                ->first();

            if (! $existing) {
                StockMovement::create([
                    'product_id' => $product->id,
                    'type' => StockMovementType::IN,
                    'qty' => $initialQty,
                    'balance_after' => $initialQty,
                    'ref_type' => 'initial_seed',
                    'ref_id' => $product->id,
                    'user_id' => $manager->id,
                    'note' => 'Stok awal katalog demo',
                    'created_at' => $seedTime,
                    'updated_at' => $seedTime,
                ]);
            }

            $balances[$sku] = $initialQty;
        }

        return $balances;
    }

    /**
     * @param  array<int, array{code: string, phone: string, days_ago: int, items: array<int, array{string, int}>}>  $ordersSpec
     * @param  array<string, Buyer>  $buyers
     * @param  array<string, Product>  $products
     * @param  array<int, array{sku: string, name: string, unit: string, on_hand: int, min_stock: int, tiers: array<int, array{int, int}>, aliases: array<int, string>}>  $catalog
     * @param  array<string, int>  $runningBalance
     */
    private function seedHistoricalOrders(
        array $ordersSpec,
        array $buyers,
        array $products,
        array $catalog,
        array &$runningBalance,
        User $manager,
        User $admin,
    ): void {
        $tiersBySku = [];
        foreach ($catalog as $row) {
            $tiersBySku[$row['sku']] = $row['tiers'];
        }

        $now = CarbonImmutable::now();

        foreach ($ordersSpec as $index => $spec) {
            $buyer = $buyers[$spec['phone']];
            $orderAt = $now->subDays($spec['days_ago'])->setTime(9 + ($index % 7), 15);
            $paidAt = $orderAt->addHours(2);
            $shippedAt = $paidAt->addHours(3);

            $existingOrder = SalesOrder::query()->where('order_code', $spec['code'])->first();
            if ($existingOrder) {
                foreach ($spec['items'] as [$sku, $qty]) {
                    $runningBalance[$sku] -= $qty;
                }

                continue;
            }

            $computedItems = [];
            $totalAmount = 0;

            foreach ($spec['items'] as [$sku, $qty]) {
                $unitPrice = $this->resolveTierPrice($tiersBySku[$sku], $qty);
                $subtotal = $unitPrice * $qty;
                $totalAmount += $subtotal;
                $computedItems[] = [$sku, $qty, $unitPrice, $subtotal];
            }

            $order = SalesOrder::create([
                'order_code' => $spec['code'],
                'buyer_id' => $buyer->id,
                'source' => OrderSource::SIMULATOR,
                'raw_text' => $this->formatOrderText($spec['items'], $products),
                'status' => OrderStatus::SHIPPED,
                'revision' => 1,
                'total_amount' => $totalAmount,
                'anomaly_flags' => [],
                'buyer_decision' => BuyerDecision::CONFIRM,
                'buyer_decision_source' => BuyerDecisionSource::BUTTON,
                'agent_summary' => 'Pesanan historis sintetis selesai dikirim.',
                'approved_by' => $manager->id,
                'approved_at' => $orderAt->addMinutes(40),
                'created_at' => $orderAt,
                'updated_at' => $shippedAt,
            ]);

            foreach ($computedItems as [$sku, $qty, $unitPrice, $subtotal]) {
                $product = $products[$sku];

                SalesOrderItem::create([
                    'sales_order_id' => $order->id,
                    'product_id' => $product->id,
                    'raw_name' => $product->name,
                    'raw_unit' => $product->unit,
                    'requested_qty' => $qty,
                    'fulfillable_qty' => $qty,
                    'backorder_qty' => 0,
                    'approved_qty' => $qty,
                    'unit_price' => $unitPrice,
                    'price_locked' => true,
                    'subtotal' => $subtotal,
                    'match_score' => 1.0,
                    'created_at' => $orderAt,
                    'updated_at' => $shippedAt,
                ]);

                $runningBalance[$sku] -= $qty;

                StockMovement::create([
                    'product_id' => $product->id,
                    'type' => StockMovementType::OUT,
                    'qty' => -$qty,
                    'balance_after' => $runningBalance[$sku],
                    'ref_type' => 'sales_order',
                    'ref_id' => $order->id,
                    'user_id' => $admin->id,
                    'note' => "Pengiriman {$order->order_code}",
                    'created_at' => $paidAt,
                    'updated_at' => $paidAt,
                ]);
            }

            $invoiceNo = 'INV-'.str_replace('SO-', '', $spec['code']);
            $invoice = Invoice::create([
                'sales_order_id' => $order->id,
                'invoice_no' => $invoiceNo,
                'amount' => $totalAmount,
                'status' => InvoiceStatus::PAID,
                'expires_at' => $orderAt->addDay(),
                'paid_at' => $paidAt,
                'created_at' => $orderAt->addMinutes(45),
                'updated_at' => $paidAt,
            ]);

            Payment::create([
                'invoice_id' => $invoice->id,
                'provider' => 'MIDTRANS',
                'transaction_id' => "DEMO-TXN-{$spec['code']}",
                'payment_type' => 'bank_transfer',
                'gross_amount' => $totalAmount,
                'transaction_status' => 'settlement',
                'raw_payload' => ['source' => 'demo_seed', 'order_id' => $invoiceNo],
                'is_demo' => true,
                'created_at' => $paidAt,
                'updated_at' => $paidAt,
            ]);

            DeliveryOrder::create([
                'sales_order_id' => $order->id,
                'do_no' => 'DO-'.str_replace('SO-', '', $spec['code']),
                'issued_at' => $paidAt,
                'shipped_at' => $shippedAt,
                'created_at' => $paidAt,
                'updated_at' => $shippedAt,
            ]);

            if ($buyer->last_inbound_at === null || $orderAt->greaterThan($buyer->last_inbound_at)) {
                $buyer->update(['last_inbound_at' => $orderAt]);
            }
        }
    }

    /**
     * @param  array<int, array{int, int}>  $tiers
     */
    private function resolveTierPrice(array $tiers, int $qty): int
    {
        $selectedPrice = $tiers[0][1];
        foreach ($tiers as [$minQty, $unitPrice]) {
            if ($qty >= $minQty) {
                $selectedPrice = $unitPrice;
            }
        }

        return $selectedPrice;
    }

    /**
     * @param  array<int, array{string, int}>  $items
     * @param  array<string, Product>  $products
     */
    private function formatOrderText(array $items, array $products): string
    {
        $parts = [];
        foreach ($items as [$sku, $qty]) {
            $product = $products[$sku];
            $parts[] = "{$qty} {$product->unit} {$product->name}";
        }

        return 'Pesan '.implode(', ', $parts);
    }

    /**
     * @return array<int, array{sku: string, name: string, unit: string, on_hand: int, min_stock: int, tiers: array<int, array{int, int}>, aliases: array<int, string>}>
     */
    private function catalogDefinitions(): array
    {
        return [
            ['sku' => 'IND-GRG-40', 'name' => 'Indomie Goreng Original (40 pcs)', 'unit' => 'dus', 'on_hand' => 150, 'min_stock' => 30, 'tiers' => [[1, 118000], [20, 114000], [50, 110000]], 'aliases' => ['indomie goreng', 'mi goreng indomie', 'indomi goreng']],
            ['sku' => 'MYK-BM-2L', 'name' => 'Minyak Goreng Bimoli 2L (6 pouch)', 'unit' => 'dus', 'on_hand' => 25, 'min_stock' => 30, 'tiers' => [[1, 210000], [20, 204000], [40, 198000]], 'aliases' => ['minyak 2l', 'minyak goreng 2l', 'bimoli 2l']],
            ['sku' => 'BRS-PM-5K', 'name' => 'Beras Premium Pandan Wangi 5kg', 'unit' => 'sak', 'on_hand' => 80, 'min_stock' => 20, 'tiers' => [[1, 76000], [20, 73000], [50, 70000]], 'aliases' => ['beras 5kg', 'beras pandan wangi 5kg', 'beras premium 5kg']],
            ['sku' => 'IND-KAH-40', 'name' => 'Indomie Kuah Ayam Bawang (40 pcs)', 'unit' => 'dus', 'on_hand' => 120, 'min_stock' => 25, 'tiers' => [[1, 116000], [20, 112000], [50, 108000]], 'aliases' => ['indomie kuah', 'indomie ayam bawang']],
            ['sku' => 'IND-STO-40', 'name' => 'Indomie Soto Mie (40 pcs)', 'unit' => 'dus', 'on_hand' => 95, 'min_stock' => 20, 'tiers' => [[1, 116000], [20, 112000], [50, 108000]], 'aliases' => ['indomie soto', 'mi soto']],
            ['sku' => 'MSN-GRG-40', 'name' => 'Mie Sedaap Goreng (40 pcs)', 'unit' => 'dus', 'on_hand' => 110, 'min_stock' => 25, 'tiers' => [[1, 114000], [20, 110000], [50, 106000]], 'aliases' => ['mie sedaap goreng', 'sedap goreng']],
            ['sku' => 'MYK-SN-1L', 'name' => 'Minyak Goreng Sania 1L (12 pouch)', 'unit' => 'dus', 'on_hand' => 64, 'min_stock' => 20, 'tiers' => [[1, 208000], [15, 202000], [35, 196000]], 'aliases' => ['sania 1l', 'minyak sania 1l']],
            ['sku' => 'BRS-RM-10K', 'name' => 'Beras Rojolele 10kg', 'unit' => 'sak', 'on_hand' => 42, 'min_stock' => 15, 'tiers' => [[1, 148000], [10, 143000], [25, 138000]], 'aliases' => ['beras 10kg', 'beras rojolele']],
            ['sku' => 'GLP-GM-1K', 'name' => 'Gula Pasir Gulaku 1kg (24 pack)', 'unit' => 'dus', 'on_hand' => 18, 'min_stock' => 20, 'tiers' => [[1, 415000], [10, 405000], [25, 395000]], 'aliases' => ['gulaku 1kg', 'gula pasir 1kg']],
            ['sku' => 'TPG-SB-1K', 'name' => 'Tepung Terigu Segitiga Biru 1kg (12 pack)', 'unit' => 'dus', 'on_hand' => 70, 'min_stock' => 15, 'tiers' => [[1, 144000], [15, 139000], [30, 134000]], 'aliases' => ['segitiga biru', 'terigu 1kg']],
            ['sku' => 'KCP-BA-600', 'name' => 'Kecap Manis Bango 520ml (12 pouch)', 'unit' => 'dus', 'on_hand' => 58, 'min_stock' => 15, 'tiers' => [[1, 252000], [10, 245000], [25, 238000]], 'aliases' => ['kecap bango', 'bango 520ml']],
            ['sku' => 'SOS-AB-335', 'name' => 'Saus Sambal ABC 335ml (24 botol)', 'unit' => 'dus', 'on_hand' => 48, 'min_stock' => 12, 'tiers' => [[1, 312000], [10, 304000], [20, 296000]], 'aliases' => ['sambal abc', 'saus abc 335ml']],
            ['sku' => 'KPI-KA-20', 'name' => 'Kopi Kapal Api Special Mix (120 sachet)', 'unit' => 'dus', 'on_hand' => 88, 'min_stock' => 20, 'tiers' => [[1, 192000], [15, 186000], [40, 180000]], 'aliases' => ['kapal api mix', 'kopi kapal api']],
            ['sku' => 'KPI-GD-30', 'name' => 'Kopi Good Day Moccacino (120 sachet)', 'unit' => 'dus', 'on_hand' => 72, 'min_stock' => 18, 'tiers' => [[1, 210000], [15, 204000], [35, 198000]], 'aliases' => ['good day moccacino', 'kopi good day']],
            ['sku' => 'THB-SS-25', 'name' => 'Teh Celup SariWangi (48 box)', 'unit' => 'dus', 'on_hand' => 12, 'min_stock' => 15, 'tiers' => [[1, 336000], [10, 326000], [25, 316000]], 'aliases' => ['teh sariwangi', 'sariwangi celup']],
            ['sku' => 'SKM-FF-370', 'name' => 'Susu Kental Manis Frisian Flag 370g (48 kaleng)', 'unit' => 'dus', 'on_hand' => 54, 'min_stock' => 15, 'tiers' => [[1, 576000], [10, 562000], [25, 548000]], 'aliases' => ['skm bendera', 'frisian flag kaleng']],
            ['sku' => 'SUS-UM-1L', 'name' => 'Susu UHT Ultra Milk Full Cream 1L (12 pcs)', 'unit' => 'dus', 'on_hand' => 62, 'min_stock' => 18, 'tiers' => [[1, 216000], [15, 210000], [30, 204000]], 'aliases' => ['ultra milk 1l', 'susu uht 1l']],
            ['sku' => 'AIR-AQ-600', 'name' => 'Air Mineral Aqua 600ml (24 botol)', 'unit' => 'dus', 'on_hand' => 180, 'min_stock' => 40, 'tiers' => [[1, 56000], [25, 53500], [60, 51000]], 'aliases' => ['aqua 600ml', 'air mineral 600ml']],
            ['sku' => 'AIR-LM-600', 'name' => 'Air Mineral Le Minerale 600ml (24 botol)', 'unit' => 'dus', 'on_hand' => 135, 'min_stock' => 30, 'tiers' => [[1, 54000], [25, 51500], [60, 49000]], 'aliases' => ['le minerale 600ml', 'le minerale']],
            ['sku' => 'SBN-LB-48', 'name' => 'Sabun Mandi Lifebuoy Total 10 (72 pcs)', 'unit' => 'dus', 'on_hand' => 14, 'min_stock' => 15, 'tiers' => [[1, 324000], [10, 315000], [25, 306000]], 'aliases' => ['sabun lifebuoy', 'lifebuoy batang']],
            ['sku' => 'DTR-RN-800', 'name' => 'Deterjen Rinso Anti Noda 770g (12 pcs)', 'unit' => 'dus', 'on_hand' => 60, 'min_stock' => 15, 'tiers' => [[1, 288000], [10, 280000], [25, 272000]], 'aliases' => ['rinso 770g', 'deterjen rinso']],
            ['sku' => 'SPC-SL-750', 'name' => 'Sabun Cuci Piring Sunlight 755ml (12 pouch)', 'unit' => 'dus', 'on_hand' => 66, 'min_stock' => 16, 'tiers' => [[1, 204000], [12, 198000], [30, 192000]], 'aliases' => ['sunlight 755ml', 'sabun sunlight']],
            ['sku' => 'SMP-SK-170', 'name' => 'Shampo Sunsilk Hitam 170ml (24 botol)', 'unit' => 'dus', 'on_hand' => 45, 'min_stock' => 12, 'tiers' => [[1, 480000], [8, 468000], [20, 456000]], 'aliases' => ['sunsilk 170ml', 'shampo sunsilk']],
            ['sku' => 'PST-PD-190', 'name' => 'Pasta Gigi Pepsodent 190g (48 pcs)', 'unit' => 'dus', 'on_hand' => 52, 'min_stock' => 12, 'tiers' => [[1, 624000], [8, 608000], [20, 592000]], 'aliases' => ['pepsodent 190g', 'odol pepsodent']],
            ['sku' => 'TSU-PS-250', 'name' => 'Tisu Wajah Paseo 250 sheets (48 pack)', 'unit' => 'dus', 'on_hand' => 44, 'min_stock' => 12, 'tiers' => [[1, 528000], [8, 512000], [20, 496000]], 'aliases' => ['tisu paseo', 'paseo 250']],
            ['sku' => 'BSK-RM-300', 'name' => 'Biskuit Roma Kelapa 300g (24 pack)', 'unit' => 'dus', 'on_hand' => 76, 'min_stock' => 18, 'tiers' => [[1, 240000], [12, 232000], [30, 224000]], 'aliases' => ['roma kelapa', 'biskuit roma']],
            ['sku' => 'SRP-MJ-460', 'name' => 'Sirup Marjan Boudoin 460ml (12 botol)', 'unit' => 'dus', 'on_hand' => 40, 'min_stock' => 10, 'tiers' => [[1, 288000], [10, 280000], [25, 272000]], 'aliases' => ['sirup marjan', 'marjan cocopandan']],
            ['sku' => 'GRM-DR-500', 'name' => 'Garam Dapur Refina 500g (40 pack)', 'unit' => 'dus', 'on_hand' => 56, 'min_stock' => 15, 'tiers' => [[1, 160000], [12, 154000], [30, 148000]], 'aliases' => ['garam refina', 'garam 500g']],
            ['sku' => 'MRG-BB-200', 'name' => 'Margarin Blue Band Serbaguna 200g (60 pcs)', 'unit' => 'dus', 'on_hand' => 38, 'min_stock' => 12, 'tiers' => [[1, 570000], [8, 555000], [20, 540000]], 'aliases' => ['blue band 200g', 'margarin blue band']],
            ['sku' => 'KLD-RY-100', 'name' => 'Kaldu Bubuk Royco Ayam 230g (24 pcs)', 'unit' => 'dus', 'on_hand' => 84, 'min_stock' => 20, 'tiers' => [[1, 216000], [15, 210000], [35, 204000]], 'aliases' => ['royco ayam', 'kaldu royco']],
        ];
    }

    /**
     * @return array<int, array{code: string, phone: string, days_ago: int, items: array<int, array{string, int}>}>
     */
    private function historicalOrdersSpec(): array
    {
        return [
            ['code' => 'SO-HIST-0001', 'phone' => '+628001000001', 'days_ago' => 28, 'items' => [['IND-GRG-40', 10], ['MYK-BM-2L', 8], ['BRS-PM-5K', 10]]],
            ['code' => 'SO-HIST-0002', 'phone' => '+628001000002', 'days_ago' => 26, 'items' => [['IND-KAH-40', 12], ['GLP-GM-1K', 5], ['AIR-AQ-600', 20]]],
            ['code' => 'SO-HIST-0003', 'phone' => '+628001000003', 'days_ago' => 24, 'items' => [['MSN-GRG-40', 15], ['MYK-SN-1L', 10], ['KCP-BA-600', 6]]],
            ['code' => 'SO-HIST-0004', 'phone' => '+628001000001', 'days_ago' => 21, 'items' => [['IND-GRG-40', 12], ['KPI-KA-20', 8], ['BRS-PM-5K', 8]]],
            ['code' => 'SO-HIST-0005', 'phone' => '+628001000004', 'days_ago' => 19, 'items' => [['BRS-RM-10K', 8], ['TPG-SB-1K', 6], ['GRM-DR-500', 5]]],
            ['code' => 'SO-HIST-0006', 'phone' => '+628001000005', 'days_ago' => 17, 'items' => [['SOS-AB-335', 5], ['KPI-GD-30', 6], ['BSK-RM-300', 8]]],
            ['code' => 'SO-HIST-0007', 'phone' => '+628001000006', 'days_ago' => 15, 'items' => [['SKM-FF-370', 4], ['THB-SS-25', 3], ['SUS-UM-1L', 6]]],
            ['code' => 'SO-HIST-0008', 'phone' => '+628001000001', 'days_ago' => 13, 'items' => [['MYK-BM-2L', 10], ['IND-GRG-40', 8], ['BRS-PM-5K', 12]]],
            ['code' => 'SO-HIST-0009', 'phone' => '+628001000007', 'days_ago' => 11, 'items' => [['AIR-LM-600', 25], ['AIR-AQ-600', 15], ['SPC-SL-750', 6]]],
            ['code' => 'SO-HIST-0010', 'phone' => '+628001000008', 'days_ago' => 9, 'items' => [['SBN-LB-48', 4], ['DTR-RN-800', 5], ['SMP-SK-170', 3]]],
            ['code' => 'SO-HIST-0011', 'phone' => '+628001000009', 'days_ago' => 7, 'items' => [['PST-PD-190', 3], ['TSU-PS-250', 4], ['IND-STO-40', 10]]],
            ['code' => 'SO-HIST-0012', 'phone' => '+628001000010', 'days_ago' => 6, 'items' => [['SRP-MJ-460', 5], ['MRG-BB-200', 3], ['KLD-RY-100', 6]]],
            ['code' => 'SO-HIST-0013', 'phone' => '+628001000002', 'days_ago' => 4, 'items' => [['IND-GRG-40', 10], ['MYK-SN-1L', 6], ['GLP-GM-1K', 4]]],
            ['code' => 'SO-HIST-0014', 'phone' => '+628001000003', 'days_ago' => 3, 'items' => [['BRS-RM-10K', 5], ['KPI-KA-20', 6], ['KLD-RY-100', 4]]],
            ['code' => 'SO-HIST-0015', 'phone' => '+628001000001', 'days_ago' => 2, 'items' => [['IND-GRG-40', 10], ['MYK-BM-2L', 8], ['KCP-BA-600', 4]]],
        ];
    }
}
