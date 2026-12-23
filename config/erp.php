<?php

return [
    'demo_mode' => (bool) env('APP_DEMO_MODE', false),
    'order_confirm_expiry_hours' => (int) env('ORDER_CONFIRM_EXPIRY_HOURS', 24),
    'order_payment_expiry_hours' => (int) env('ORDER_PAYMENT_EXPIRY_HOURS', 24),
];
