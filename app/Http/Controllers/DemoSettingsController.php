<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\DemoResetService;
use DomainException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class DemoSettingsController extends Controller
{
    public function index(): Response
    {
        Gate::authorize('reset-demo');

        return Inertia::render('demo/settings', [
            'integrations' => $this->inspectIntegrations(),
            'rules' => [
                'demo_mode' => (bool) config('erp.demo_mode'),
                'confirm_expiry_hours' => (int) config('erp.order_confirm_expiry_hours', 24),
                'payment_expiry_hours' => (int) config('erp.order_payment_expiry_hours', 24),
                'gemini_model' => (string) config('services.gemini.model', 'gemini-3.5-flash-lite'),
            ],
        ]);
    }

    public function checkIntegrations(): RedirectResponse
    {
        Gate::authorize('reset-demo');

        $integrations = $this->inspectIntegrations();
        $dbOk = collect($integrations)->firstWhere('key', 'database')['ready'] ?? false;

        return back()->with(
            $dbOk ? 'success' : 'error',
            $dbOk ? 'Pemeriksaan kesiapan integrasi selesai.' : 'Koneksi basis data gagal.',
        );
    }

    public function reset(Request $request, DemoResetService $resetService): RedirectResponse
    {
        Gate::authorize('reset-demo');

        /** @var User $manager */
        $manager = $request->user();

        try {
            $resetService->reset($manager);
        } catch (DomainException $e) {
            return back()->with('error', $e->getMessage());
        }

        return redirect()
            ->route('dashboard')
            ->with('success', 'Data demo berhasil direset ke kondisi awal.');
    }

    /**
     * @return array<int, array{key: string, label: string, ready: bool, status_label: string, detail: string}>
     */
    private function inspectIntegrations(): array
    {
        $dbReady = false;
        $dbDetail = 'Koneksi gagal';
        $startDb = hrtime(true);
        try {
            DB::select('SELECT 1');
            $ms = (int) round((hrtime(true) - $startDb) / 1_000_000);
            $dbReady = true;
            $dbDetail = config('database.default')." ({$ms} ms)";
        } catch (Throwable $e) {
            $dbDetail = $e->getMessage();
        }

        $geminiKey = trim((string) config('services.gemini.api_key', ''));
        $geminiModel = (string) config('services.gemini.model', 'gemini-3.5-flash-lite');
        $reverbHost = trim((string) config('reverb.servers.reverb.host', ''));
        $broadcastDriver = (string) config('broadcasting.default', 'null');
        $midtransKey = trim((string) config('services.midtrans.server_key', ''));
        $metaToken = trim((string) config('services.meta_wa.token', ''));
        $metaPhoneId = trim((string) config('services.meta_wa.phone_number_id', ''));

        return [
            [
                'key' => 'gemini',
                'label' => 'Gemini API',
                'ready' => $geminiKey !== '',
                'status_label' => $geminiKey !== '' ? 'Siap' : 'Belum Diatur',
                'detail' => $geminiKey !== '' ? "Model aktif: {$geminiModel}" : 'GEMINI_API_KEY kosong',
            ],
            [
                'key' => 'database',
                'label' => 'Basis Data (PostgreSQL / SQLite)',
                'ready' => $dbReady,
                'status_label' => $dbReady ? 'Terhubung' : 'Gagal',
                'detail' => $dbDetail,
            ],
            [
                'key' => 'reverb',
                'label' => 'Laravel Reverb (WebSocket)',
                'ready' => $broadcastDriver === 'reverb' || $reverbHost !== '',
                'status_label' => $broadcastDriver === 'reverb' ? 'Aktif' : 'Mode Log/Null',
                'detail' => "Driver siaran: {$broadcastDriver}",
            ],
            [
                'key' => 'midtrans',
                'label' => 'Midtrans Snap Sandbox',
                'ready' => $midtransKey !== '',
                'status_label' => $midtransKey !== '' ? 'Siap' : 'Mode Demo Fallback',
                'detail' => $midtransKey !== ''
                    ? ((bool) config('services.midtrans.is_production') ? 'Produksi' : 'Sandbox')
                    : 'Gunakan tombol Simulasikan Pembayaran Lunas',
            ],
            [
                'key' => 'meta_wa',
                'label' => 'Meta WhatsApp Cloud API',
                'ready' => $metaToken !== '' && $metaPhoneId !== '',
                'status_label' => $metaToken !== '' && $metaPhoneId !== '' ? 'Siap' : 'Mode Simulator',
                'detail' => $metaToken !== '' && $metaPhoneId !== ''
                    ? 'Cloud API dikonfigurasi'
                    : 'Pesan keluar dicatat sebagai FALLBACK / Simulator',
            ],
        ];
    }
}
