<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'gemini' => [
        'api_key' => env('GEMINI_API_KEY', ''),
        'model' => env('GEMINI_MODEL', 'gemini-3.5-flash-lite'),
    ],

    'wa_provider' => env('WA_PROVIDER', 'meta'),

    'baileys' => [
        'url' => rtrim((string) env('BAILEYS_GATEWAY_URL', 'http://127.0.0.1:3001'), '/'),
        'secret' => env('BAILEYS_GATEWAY_SECRET', 'local-baileys-secret'),
        'use_buttons' => filter_var(env('BAILEYS_USE_BUTTONS', true), FILTER_VALIDATE_BOOLEAN),
    ],

    'meta_wa' => [
        'api_version' => env('META_WA_API_VERSION', 'v21.0'),
        'token' => env('META_WA_TOKEN', ''),
        'phone_number_id' => env('META_WA_PHONE_NUMBER_ID', ''),
        'verify_token' => env('META_WA_VERIFY_TOKEN', ''),
        'app_secret' => env('META_WA_APP_SECRET', ''),
    ],

    'midtrans' => [
        'server_key' => env('MIDTRANS_SERVER_KEY', ''),
        'signature_key' => env('MIDTRANS_SIGNATURE_KEY', ''),
        'client_key' => env('MIDTRANS_CLIENT_KEY', ''),
        'is_production' => (bool) env('MIDTRANS_IS_PRODUCTION', false),
        'is_sanitized' => (bool) env('MIDTRANS_IS_SANITIZED', true),
        'is_3ds' => (bool) env('MIDTRANS_IS_3DS', true),
    ],

];
