'use strict';

/**
 * Страны для подмены региона.
 *
 * Набор покрывает почти все страны и территории мира (данные часовых поясов
 * IANA и локалей CLDR). Пресет задаёт то, что сайт и алгоритмы ленты читают на
 * стороне браузера: Accept-Language, язык navigator, часовой пояс Intl/Date,
 * координаты геолокации, cookie store-country-code и контекст гидрации
 * TikTok (webapp.app-context.region).
 *
 * Настоящий IP-адрес меняется только через собственный прокси или системный
 * VPN — поле для прокси есть в панели.
 */

const POPULAR_REGION_IDS = [
  'kz',
  'am',
  'ge',
  'tr',
  'rs',
  'ae',
  'il',
  'us',
  'de',
  'nl',
  'gb',
  'pl',
  'jp',
  'kr',
  'fr',
  'es',
  'it',
  'br',
  'ca',
  'au',
];

const REGION_CONTINENTS = [
  { id: 'europe', label: 'Европа' },
  { id: 'asia', label: 'Азия' },
  { id: 'americas', label: 'Америка' },
  { id: 'africa', label: 'Африка' },
  { id: 'oceania', label: 'Океания' },
];

const RU_LABELS = {
  us: 'США',
  ae: 'ОАЭ',
};

// [id, locale, timezone, latitude, longitude, continent, acceptLanguage?]
const RAW_REGIONS = [
  ['ad', 'ca-AD', 'Europe/Andorra', 42.5, 1.5167, 'europe'],
  ['ae', 'en-AE', 'Asia/Dubai', 25.2048, 55.2708, 'asia', 'en-AE,en;q=0.9,ar;q=0.8'],
  ['af', 'fa-AF', 'Asia/Kabul', 34.5167, 69.2, 'asia'],
  ['ag', 'en-AG', 'America/Antigua', 17.05, -61.8, 'americas'],
  ['ai', 'en-AI', 'America/Anguilla', 18.2, -63.0667, 'americas'],
  ['al', 'sq-AL', 'Europe/Tirane', 41.3333, 19.8333, 'europe'],
  [
    'am',
    'hy-AM',
    'Asia/Yerevan',
    40.1772,
    44.5035,
    'asia',
    'hy-AM,hy;q=0.9,ru;q=0.8,en-US;q=0.7,en;q=0.6',
  ],
  ['ao', 'pt-AO', 'Africa/Luanda', -8.8, 13.2333, 'africa'],
  ['ar', 'es-AR', 'America/Argentina/Buenos_Aires', -34.6, -58.45, 'americas'],
  ['as', 'sm-AS', 'Pacific/Pago_Pago', -14.2667, -170.7, 'oceania'],
  ['at', 'de-AT', 'Europe/Vienna', 48.2167, 16.3333, 'europe'],
  ['au', 'en-AU', 'Australia/Sydney', -33.8667, 151.2167, 'oceania'],
  ['aw', 'nl-AW', 'America/Aruba', 12.5, -69.9667, 'americas'],
  ['ax', 'sv-AX', 'Europe/Mariehamn', 60.1, 19.95, 'europe'],
  ['az', 'az-AZ', 'Asia/Baku', 40.3833, 49.85, 'asia'],
  ['ba', 'bs-BA', 'Europe/Sarajevo', 43.8667, 18.4167, 'europe'],
  ['bb', 'en-BB', 'America/Barbados', 13.1, -59.6167, 'americas'],
  ['bd', 'bn-BD', 'Asia/Dhaka', 23.7167, 90.4167, 'asia'],
  ['be', 'nl-BE', 'Europe/Brussels', 50.8333, 4.3333, 'europe'],
  ['bf', 'fr-BF', 'Africa/Ouagadougou', 12.3667, -1.5167, 'africa'],
  ['bg', 'bg-BG', 'Europe/Sofia', 42.6833, 23.3167, 'europe'],
  ['bh', 'ar-BH', 'Asia/Bahrain', 26.3833, 50.5833, 'asia'],
  ['bi', 'rn-BI', 'Africa/Bujumbura', -3.3833, 29.3667, 'africa'],
  ['bj', 'fr-BJ', 'Africa/Porto-Novo', 6.4833, 2.6167, 'africa'],
  ['bm', 'en-BM', 'Atlantic/Bermuda', 32.2833, -64.7667, 'americas'],
  ['bn', 'ms-BN', 'Asia/Brunei', 4.9333, 114.9167, 'asia'],
  ['bo', 'es-BO', 'America/La_Paz', -16.5, -68.15, 'americas'],
  ['bq', 'pap-BQ', 'America/Kralendijk', 12.1508, -68.2767, 'americas'],
  ['br', 'pt-BR', 'America/Sao_Paulo', -23.5333, -46.6167, 'americas'],
  ['bs', 'en-BS', 'America/Nassau', 25.0833, -77.35, 'americas'],
  ['bt', 'dz-BT', 'Asia/Thimphu', 27.4667, 89.65, 'asia'],
  ['bw', 'en-BW', 'Africa/Gaborone', -24.65, 25.9167, 'africa'],
  ['by', 'ru-BY', 'Europe/Minsk', 53.9, 27.5667, 'europe'],
  ['bz', 'en-BZ', 'America/Belize', 17.5, -88.2, 'americas'],
  ['ca', 'en-CA', 'America/Toronto', 43.65, -79.3833, 'americas'],
  ['cd', 'fr-CD', 'Africa/Kinshasa', -4.3, 15.3, 'africa'],
  ['cf', 'sg-CF', 'Africa/Bangui', 4.3667, 18.5833, 'africa'],
  ['cg', 'fr-CG', 'Africa/Brazzaville', -4.2667, 15.2833, 'africa'],
  ['ch', 'de-CH', 'Europe/Zurich', 47.3833, 8.5333, 'europe'],
  ['ci', 'fr-CI', 'Africa/Abidjan', 5.3167, -4.0333, 'africa'],
  ['ck', 'en-CK', 'Pacific/Rarotonga', -21.2333, -159.7667, 'oceania'],
  ['cl', 'es-CL', 'America/Santiago', -33.45, -70.6667, 'americas'],
  ['cm', 'fr-CM', 'Africa/Douala', 4.05, 9.7, 'africa'],
  ['cn', 'zh-CN', 'Asia/Shanghai', 31.2333, 121.4667, 'asia'],
  ['co', 'es-CO', 'America/Bogota', 4.6, -74.0833, 'americas'],
  ['cr', 'es-CR', 'America/Costa_Rica', 9.9333, -84.0833, 'americas'],
  ['cu', 'es-CU', 'America/Havana', 23.1333, -82.3667, 'americas'],
  ['cv', 'pt-CV', 'Atlantic/Cape_Verde', 14.9167, -23.5167, 'africa'],
  ['cw', 'pap-CW', 'America/Curacao', 12.1833, -69, 'americas'],
  ['cy', 'el-CY', 'Asia/Nicosia', 35.1667, 33.3667, 'asia'],
  ['cz', 'cs-CZ', 'Europe/Prague', 50.0833, 14.4333, 'europe'],
  ['de', 'de-DE', 'Europe/Berlin', 52.52, 13.405, 'europe', 'de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7'],
  ['dj', 'fr-DJ', 'Africa/Djibouti', 11.6, 43.15, 'africa'],
  ['dk', 'da-DK', 'Europe/Copenhagen', 55.6667, 12.5833, 'europe'],
  ['dm', 'en-DM', 'America/Dominica', 15.3, -61.4, 'americas'],
  ['do', 'es-DO', 'America/Santo_Domingo', 18.4667, -69.9, 'americas'],
  ['dz', 'ar-DZ', 'Africa/Algiers', 36.7833, 3.05, 'africa'],
  ['ec', 'es-EC', 'America/Guayaquil', -2.1667, -79.8333, 'americas'],
  ['ee', 'et-EE', 'Europe/Tallinn', 59.4167, 24.75, 'europe'],
  ['eg', 'ar-EG', 'Africa/Cairo', 30.05, 31.25, 'africa'],
  ['eh', 'ar-EH', 'Africa/El_Aaiun', 27.15, -13.2, 'africa'],
  ['er', 'ti-ER', 'Africa/Asmara', 15.3333, 38.8833, 'africa'],
  ['es', 'es-ES', 'Europe/Madrid', 40.4, -3.6833, 'europe'],
  ['et', 'am-ET', 'Africa/Addis_Ababa', 9.0333, 38.7, 'africa'],
  ['fi', 'fi-FI', 'Europe/Helsinki', 60.1667, 24.9667, 'europe'],
  ['fj', 'en-FJ', 'Pacific/Fiji', -18.1333, 178.4167, 'oceania'],
  ['fk', 'en-FK', 'Atlantic/Stanley', -51.7, -57.85, 'americas'],
  ['fm', 'en-FM', 'Pacific/Pohnpei', 6.9667, 158.2167, 'oceania'],
  ['fo', 'fo-FO', 'Atlantic/Faroe', 62.0167, -6.7667, 'europe'],
  ['fr', 'fr-FR', 'Europe/Paris', 48.8667, 2.3333, 'europe'],
  ['ga', 'fr-GA', 'Africa/Libreville', 0.3833, 9.45, 'africa'],
  ['gb', 'en-GB', 'Europe/London', 51.5074, -0.1278, 'europe', 'en-GB,en;q=0.9'],
  ['gd', 'en-GD', 'America/Grenada', 12.05, -61.75, 'americas'],
  [
    'ge',
    'ka-GE',
    'Asia/Tbilisi',
    41.7151,
    44.8271,
    'asia',
    'ka-GE,ka;q=0.9,ru;q=0.8,en-US;q=0.7,en;q=0.6',
  ],
  ['gf', 'fr-GF', 'America/Cayenne', 4.9333, -52.3333, 'americas'],
  ['gg', 'en-GG', 'Europe/Guernsey', 49.4547, -2.5361, 'europe'],
  ['gh', 'ak-GH', 'Africa/Accra', 5.55, -0.2167, 'africa'],
  ['gi', 'en-GI', 'Europe/Gibraltar', 36.1333, -5.35, 'europe'],
  ['gl', 'kl-GL', 'America/Nuuk', 64.1833, -51.7333, 'americas'],
  ['gm', 'en-GM', 'Africa/Banjul', 13.4667, -16.65, 'africa'],
  ['gn', 'fr-GN', 'Africa/Conakry', 9.5167, -13.7167, 'africa'],
  ['gp', 'fr-GP', 'America/Guadeloupe', 16.2333, -61.5333, 'americas'],
  ['gq', 'es-GQ', 'Africa/Malabo', 3.75, 8.7833, 'africa'],
  ['gr', 'el-GR', 'Europe/Athens', 37.9667, 23.7167, 'europe'],
  ['gt', 'es-GT', 'America/Guatemala', 14.6333, -90.5167, 'americas'],
  ['gu', 'en-GU', 'Pacific/Guam', 13.4667, 144.75, 'oceania'],
  ['gw', 'pt-GW', 'Africa/Bissau', 11.85, -15.5833, 'africa'],
  ['gy', 'en-GY', 'America/Guyana', 6.8, -58.1667, 'americas'],
  ['hk', 'zh-HK', 'Asia/Hong_Kong', 22.2833, 114.15, 'asia'],
  ['hn', 'es-HN', 'America/Tegucigalpa', 14.1, -87.2167, 'americas'],
  ['hr', 'hr-HR', 'Europe/Zagreb', 45.8, 15.9667, 'europe'],
  ['ht', 'ht-HT', 'America/Port-au-Prince', 18.5333, -72.3333, 'americas'],
  ['hu', 'hu-HU', 'Europe/Budapest', 47.5, 19.0833, 'europe'],
  ['id', 'id-ID', 'Asia/Jakarta', -6.1667, 106.8, 'asia'],
  ['ie', 'en-IE', 'Europe/Dublin', 53.3333, -6.25, 'europe'],
  [
    'il',
    'he-IL',
    'Asia/Jerusalem',
    31.7683,
    35.2137,
    'asia',
    'he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7',
  ],
  ['im', 'en-IM', 'Europe/Isle_of_Man', 54.15, -4.4667, 'europe'],
  ['in', 'hi-IN', 'Asia/Kolkata', 22.5333, 88.3667, 'asia'],
  ['iq', 'ar-IQ', 'Asia/Baghdad', 33.35, 44.4167, 'asia'],
  ['ir', 'fa-IR', 'Asia/Tehran', 35.6667, 51.4333, 'asia'],
  ['is', 'is-IS', 'Atlantic/Reykjavik', 64.15, -21.85, 'europe'],
  ['it', 'it-IT', 'Europe/Rome', 41.9, 12.4833, 'europe'],
  ['je', 'en-JE', 'Europe/Jersey', 49.1836, -2.1067, 'europe'],
  ['jm', 'en-JM', 'America/Jamaica', 17.9681, -76.7933, 'americas'],
  ['jo', 'ar-JO', 'Asia/Amman', 31.95, 35.9333, 'asia'],
  ['jp', 'ja-JP', 'Asia/Tokyo', 35.6544, 139.7447, 'asia'],
  ['ke', 'sw-KE', 'Africa/Nairobi', -1.2833, 36.8167, 'africa'],
  ['kg', 'ky-KG', 'Asia/Bishkek', 42.9, 74.6, 'asia'],
  ['kh', 'km-KH', 'Asia/Phnom_Penh', 11.55, 104.9167, 'asia'],
  ['ki', 'en-KI', 'Pacific/Tarawa', 1.4167, 173, 'oceania'],
  ['km', 'ar-KM', 'Indian/Comoro', -11.6833, 43.2667, 'africa'],
  ['kn', 'en-KN', 'America/St_Kitts', 17.3, -62.7167, 'americas'],
  ['kp', 'ko-KP', 'Asia/Pyongyang', 39.0167, 125.75, 'asia'],
  ['kr', 'ko-KR', 'Asia/Seoul', 37.55, 126.9667, 'asia'],
  ['kw', 'ar-KW', 'Asia/Kuwait', 29.3333, 47.9833, 'asia'],
  ['ky', 'en-KY', 'America/Cayman', 19.3, -81.3833, 'americas'],
  [
    'kz',
    'ru-KZ',
    'Asia/Almaty',
    43.238949,
    76.889709,
    'asia',
    'ru-KZ,ru;q=0.9,kk;q=0.8,en-US;q=0.7,en;q=0.6',
  ],
  ['la', 'lo-LA', 'Asia/Vientiane', 17.9667, 102.6, 'asia'],
  ['lb', 'ar-LB', 'Asia/Beirut', 33.8833, 35.5, 'asia'],
  ['lc', 'en-LC', 'America/St_Lucia', 14.0167, -61, 'americas'],
  ['li', 'de-LI', 'Europe/Vaduz', 47.15, 9.5167, 'europe'],
  ['lk', 'si-LK', 'Asia/Colombo', 6.9333, 79.85, 'asia'],
  ['lr', 'en-LR', 'Africa/Monrovia', 6.3, -10.7833, 'africa'],
  ['ls', 'st-LS', 'Africa/Maseru', -29.4667, 27.5, 'africa'],
  ['lt', 'lt-LT', 'Europe/Vilnius', 54.6833, 25.3167, 'europe'],
  ['lu', 'fr-LU', 'Europe/Luxembourg', 49.6, 6.15, 'europe'],
  ['lv', 'lv-LV', 'Europe/Riga', 56.95, 24.1, 'europe'],
  ['ly', 'ar-LY', 'Africa/Tripoli', 32.9, 13.1833, 'africa'],
  ['ma', 'ar-MA', 'Africa/Casablanca', 33.65, -7.5833, 'africa'],
  ['mc', 'fr-MC', 'Europe/Monaco', 43.7, 7.3833, 'europe'],
  ['md', 'ro-MD', 'Europe/Chisinau', 47, 28.8333, 'europe'],
  ['me', 'sr-ME', 'Europe/Podgorica', 42.4333, 19.2667, 'europe'],
  ['mg', 'mg-MG', 'Indian/Antananarivo', -18.9167, 47.5167, 'africa'],
  ['mh', 'en-MH', 'Pacific/Majuro', 7.15, 171.2, 'oceania'],
  ['mk', 'mk-MK', 'Europe/Skopje', 41.9833, 21.4333, 'europe'],
  ['ml', 'bm-ML', 'Africa/Bamako', 12.65, -8, 'africa'],
  ['mm', 'my-MM', 'Asia/Yangon', 16.7833, 96.1667, 'asia'],
  ['mn', 'mn-MN', 'Asia/Ulaanbaatar', 47.9167, 106.8833, 'asia'],
  ['mo', 'zh-MO', 'Asia/Macau', 22.1972, 113.5417, 'asia'],
  ['mp', 'en-MP', 'Pacific/Saipan', 15.2, 145.75, 'oceania'],
  ['mq', 'fr-MQ', 'America/Martinique', 14.6, -61.0833, 'americas'],
  ['mr', 'ar-MR', 'Africa/Nouakchott', 18.1, -15.95, 'africa'],
  ['ms', 'en-MS', 'America/Montserrat', 16.7167, -62.2167, 'americas'],
  ['mt', 'mt-MT', 'Europe/Malta', 35.9, 14.5167, 'europe'],
  ['mu', 'fr-MU', 'Indian/Mauritius', -20.1667, 57.5, 'africa'],
  ['mv', 'dv-MV', 'Indian/Maldives', 4.1667, 73.5, 'asia'],
  ['mw', 'en-MW', 'Africa/Blantyre', -15.7833, 35, 'africa'],
  ['mx', 'es-MX', 'America/Mexico_City', 19.4, -99.15, 'americas'],
  ['my', 'ms-MY', 'Asia/Kuala_Lumpur', 3.1667, 101.7, 'asia'],
  ['mz', 'pt-MZ', 'Africa/Maputo', -25.9667, 32.5833, 'africa'],
  ['na', 'af-NA', 'Africa/Windhoek', -22.5667, 17.1, 'africa'],
  ['nc', 'fr-NC', 'Pacific/Noumea', -22.2667, 166.45, 'oceania'],
  ['ne', 'ha-NE', 'Africa/Niamey', 13.5167, 2.1167, 'africa'],
  ['ng', 'en-NG', 'Africa/Lagos', 6.45, 3.4, 'africa'],
  ['ni', 'es-NI', 'America/Managua', 12.15, -86.2833, 'americas'],
  [
    'nl',
    'nl-NL',
    'Europe/Amsterdam',
    52.3676,
    4.9041,
    'europe',
    'nl-NL,nl;q=0.9,en-US;q=0.8,en;q=0.7',
  ],
  ['no', 'nb-NO', 'Europe/Oslo', 59.9167, 10.75, 'europe'],
  ['np', 'ne-NP', 'Asia/Kathmandu', 27.7167, 85.3167, 'asia'],
  ['nr', 'en-NR', 'Pacific/Nauru', -0.5167, 166.9167, 'oceania'],
  ['nz', 'en-NZ', 'Pacific/Auckland', -36.8667, 174.7667, 'oceania'],
  ['om', 'ar-OM', 'Asia/Muscat', 23.6, 58.5833, 'asia'],
  ['pa', 'es-PA', 'America/Panama', 8.9667, -79.5333, 'americas'],
  ['pe', 'es-PE', 'America/Lima', -12.05, -77.05, 'americas'],
  ['pf', 'fr-PF', 'Pacific/Tahiti', -17.5333, -149.5667, 'oceania'],
  ['pg', 'tpi-PG', 'Pacific/Port_Moresby', -9.5, 147.1667, 'oceania'],
  ['ph', 'fil-PH', 'Asia/Manila', 14.5867, 120.9678, 'asia'],
  ['pk', 'ur-PK', 'Asia/Karachi', 24.8667, 67.05, 'asia'],
  [
    'pl',
    'pl-PL',
    'Europe/Warsaw',
    52.2297,
    21.0122,
    'europe',
    'pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7',
  ],
  ['pr', 'es-PR', 'America/Puerto_Rico', 18.4683, -66.1061, 'americas'],
  ['ps', 'ar-PS', 'Asia/Gaza', 31.5, 34.4667, 'asia'],
  ['pt', 'pt-PT', 'Europe/Lisbon', 38.7167, -9.1333, 'europe'],
  ['pw', 'pau-PW', 'Pacific/Palau', 7.3333, 134.4833, 'oceania'],
  ['py', 'gn-PY', 'America/Asuncion', -25.2667, -57.6667, 'americas'],
  ['qa', 'ar-QA', 'Asia/Qatar', 25.2833, 51.5333, 'asia'],
  ['re', 'fr-RE', 'Indian/Reunion', -20.8667, 55.4667, 'africa'],
  ['ro', 'ro-RO', 'Europe/Bucharest', 44.4333, 26.1, 'europe'],
  [
    'rs',
    'sr-RS',
    'Europe/Belgrade',
    44.7866,
    20.4489,
    'europe',
    'sr-RS,sr;q=0.9,en-US;q=0.8,en;q=0.7',
  ],
  ['ru', 'ru-RU', 'Europe/Moscow', 55.7558, 37.6178, 'europe'],
  ['rw', 'rw-RW', 'Africa/Kigali', -1.95, 30.0667, 'africa'],
  ['sa', 'ar-SA', 'Asia/Riyadh', 24.6333, 46.7167, 'asia'],
  ['sb', 'en-SB', 'Pacific/Guadalcanal', -9.5333, 160.2, 'oceania'],
  ['sc', 'fr-SC', 'Indian/Mahe', -4.6667, 55.4667, 'africa'],
  ['sd', 'ar-SD', 'Africa/Khartoum', 15.6, 32.5333, 'africa'],
  ['se', 'sv-SE', 'Europe/Stockholm', 59.3333, 18.05, 'europe'],
  ['sg', 'en-SG', 'Asia/Singapore', 1.2833, 103.85, 'asia'],
  ['si', 'sl-SI', 'Europe/Ljubljana', 46.05, 14.5167, 'europe'],
  ['sk', 'sk-SK', 'Europe/Bratislava', 48.15, 17.1167, 'europe'],
  ['sl', 'en-SL', 'Africa/Freetown', 8.5, -13.25, 'africa'],
  ['sm', 'it-SM', 'Europe/San_Marino', 43.9167, 12.4667, 'europe'],
  ['sn', 'wo-SN', 'Africa/Dakar', 14.6667, -17.4333, 'africa'],
  ['so', 'so-SO', 'Africa/Mogadishu', 2.0667, 45.3667, 'africa'],
  ['sr', 'nl-SR', 'America/Paramaribo', 5.8333, -55.1667, 'americas'],
  ['ss', 'ar-SS', 'Africa/Juba', 4.85, 31.6167, 'africa'],
  ['st', 'pt-ST', 'Africa/Sao_Tome', 0.3333, 6.7333, 'africa'],
  ['sv', 'es-SV', 'America/El_Salvador', 13.7, -89.2, 'americas'],
  ['sx', 'en-SX', 'America/Lower_Princes', 18.0514, -63.0472, 'americas'],
  ['sy', 'ar-SY', 'Asia/Damascus', 33.5, 36.3, 'asia'],
  ['sz', 'en-SZ', 'Africa/Mbabane', -26.3, 31.1, 'africa'],
  ['tc', 'en-TC', 'America/Grand_Turk', 21.4667, -71.1333, 'americas'],
  ['td', 'ar-TD', 'Africa/Ndjamena', 12.1167, 15.05, 'africa'],
  ['tg', 'fr-TG', 'Africa/Lome', 6.1333, 1.2167, 'africa'],
  ['th', 'th-TH', 'Asia/Bangkok', 13.75, 100.5167, 'asia'],
  ['tj', 'tg-TJ', 'Asia/Dushanbe', 38.5833, 68.8, 'asia'],
  ['tl', 'pt-TL', 'Asia/Dili', -8.55, 125.5833, 'asia'],
  ['tm', 'tk-TM', 'Asia/Ashgabat', 37.95, 58.3833, 'asia'],
  ['tn', 'ar-TN', 'Africa/Tunis', 36.8, 10.1833, 'africa'],
  ['to', 'to-TO', 'Pacific/Tongatapu', -21.1333, -175.2, 'oceania'],
  [
    'tr',
    'tr-TR',
    'Europe/Istanbul',
    41.0082,
    28.9784,
    'europe',
    'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
  ],
  ['tt', 'en-TT', 'America/Port_of_Spain', 10.65, -61.5167, 'americas'],
  ['tv', 'tvl-TV', 'Pacific/Funafuti', -8.5167, 179.2167, 'oceania'],
  ['tw', 'zh-TW', 'Asia/Taipei', 25.05, 121.5, 'asia'],
  ['tz', 'sw-TZ', 'Africa/Dar_es_Salaam', -6.8, 39.2833, 'africa'],
  ['ua', 'uk-UA', 'Europe/Kyiv', 50.4333, 30.5167, 'europe'],
  ['ug', 'sw-UG', 'Africa/Kampala', 0.3167, 32.4167, 'africa'],
  ['us', 'en-US', 'America/New_York', 40.7128, -74.006, 'americas', 'en-US,en;q=0.9'],
  ['uy', 'es-UY', 'America/Montevideo', -34.9092, -56.2125, 'americas'],
  ['uz', 'uz-UZ', 'Asia/Tashkent', 41.3333, 69.3, 'asia'],
  ['va', 'it-VA', 'Europe/Vatican', 41.9022, 12.4531, 'europe'],
  ['vc', 'en-VC', 'America/St_Vincent', 13.15, -61.2333, 'americas'],
  ['ve', 'es-VE', 'America/Caracas', 10.5, -66.9333, 'americas'],
  ['vg', 'en-VG', 'America/Tortola', 18.45, -64.6167, 'americas'],
  ['vi', 'en-VI', 'America/St_Thomas', 18.35, -64.9333, 'americas'],
  ['vn', 'vi-VN', 'Asia/Ho_Chi_Minh', 10.75, 106.6667, 'asia'],
  ['vu', 'bi-VU', 'Pacific/Efate', -17.6667, 168.4167, 'oceania'],
  ['ws', 'sm-WS', 'Pacific/Apia', -13.8333, -171.7333, 'oceania'],
  ['xk', 'sq-XK', 'Europe/Belgrade', 42.6629, 21.1655, 'europe'],
  ['ye', 'ar-YE', 'Asia/Aden', 12.75, 45.2, 'asia'],
  ['za', 'en-ZA', 'Africa/Johannesburg', -26.25, 28, 'africa'],
  ['zm', 'en-ZM', 'Africa/Lusaka', -15.4167, 28.2833, 'africa'],
  ['zw', 'sn-ZW', 'Africa/Harare', -17.8333, 31.05, 'africa'],
];

const displayNamesCache = new Map();

function displayNamesFor(locale) {
  const key = String(locale || 'ru-RU');
  if (displayNamesCache.has(key)) return displayNamesCache.get(key);
  let instance = null;
  try {
    instance = new Intl.DisplayNames([key], { type: 'region' });
  } catch {
    instance = null;
  }
  displayNamesCache.set(key, instance);
  return instance;
}

function defaultAcceptLanguage(locale) {
  const base = String(locale || '').split('-')[0];
  if (!locale) return '';
  if (base === 'en') return `${locale},en;q=0.9`;
  return `${locale},${base};q=0.9,en-US;q=0.8,en;q=0.7`;
}

function regionLabel(preset, appLocale = 'ru-RU') {
  if (!preset || preset.id === 'off') return 'Не подменять';
  const lang = String(appLocale || 'ru-RU').toLowerCase();
  if (lang.startsWith('ru') && RU_LABELS[preset.id]) return RU_LABELS[preset.id];
  const names = displayNamesFor(appLocale);
  const localized = names ? names.of(preset.id.toUpperCase()) : '';
  return localized || preset.label || preset.id.toUpperCase();
}

const OFF_PRESET = { id: 'off', label: 'Не подменять' };

const COUNTRY_PRESETS = RAW_REGIONS.map(
  ([id, locale, timezone, latitude, longitude, continent, acceptLanguage]) => ({
    id,
    label: regionLabel({ id }, 'ru-RU'),
    locale,
    acceptLanguage: acceptLanguage || defaultAcceptLanguage(locale),
    timezone,
    latitude,
    longitude,
    continent,
  }),
);

const REGION_PRESETS = [OFF_PRESET, ...COUNTRY_PRESETS];
const PRESET_MAP = new Map(REGION_PRESETS.map((preset) => [preset.id, preset]));

/** Неизвестный id (старый конфиг, опечатка) безопасно схлопывается в «выкл». */
function findPreset(id) {
  return PRESET_MAP.get(id) || OFF_PRESET;
}

const listRegionsCache = new Map();

function listRegions(appLocale = 'ru-RU') {
  const key = String(appLocale || 'ru-RU');
  if (listRegionsCache.has(key)) return listRegionsCache.get(key);
  const countries = COUNTRY_PRESETS.map((preset) => ({
    id: preset.id,
    label: regionLabel(preset, key),
    continent: preset.continent,
  })).sort((left, right) => left.label.localeCompare(right.label, key));
  const result = [{ id: 'off', label: 'Не подменять', continent: '' }, ...countries];
  listRegionsCache.set(key, result);
  return result;
}

module.exports = {
  REGION_PRESETS,
  POPULAR_REGION_IDS,
  REGION_CONTINENTS,
  findPreset,
  regionLabel,
  listRegions,
};
